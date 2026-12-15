import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { getPagination, paginationMeta } from "@/lib/api/pagination";
import {
  claimOneTimeKey,
  consumeRateLimit,
  getRateLimit,
  rateLimitHeaders,
  recordRateLimitFailure,
} from "@/lib/rate-limit";
import { hashValue } from "@/lib/security/hash";
import { sendEmail } from "@/lib/email";
import { dispatchNotificationBestEffort } from "@/modules/notifications/dispatch";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit, recordAuditBestEffort } from "@/modules/audit-log/service";
import {
  CONTACT_STATUSES,
  isContactTransitionAllowed,
  type ContactDeleteInput,
  type ContactListQuery,
  type ContactPublicInput,
  type ContactReplyCreateInput,
  type ContactStatus,
  type ContactStatusUpdateInput,
} from "./schemas";
import {
  toContactDetail,
  toContactReply,
  toContactSummary,
} from "./serializers";

const PUBLIC_WINDOW_SECONDS = 10 * 60;
const EMAIL_LIMIT = 3;
const IP_LIMIT = 10;
const REPLY_LIMIT = 20;
const READ_LIMIT = 240;
const MAX_REPLY_ATTEMPTS = 3;

const userSelect = {
  select: { id: true, fullName: true },
} as const;

const detailInclude = {
  firstReadByUser: userSelect,
  resolvedByUser: userSelect,
  spamByUser: userSelect,
  replies: {
    include: { createdByUser: userSelect },
    orderBy: { createdAt: "desc" },
  },
} satisfies Prisma.ContactMessageInclude;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function wibDayStart(value: string): Date {
  return new Date(`${value}T00:00:00.000+07:00`);
}

function nextWibDay(value: string): Date {
  const date = wibDayStart(value);
  return new Date(date.getTime() + 24 * 60 * 60 * 1000);
}

async function enforceActorRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `contact:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan kontak. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

function contactFilters(query: ContactListQuery) {
  return {
    ...(query.dateFrom
      ? { createdAt: { gte: wibDayStart(query.dateFrom) } }
      : {}),
    ...(query.dateTo
      ? {
          createdAt: {
            ...(query.dateFrom ? { gte: wibDayStart(query.dateFrom) } : {}),
            lt: nextWibDay(query.dateTo),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" as const } },
            { email: { contains: query.search, mode: "insensitive" as const } },
            {
              subject: { contains: query.search, mode: "insensitive" as const },
            },
            {
              message: { contains: query.search, mode: "insensitive" as const },
            },
          ],
        }
      : {}),
  } satisfies Prisma.ContactMessageWhereInput;
}

export async function listContactMessages(
  actor: AuthSession,
  query: ContactListQuery,
) {
  requirePermission(actor, "contact.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const pagination = getPagination(query);
  const base = contactFilters(query);
  const where: Prisma.ContactMessageWhereInput = {
    ...base,
    ...(query.status ? { status: { in: query.status } } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.contactMessage.findMany({
      where,
      orderBy: { [query.sort]: query.order },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.contactMessage.count({ where }),
  ]);

  const statusCounts = await Promise.all(
    CONTACT_STATUSES.map((status) =>
      prisma.contactMessage.count({ where: { ...base, status } }),
    ),
  );
  const counts = Object.fromEntries(
    CONTACT_STATUSES.map((status, index) => [status, statusCounts[index]]),
  ) as Record<ContactStatus, number>;

  return {
    data: rows.map(toContactSummary),
    meta: {
      ...paginationMeta(pagination.page, pagination.limit, total),
      counts,
    },
  };
}

async function findMessageOrThrow(id: string) {
  const message = await prisma.contactMessage.findUnique({ where: { id } });

  if (!message) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Pesan tidak ditemukan.");
  }

  return message;
}

export async function getContactMessage(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "contact.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const existing = await findMessageOrThrow(id);
  let firstRead = false;

  if (!existing.firstReadAt) {
    const claimed = await prisma.contactMessage.updateMany({
      where: { id, firstReadAt: null },
      data: { firstReadAt: new Date(), firstReadBy: actor.user.id },
    });
    firstRead = claimed.count > 0;
  }

  const message = await prisma.contactMessage.findUnique({
    where: { id },
    include: detailInclude,
  });

  if (!message) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Pesan tidak ditemukan.");
  }

  if (firstRead) {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "CONTACT_MESSAGE_READ",
      module: "contact",
      entityType: "contact_message",
      entityId: id,
    });
  }

  return toContactDetail(message, message.replies);
}

function statusAuditAction(from: ContactStatus, to: ContactStatus) {
  if (to === "SPAM") return "CONTACT_MARKED_SPAM" as const;
  if (to === "RESOLVED") return "CONTACT_MARKED_RESOLVED" as const;
  if (from === "SPAM" && to === "NEW") return "CONTACT_REOPENED" as const;
  return "CONTACT_STATUS_CHANGED" as const;
}

export async function updateContactStatus(
  actor: AuthSession,
  id: string,
  input: ContactStatusUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "contact.spam");

  const message = await findMessageOrThrow(id);

  if (
    input.expectedUpdatedAt &&
    new Date(input.expectedUpdatedAt).getTime() !== message.updatedAt.getTime()
  ) {
    throw new ApiError(
      409,
      "CONTACT_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }

  if (message.status === input.status) {
    return toContactSummary(message);
  }

  if (!isContactTransitionAllowed(message.status, input.status)) {
    throw new ApiError(
      409,
      "CONTACT_INVALID_TRANSITION",
      "Perubahan status tidak diizinkan.",
    );
  }

  const reason = input.reason?.trim();

  if (input.status === "SPAM" && (!reason || reason.length < 5)) {
    throw new ApiError(
      422,
      "CONTACT_SPAM_REASON_REQUIRED",
      "Alasan spam wajib diisi (5–300 karakter).",
    );
  }

  const now = new Date();
  const data: Prisma.ContactMessageUncheckedUpdateInput = {
    status: input.status,
  };

  if (input.status === "SPAM") {
    data.spamAt = now;
    data.spamBy = actor.user.id;
    data.spamReason = reason;
    data.resolvedAt = null;
    data.resolvedBy = null;
  }

  if (message.status === "SPAM" && input.status === "NEW") {
    data.spamAt = null;
    data.spamBy = null;
    data.spamReason = null;
  }

  if (input.status === "RESOLVED") {
    data.resolvedAt = now;
    data.resolvedBy = actor.user.id;
  }

  if (input.status === "IN_PROGRESS") {
    data.resolvedAt = null;
    data.resolvedBy = null;
  }

  let updated;

  if (input.expectedUpdatedAt) {
    const result = await prisma.contactMessage.updateMany({
      where: {
        id,
        updatedAt: new Date(input.expectedUpdatedAt),
      },
      data,
    });

    if (result.count === 0) {
      throw new ApiError(
        409,
        "CONTACT_STALE_DATA",
        "Data sudah diubah pengguna lain. Muat ulang halaman.",
      );
    }

    updated = await prisma.contactMessage.findUniqueOrThrow({ where: { id } });
  } else {
    updated = await prisma.contactMessage.update({
      where: { id },
      data,
    });
  }

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: statusAuditAction(message.status, input.status),
    module: "contact",
    entityType: "contact_message",
    entityId: id,
    metadata: {
      fromStatus: message.status,
      toStatus: input.status,
      ...(input.note ? { note: input.note } : {}),
    },
  });

  return toContactSummary(updated);
}

export async function createContactReply(
  actor: AuthSession,
  messageId: string,
  input: ContactReplyCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "contact.reply");
  await enforceActorRateLimit(actor, "reply", REPLY_LIMIT, 60 * 60);

  if (input.body.length > 2000) {
    throw new ApiError(
      422,
      "CONTACT_REPLY_TOO_LONG",
      "Balasan maksimal 2.000 karakter.",
    );
  }

  const message = await findMessageOrThrow(messageId);

  if (message.status === "SPAM") {
    throw new ApiError(
      422,
      "CONTACT_SPAM_CANNOT_REPLY",
      "Pesan spam tidak dapat dibalas.",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const reply = await tx.contactReply.create({
      data: {
        messageId,
        body: input.body,
        recipientEmail: message.email,
        createdBy: actor.user.id,
      },
      include: { createdByUser: userSelect },
    });

    if (message.status === "NEW" || message.status === "RESOLVED") {
      await tx.contactMessage.update({
        where: { id: messageId },
        data: {
          status: "IN_PROGRESS",
          resolvedAt: null,
          resolvedBy: null,
        },
      });
    }

    return reply;
  });

  if (message.status === "NEW" || message.status === "RESOLVED") {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "CONTACT_STATUS_CHANGED",
      module: "contact",
      entityType: "contact_message",
      entityId: messageId,
      metadata: {
        fromStatus: message.status,
        toStatus: "IN_PROGRESS",
        reason: "BALASAN_DIKIRIM",
      },
    });
  }

  return toContactReply(result);
}

export async function retryContactReply(
  actor: AuthSession,
  messageId: string,
  replyId: string,
  requestId?: string | null,
) {
  requirePermission(actor, "contact.reply");
  await enforceActorRateLimit(actor, "reply", REPLY_LIMIT, 60 * 60);

  const reply = await prisma.contactReply.findFirst({
    where: { id: replyId, messageId },
  });

  if (!reply) {
    throw new ApiError(404, "CONTACT_NOT_FOUND", "Pesan tidak ditemukan.");
  }

  if (reply.status !== "FAILED") {
    throw new ApiError(
      409,
      "CONTACT_REPLY_NOT_RETRYABLE",
      "Balasan tidak dapat dikirim ulang.",
    );
  }

  if (reply.attempts >= MAX_REPLY_ATTEMPTS) {
    throw new ApiError(
      422,
      "CONTACT_REPLY_RETRY_LIMIT",
      "Balasan sudah mencapai batas percobaan.",
    );
  }

  const claimed = await prisma.contactReply.updateMany({
    where: {
      id: replyId,
      messageId,
      status: "FAILED",
      attempts: { lt: MAX_REPLY_ATTEMPTS },
    },
    data: {
      status: "QUEUED",
      errorMessage: null,
      attempts: { increment: 1 },
    },
  });

  if (claimed.count === 0) {
    const current = await prisma.contactReply.findFirst({
      where: { id: replyId, messageId },
      select: { status: true, attempts: true },
    });

    if (!current) {
      throw new ApiError(404, "CONTACT_NOT_FOUND", "Pesan tidak ditemukan.");
    }

    if (current.status !== "FAILED") {
      throw new ApiError(
        409,
        "CONTACT_REPLY_NOT_RETRYABLE",
        "Balasan tidak dapat dikirim ulang.",
      );
    }

    throw new ApiError(
      422,
      "CONTACT_REPLY_RETRY_LIMIT",
      "Balasan sudah mencapai batas percobaan.",
    );
  }

  const updated = await prisma.contactReply.findUniqueOrThrow({
    where: { id: replyId },
    include: { createdByUser: userSelect },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "CONTACT_REPLY_RETRIED",
    module: "contact",
    entityType: "contact_reply",
    entityId: replyId,
    metadata: { messageId, attempts: reply.attempts },
  });

  return toContactReply(updated);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function plainTextToHtml(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br>");
}

function replyEmail(input: {
  subject: string;
  body: string;
  originalMessage: string;
  messageId: string;
}) {
  const text = [
    input.body,
    "",
    "---",
    "Pesan asli:",
    input.originalMessage,
    "",
    `Referensi: ${input.messageId}`,
  ].join("\n");

  const html = [
    `<p>${plainTextToHtml(input.body)}</p>`,
    "<hr>",
    "<p><strong>Pesan asli:</strong></p>",
    `<p>${plainTextToHtml(input.originalMessage)}</p>`,
    `<p style="color:#666;font-size:12px">Referensi: ${escapeHtml(
      input.messageId,
    )}</p>`,
  ].join("");

  return { text, html, subject: `Re: ${input.subject}` };
}

function replyError(error: string): string {
  return error.replace(/[\r\n]+/g, " ").slice(0, 500);
}

export async function processContactReplyQueue(limit = 50) {
  const replies = await prisma.contactReply.findMany({
    where: { status: "QUEUED" },
    include: {
      message: {
        select: { id: true, subject: true, message: true, email: true },
      },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;

  for (const reply of replies) {
    // Retry sudah menaikkan attempts saat masuk antrean; pengiriman pertama
    // dihitung di sini.
    const attempted = await prisma.contactReply.update({
      where: { id: reply.id },
      data: {
        ...(reply.attempts === 0 ? { attempts: { increment: 1 } } : {}),
        lastAttemptAt: new Date(),
      },
      select: { attempts: true },
    });

    const email = replyEmail({
      subject: reply.message.subject,
      body: reply.body,
      originalMessage: reply.message.message,
      messageId: reply.message.id,
    });
    const result = await sendEmail({
      to: reply.recipientEmail,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });

    if (result.ok) {
      await prisma.contactReply.update({
        where: { id: reply.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId: result.providerMessageId ?? null,
          errorMessage: null,
        },
      });
      sent += 1;
      await recordAuditBestEffort({
        action: "CONTACT_REPLY_SENT",
        module: "contact",
        entityType: "contact_reply",
        entityId: reply.id,
        metadata: {
          messageId: reply.message.id,
          attempts: attempted.attempts,
        },
      });
    } else {
      await prisma.contactReply.update({
        where: { id: reply.id },
        data: {
          status: "FAILED",
          errorMessage: replyError(
            result.error ?? result.errorCode ?? "Email gagal dikirim.",
          ),
        },
      });
      failed += 1;
      await recordAuditBestEffort({
        action: "CONTACT_REPLY_FAILED",
        module: "contact",
        entityType: "contact_reply",
        entityId: reply.id,
        metadata: {
          messageId: reply.message.id,
          attempts: attempted.attempts,
          errorCode: result.errorCode ?? null,
        },
      });
    }
  }

  return { processed: replies.length, sent, failed };
}

export async function deleteContactMessage(
  actor: AuthSession,
  id: string,
  input: ContactDeleteInput,
  requestId?: string | null,
) {
  requirePermission(actor, "contact.delete");

  const message = await findMessageOrThrow(id);

  if (input.confirmText !== "HAPUS") {
    throw new ApiError(
      422,
      "CONTACT_DELETE_CONFIRMATION",
      "Ketik HAPUS untuk mengonfirmasi.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.contactReply.deleteMany({ where: { messageId: id } });
    const deleted = await tx.contactMessage.deleteMany({ where: { id } });

    if (deleted.count === 0) {
      throw new ApiError(404, "CONTACT_NOT_FOUND", "Pesan tidak ditemukan.");
    }

    await recordAudit(
      {
        requestId,
        actor: actorContext(actor),
        action: "CONTACT_MESSAGE_DELETED",
        module: "contact",
        entityType: "contact_message",
        entityId: id,
        metadata: { lastStatus: message.status },
      },
      tx,
    );
  });
}

export async function submitPublicContact(
  input: ContactPublicInput,
  options: {
    ip: string | null;
    userAgent: string | null;
    idempotencyKey: string | null;
    requestId?: string | null;
  },
) {
  const email = input.email.trim().toLowerCase();
  const ipHash = hashValue(options.ip ?? "unknown");
  const emailKey = `contact:email:${hashValue(email)}`;
  const ipKey = `contact:ip:${ipHash}`;

  if (!input.consent) {
    throw new ApiError(
      422,
      "CONTACT_CONSENT_REQUIRED",
      "Persetujuan pemrosesan data wajib dicentang.",
    );
  }

  if (options.idempotencyKey) {
    const key = `contact:idem:${hashValue(options.idempotencyKey.slice(0, 64))}`;
    const claimed = await claimOneTimeKey(key, PUBLIC_WINDOW_SECONDS);

    if (!claimed) {
      return { received: true as const };
    }
  }

  const [emailCount, ipCount] = await Promise.all([
    consumeRateLimit(emailKey, PUBLIC_WINDOW_SECONDS),
    consumeRateLimit(ipKey, PUBLIC_WINDOW_SECONDS),
  ]);

  if (emailCount > EMAIL_LIMIT || ipCount > IP_LIMIT) {
    const shouldAudit = await claimOneTimeKey(
      `contact:ratelimit-audit:${ipHash}`,
      60 * 60,
    );

    if (shouldAudit) {
      await recordAuditBestEffort({
        requestId: options.requestId,
        actor: "SYSTEM",
        action: "CONTACT_RATE_LIMITED",
        module: "contact",
        outcome: "FAILURE",
        metadata: { ipHash },
      });
    }

    throw new ApiError(
      429,
      "CONTACT_RATE_LIMITED",
      "Terlalu banyak pengiriman. Coba lagi nanti.",
    );
  }

  if (input.website.trim()) {
    return { received: true as const };
  }

  const message = await prisma.contactMessage.create({
    data: {
      name: input.name,
      email,
      subject: input.subject,
      message: input.message,
      consentAt: new Date(),
      ipHash,
      userAgent: options.userAgent?.slice(0, 500) ?? null,
    },
  });

  await recordAuditBestEffort({
    requestId: options.requestId,
    actor: "SYSTEM",
    action: "CONTACT_MESSAGE_RECEIVED",
    module: "contact",
    entityType: "contact_message",
    entityId: message.id,
    metadata: { status: message.status },
  });

  await dispatchNotificationBestEffort({
    eventType: "CONTACT_MESSAGE_RECEIVED",
    module: "contact",
    entityType: "contact_message",
    entityId: message.id,
    linkUrl: `/cms/contact/${message.id}`,
    variables: {
      actorName: input.name,
      entityName: input.subject,
      action: "Buka pesan kontak",
    },
  });

  return { received: true as const };
}

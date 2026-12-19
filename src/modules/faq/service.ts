import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { getPagination, paginationMeta } from "@/lib/api/pagination";
import {
  getRateLimit,
  rateLimitHeaders,
  recordRateLimitFailure,
} from "@/lib/rate-limit";
import { hashValue } from "@/lib/security/hash";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit } from "@/modules/audit-log/service";
import { sanitizeFaqAnswer } from "./rich-text";
import {
  type FaqArchiveInput,
  type FaqCategoryCreateInput,
  type FaqCategoryListQuery,
  type FaqCategoryUpdateInput,
  type FaqCreateInput,
  type FaqListQuery,
  type FaqPublicQuery,
  type FaqPublishInput,
  type FaqRestoreInput,
  type FaqRevisionAction,
  type FaqUpdateInput,
} from "./schemas";
import {
  parseFaqSnapshot,
  toFaqCategory,
  toFaqDetail,
  toFaqRevisionDetail,
  toFaqRevisionSummary,
  toFaqSnapshot,
  toFaqSummary,
  toFeaturedFaqItem,
  toPublicFaqItem,
  type FaqLike,
  type FaqRevisionLike,
} from "./serializers";

const PUBLIC_CACHE_TAG = "faq";
const HOMEPAGE_CACHE_TAG = "faq:homepage";
const READ_LIMIT = 240;
const MUTATION_LIMIT = 60;

const userSelect = {
  select: { id: true, fullName: true },
} as const;

const categoryRefSelect = {
  select: { id: true, name: true, slug: true },
} as const;

const faqDetailInclude = {
  category: categoryRefSelect,
  createdByUser: userSelect,
  updatedByUser: userSelect,
  revisions: {
    orderBy: { revisionNumber: "desc" },
    take: 1,
    select: { revisionNumber: true },
  },
} satisfies Prisma.FaqInclude;

const faqListInclude = {
  category: categoryRefSelect,
} satisfies Prisma.FaqInclude;

const revisionInclude = {
  changedByUser: userSelect,
} satisfies Prisma.FaqRevisionInclude;

type FaqDetailRow = Prisma.FaqGetPayload<{ include: typeof faqDetailInclude }>;

type DbClient = Prisma.TransactionClient | typeof prisma;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function invalidatePublicCache(): void {
  for (const tag of [PUBLIC_CACHE_TAG, HOMEPAGE_CACHE_TAG]) {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Cache tag hanya tersedia di konteks request Next.js.
    }
  }
}

async function enforceActorRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `faq:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan FAQ. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `faq:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, READ_LIMIT);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan FAQ. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function assertStaleData(expectedUpdatedAt: string | undefined, actual: Date): void {
  if (
    expectedUpdatedAt !== undefined &&
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000
  ) {
    throw new ApiError(
      409,
      "FAQ_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

function hasPermission(actor: AuthSession, permission: string): boolean {
  return actor.user.permissions.includes(permission);
}

function assertQuestionLength(question: string): void {
  if (question.length > 150) {
    throw new ApiError(
      422,
      "FAQ_QUESTION_TOO_LONG",
      "Pertanyaan maksimal 150 karakter.",
    );
  }
}

function assertArchiveReason(reason: string): string {
  const value = reason.trim();

  if (value.length < 10 || value.length > 300) {
    throw new ApiError(
      422,
      "FAQ_ARCHIVE_REASON_REQUIRED",
      "Alasan arsip wajib diisi (10–300 karakter).",
    );
  }

  return value;
}

function toDetail(row: FaqDetailRow) {
  return toFaqDetail(row as FaqLike, row.revisions[0]?.revisionNumber ?? 0);
}

async function findFaqDetail(id: string): Promise<FaqDetailRow | null> {
  return prisma.faq.findUnique({ where: { id }, include: faqDetailInclude });
}

async function findFaqDetailOrThrow(id: string): Promise<FaqDetailRow> {
  const faq = await findFaqDetail(id);

  if (!faq) {
    throw new ApiError(404, "FAQ_NOT_FOUND", "FAQ tidak ditemukan.");
  }

  return faq;
}

async function assertCategoryAvailable(categoryId: string): Promise<void> {
  const category = await prisma.faqCategory.findUnique({
    where: { id: categoryId },
    select: { isActive: true },
  });

  if (!category) {
    throw new ApiError(
      404,
      "FAQ_CATEGORY_NOT_FOUND",
      "Kategori FAQ tidak ditemukan.",
    );
  }

  if (!category.isActive) {
    throw new ApiError(
      422,
      "FAQ_CATEGORY_INACTIVE",
      "Kategori FAQ tidak aktif.",
    );
  }
}

async function nextFeaturedOrder(
  db: DbClient,
  faqId: string | null,
): Promise<number> {
  const rows = await db.faq.findMany({
    where: {
      isFeatured: true,
      ...(faqId ? { id: { not: faqId } } : {}),
    },
    select: { featuredOrder: true },
  });
  const used = new Set(
    rows
      .map((row) => row.featuredOrder)
      .filter((order): order is number => order !== null),
  );

  for (let order = 0; order < 5; order += 1) {
    if (!used.has(order)) return order;
  }

  throw new ApiError(
    422,
    "FAQ_FEATURED_LIMIT",
    "Maksimal 5 FAQ unggulan.",
  );
}

async function assertFeaturedSlot(
  db: DbClient,
  faqId: string | null,
  order: number,
): Promise<void> {
  const [count, conflict] = await Promise.all([
    db.faq.count({
      where: {
        isFeatured: true,
        ...(faqId ? { id: { not: faqId } } : {}),
      },
    }),
    db.faq.findFirst({
      where: {
        isFeatured: true,
        featuredOrder: order,
        ...(faqId ? { id: { not: faqId } } : {}),
      },
      select: { id: true },
    }),
  ]);

  if (count >= 5) {
    throw new ApiError(
      422,
      "FAQ_FEATURED_LIMIT",
      "Maksimal 5 FAQ unggulan.",
    );
  }

  if (conflict) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Urutan unggulan tidak valid.",
    );
  }
}

async function nextRevisionNumber(
  tx: Prisma.TransactionClient,
  faqId: string,
): Promise<number> {
  const aggregate = await tx.faqRevision.aggregate({
    where: { faqId },
    _max: { revisionNumber: true },
  });

  return (aggregate._max.revisionNumber ?? 0) + 1;
}

async function writeRevision(
  tx: Prisma.TransactionClient,
  faq: {
    id: string;
    categoryId: string;
    question: string;
    answerHtml: string;
    answerText: string;
    status: FaqDetailRow["status"];
    isFeatured: boolean;
    featuredOrder: number | null;
  },
  action: FaqRevisionAction,
  actorId: string,
): Promise<number> {
  const revisionNumber = await nextRevisionNumber(tx, faq.id);

  await tx.faqRevision.create({
    data: {
      faqId: faq.id,
      revisionNumber,
      action,
      snapshot: toFaqSnapshot(faq),
      changedBy: actorId,
    },
  });

  return revisionNumber;
}

export async function listFaqs(actor: AuthSession, query: FaqListQuery) {
  requirePermission(actor, "faq.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const where: Prisma.FaqWhereInput = {
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.status ? { status: { in: query.status } } : {}),
    ...(query.isFeatured === undefined
      ? {}
      : { isFeatured: query.isFeatured }),
    ...(query.search
      ? {
          OR: [
            {
              question: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
            {
              answerText: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.FaqOrderByWithRelationInput =
    query.sort === "question"
      ? { question: query.order }
      : query.sort === "publishedAt"
        ? { publishedAt: query.order }
        : { updatedAt: query.order };
  const pagination = getPagination(query);

  const [rows, total] = await prisma.$transaction([
    prisma.faq.findMany({
      where,
      include: faqListInclude,
      orderBy,
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.faq.count({ where }),
  ]);

  return {
    data: rows.map((row) => toFaqSummary(row as FaqLike)),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getFaq(actor: AuthSession, id: string) {
  requirePermission(actor, "faq.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  return toDetail(await findFaqDetailOrThrow(id));
}

export async function createFaq(
  actor: AuthSession,
  input: FaqCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  assertQuestionLength(input.question);

  if (input.isFeatured) {
    throw new ApiError(
      422,
      "FAQ_FEATURED_REQUIRES_PUBLISHED",
      "FAQ harus terbit sebelum dijadikan unggulan.",
    );
  }

  await assertCategoryAvailable(input.categoryId);
  const answer = sanitizeFaqAnswer(input.answerHtml);

  const created = await prisma.$transaction(
    async (tx) => {
      const faq = await tx.faq.create({
        data: {
          categoryId: input.categoryId,
          question: input.question,
          answerHtml: answer.answerHtml,
          answerText: answer.answerText,
          createdBy: actor.user.id,
          updatedBy: actor.user.id,
        },
      });

      await writeRevision(tx, faq, "CREATED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_CREATED",
          module: "faq",
          entityType: "faq",
          entityId: faq.id,
          description: "Membuat FAQ",
          metadata: { categoryId: faq.categoryId },
        },
        tx,
      );

      if (answer.changed) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "FAQ_CONTENT_SANITIZED",
            module: "faq",
            entityType: "faq",
            entityId: faq.id,
            description: "Menormalisasi HTML jawaban FAQ",
          },
          tx,
        );
      }

      return faq;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  return toDetail(await findFaqDetailOrThrow(created.id));
}

export async function updateFaq(
  actor: AuthSession,
  id: string,
  input: FaqUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findFaqDetailOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "FAQ_ARCHIVED",
      "FAQ sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (existing.status === "PUBLISHED" && !hasPermission(actor, "faq.publish")) {
    throw new ApiError(
      403,
      "FAQ_PUBLISH_PERMISSION_REQUIRED",
      "Mengubah FAQ terbit memerlukan izin publikasi.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.question !== undefined) {
    assertQuestionLength(input.question);
  }

  if (input.categoryId !== undefined) {
    await assertCategoryAvailable(input.categoryId);
  }

  const answer =
    input.answerHtml !== undefined
      ? sanitizeFaqAnswer(input.answerHtml)
      : null;

  let isFeatured = existing.isFeatured;

  if (input.isFeatured !== undefined) {
    isFeatured = input.isFeatured;
  }

  if (input.featuredOrder !== undefined) {
    isFeatured = input.featuredOrder !== null;
  }

  let featuredOrder: number | null = null;

  if (isFeatured) {
    if (existing.status !== "PUBLISHED") {
      throw new ApiError(
        422,
        "FAQ_FEATURED_REQUIRES_PUBLISHED",
        "FAQ harus terbit sebelum dijadikan unggulan.",
      );
    }

    featuredOrder =
      input.featuredOrder ??
      (existing.isFeatured ? existing.featuredOrder : null) ??
      (await nextFeaturedOrder(prisma, id));

    await assertFeaturedSlot(prisma, id, featuredOrder);
  }

  const data: Prisma.FaqUncheckedUpdateManyInput = {
    updatedBy: actor.user.id,
    updatedAt: new Date(),
    isFeatured,
    featuredOrder,
    ...(input.categoryId !== undefined
      ? { categoryId: input.categoryId }
      : {}),
    ...(input.question !== undefined ? { question: input.question } : {}),
    ...(answer
      ? { answerHtml: answer.answerHtml, answerText: answer.answerText }
      : {}),
  };

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.faq.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { not: "ARCHIVED" },
        },
        data,
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "FAQ_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const faq = await tx.faq.findUniqueOrThrow({ where: { id } });
      await writeRevision(tx, faq, "UPDATED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_UPDATED",
          module: "faq",
          entityType: "faq",
          entityId: faq.id,
          description: "Mengubah FAQ",
          metadata: {
            fields: Object.keys(input).filter(
              (field) => field !== "expectedUpdatedAt",
            ),
          },
        },
        tx,
      );

      if (answer?.changed) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "FAQ_CONTENT_SANITIZED",
            module: "faq",
            entityType: "faq",
            entityId: faq.id,
            description: "Menormalisasi HTML jawaban FAQ",
          },
          tx,
        );
      }

      return faq;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (existing.status === "PUBLISHED" || updated.status === "PUBLISHED") {
    invalidatePublicCache();
  }

  return toDetail(await findFaqDetailOrThrow(id));
}

export async function publishFaq(
  actor: AuthSession,
  id: string,
  input: FaqPublishInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findFaqDetailOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "FAQ_ARCHIVED",
      "FAQ sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (existing.status === "PUBLISHED") {
    return toDetail(existing);
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (existing.status !== "DRAFT") {
    throw new ApiError(
      409,
      "FAQ_INVALID_TRANSITION",
      "Perubahan status tidak diizinkan.",
    );
  }

  await assertCategoryAvailable(existing.categoryId);
  const answer = sanitizeFaqAnswer(existing.answerHtml);

  const result = await prisma.$transaction(
    async (tx) => {
      const now = new Date();
      const claimed = await tx.faq.updateMany({
        where: {
          id,
          status: "DRAFT",
          updatedAt: existing.updatedAt,
        },
        data: {
          status: "PUBLISHED",
          publishedAt: existing.publishedAt ?? now,
          publishedBy: actor.user.id,
          updatedBy: actor.user.id,
          updatedAt: now,
          answerHtml: answer.answerHtml,
          answerText: answer.answerText,
        },
      });

      if (claimed.count === 0) {
        return null;
      }

      const faq = await tx.faq.findUniqueOrThrow({ where: { id } });
      await writeRevision(tx, faq, "PUBLISHED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_PUBLISHED",
          module: "faq",
          entityType: "faq",
          entityId: faq.id,
          description: "Menerbitkan FAQ",
        },
        tx,
      );

      if (answer.changed) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "FAQ_CONTENT_SANITIZED",
            module: "faq",
            entityType: "faq",
            entityId: faq.id,
            description: "Menormalisasi HTML jawaban FAQ",
          },
          tx,
        );
      }

      return faq;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (!result) {
    const current = await findFaqDetailOrThrow(id);

    if (current.status === "PUBLISHED") {
      return toDetail(current);
    }

    if (current.status === "ARCHIVED") {
      throw new ApiError(
        409,
        "FAQ_ARCHIVED",
        "FAQ sudah diarsipkan dan tidak dapat diubah.",
      );
    }

    throw new ApiError(
      409,
      "FAQ_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }

  invalidatePublicCache();

  return toDetail(await findFaqDetailOrThrow(id));
}

export async function archiveFaq(
  actor: AuthSession,
  id: string,
  input: FaqArchiveInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findFaqDetailOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "FAQ_ARCHIVED",
      "FAQ sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);
  const reason = assertArchiveReason(input.reason);

  const result = await prisma.$transaction(
    async (tx) => {
      const now = new Date();
      const claimed = await tx.faq.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { not: "ARCHIVED" },
        },
        data: {
          status: "ARCHIVED",
          archivedAt: now,
          archiveReason: reason,
          isFeatured: false,
          featuredOrder: null,
          updatedBy: actor.user.id,
          updatedAt: now,
        },
      });

      if (claimed.count === 0) {
        return null;
      }

      const faq = await tx.faq.findUniqueOrThrow({ where: { id } });
      await writeRevision(tx, faq, "ARCHIVED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_ARCHIVED",
          module: "faq",
          entityType: "faq",
          entityId: faq.id,
          description: "Mengarsipkan FAQ",
          metadata: { reason },
        },
        tx,
      );

      return faq;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (!result) {
    const current = await findFaqDetailOrThrow(id);

    if (current.status === "ARCHIVED") {
      throw new ApiError(
        409,
        "FAQ_ARCHIVED",
        "FAQ sudah diarsipkan dan tidak dapat diubah.",
      );
    }

    throw new ApiError(
      409,
      "FAQ_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }

  invalidatePublicCache();

  return toDetail(await findFaqDetailOrThrow(id));
}

export async function listFaqRevisions(
  actor: AuthSession,
  id: string,
  query: { page: number; limit: number },
) {
  requirePermission(actor, "faq.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const faq = await prisma.faq.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!faq) {
    throw new ApiError(404, "FAQ_NOT_FOUND", "FAQ tidak ditemukan.");
  }

  const pagination = getPagination(query);
  const where = { faqId: id };
  const [rows, total] = await prisma.$transaction([
    prisma.faqRevision.findMany({
      where,
      include: revisionInclude,
      orderBy: { revisionNumber: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.faqRevision.count({ where }),
  ]);

  return {
    data: rows.map((row) => toFaqRevisionSummary(row as FaqRevisionLike)),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getFaqRevision(
  actor: AuthSession,
  id: string,
  revisionId: string,
) {
  requirePermission(actor, "faq.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const revision = await prisma.faqRevision.findFirst({
    where: { id: revisionId, faqId: id },
    include: revisionInclude,
  });

  if (!revision) {
    throw new ApiError(
      404,
      "FAQ_REVISION_NOT_FOUND",
      "Revisi FAQ tidak ditemukan.",
    );
  }

  return toFaqRevisionDetail(revision as FaqRevisionLike);
}

export async function restoreFaqRevision(
  actor: AuthSession,
  id: string,
  revisionId: string,
  input: FaqRestoreInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findFaqDetailOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "FAQ_ARCHIVED",
      "FAQ sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const revision = await prisma.faqRevision.findFirst({
    where: { id: revisionId, faqId: id },
  });

  if (!revision) {
    throw new ApiError(
      404,
      "FAQ_REVISION_NOT_FOUND",
      "Revisi FAQ tidak ditemukan.",
    );
  }

  const snapshot = parseFaqSnapshot(revision.snapshot);
  await assertCategoryAvailable(snapshot.categoryId);
  assertQuestionLength(snapshot.question);
  const answer = sanitizeFaqAnswer(snapshot.answerHtml);

  let featuredOrder: number | null = null;

  if (snapshot.isFeatured) {
    if (existing.status !== "PUBLISHED") {
      throw new ApiError(
        422,
        "FAQ_FEATURED_REQUIRES_PUBLISHED",
        "FAQ harus terbit sebelum dijadikan unggulan.",
      );
    }

    if (snapshot.featuredOrder === null) {
      throw new ApiError(
        422,
        "VALIDATION_ERROR",
        "Urutan unggulan tidak valid.",
      );
    }

    featuredOrder = snapshot.featuredOrder;
    await assertFeaturedSlot(prisma, id, featuredOrder);
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.faq.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { not: "ARCHIVED" },
        },
        data: {
          categoryId: snapshot.categoryId,
          question: snapshot.question,
          answerHtml: answer.answerHtml,
          answerText: answer.answerText,
          isFeatured: snapshot.isFeatured,
          featuredOrder,
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "FAQ_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const faq = await tx.faq.findUniqueOrThrow({ where: { id } });
      await writeRevision(tx, faq, "RESTORED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_REVISION_RESTORED",
          module: "faq",
          entityType: "faq",
          entityId: faq.id,
          description: "Memulihkan revisi FAQ",
          metadata: {
            revisionId,
            revisionNumber: revision.revisionNumber,
          },
        },
        tx,
      );

      if (answer.changed) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "FAQ_CONTENT_SANITIZED",
            module: "faq",
            entityType: "faq",
            entityId: faq.id,
            description: "Menormalisasi HTML jawaban FAQ",
          },
          tx,
        );
      }

      return faq;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (updated.status === "PUBLISHED") {
    invalidatePublicCache();
  }

  return toDetail(await findFaqDetailOrThrow(id));
}

export async function listFaqCategories(
  actor: AuthSession,
  query: FaqCategoryListQuery,
) {
  requirePermission(actor, "faq.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const where: Prisma.FaqCategoryWhereInput = {
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    ...(query.search
      ? {
          OR: [
            {
              name: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
            {
              slug: {
                contains: query.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
  const pagination = getPagination(query);

  const [rows, total] = await prisma.$transaction([
    prisma.faqCategory.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.faqCategory.count({ where }),
  ]);

  const counts = await Promise.all(
    rows.map(async (category) => {
      const [faqCount, publishedCount] = await Promise.all([
        prisma.faq.count({ where: { categoryId: category.id } }),
        prisma.faq.count({
          where: { categoryId: category.id, status: "PUBLISHED" },
        }),
      ]);

      return toFaqCategory(category, { faqCount, publishedCount });
    }),
  );

  return {
    data: counts,
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

async function categoryWithCounts(id: string) {
  const category = await prisma.faqCategory.findUnique({ where: { id } });

  if (!category) {
    throw new ApiError(
      404,
      "FAQ_CATEGORY_NOT_FOUND",
      "Kategori FAQ tidak ditemukan.",
    );
  }

  const [faqCount, publishedCount] = await Promise.all([
    prisma.faq.count({ where: { categoryId: id } }),
    prisma.faq.count({ where: { categoryId: id, status: "PUBLISHED" } }),
  ]);

  return toFaqCategory(category, { faqCount, publishedCount });
}

async function assertCategoryUnique(
  input: { name?: string; slug?: string },
  excludeId?: string,
): Promise<void> {
  if (input.slug !== undefined) {
    const slugOwner = await prisma.faqCategory.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });

    if (slugOwner && slugOwner.id !== excludeId) {
      throw new ApiError(
        409,
        "FAQ_SLUG_DUPLICATE",
        "Slug kategori sudah dipakai.",
      );
    }
  }

  if (input.name !== undefined) {
    const nameOwner = await prisma.faqCategory.findFirst({
      where: {
        name: { equals: input.name, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (nameOwner) {
      throw new ApiError(
        422,
        "VALIDATION_ERROR",
        "Nama kategori sudah dipakai.",
      );
    }
  }
}

export async function createFaqCategory(
  actor: AuthSession,
  input: FaqCategoryCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);
  await assertCategoryUnique(input);

  const category = await prisma.$transaction(
    async (tx) => {
      const created = await tx.faqCategory.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
          createdBy: actor.user.id,
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_CATEGORY_CREATED",
          module: "faq",
          entityType: "faq_category",
          entityId: created.id,
          description: "Membuat kategori FAQ",
          metadata: { slug: created.slug },
        },
        tx,
      );

      return created;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidatePublicCache();

  return categoryWithCounts(category.id);
}

export async function updateFaqCategory(
  actor: AuthSession,
  id: string,
  input: FaqCategoryUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "faq.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await prisma.faqCategory.findUnique({ where: { id } });

  if (!existing) {
    throw new ApiError(
      404,
      "FAQ_CATEGORY_NOT_FOUND",
      "Kategori FAQ tidak ditemukan.",
    );
  }

  await assertCategoryUnique(input, id);

  await prisma.$transaction(
    async (tx) => {
      await tx.faqCategory.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FAQ_CATEGORY_UPDATED",
          module: "faq",
          entityType: "faq_category",
          entityId: id,
          description: "Mengubah kategori FAQ",
          metadata: {
            fields: Object.keys(input),
          },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidatePublicCache();

  return categoryWithCounts(id);
}

export async function deleteFaqCategory(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
): Promise<void> {
  requirePermission(actor, "faq.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await prisma.faqCategory.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new ApiError(
      404,
      "FAQ_CATEGORY_NOT_FOUND",
      "Kategori FAQ tidak ditemukan.",
    );
  }

  const used = await prisma.faq.count({ where: { categoryId: id } });

  if (used > 0) {
    throw new ApiError(
      409,
      "FAQ_CATEGORY_IN_USE",
      "Kategori masih dipakai FAQ.",
    );
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.faqCategory.delete({ where: { id } });
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "FAQ_CATEGORY_DELETED",
            module: "faq",
            entityType: "faq_category",
            entityId: id,
            description: "Menghapus kategori FAQ",
          },
          tx,
        );
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      throw new ApiError(
        409,
        "FAQ_CATEGORY_IN_USE",
        "Kategori masih dipakai FAQ.",
      );
    }

    throw error;
  }

  invalidatePublicCache();
}

type PublicFaqPageInput = {
  search?: string;
  category?: string;
  page: number;
  limit: number;
};

async function loadPublicFaqPage(input: PublicFaqPageInput) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const where: Prisma.FaqWhereInput = {
    status: "PUBLISHED",
    category: {
      isActive: true,
      ...(input.category ? { slug: input.category } : {}),
    },
    ...(input.search
      ? {
          OR: [
            {
              question: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            },
            {
              answerText: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.faq.findMany({
      where,
      include: faqListInclude,
      orderBy: [
        { category: { sortOrder: "asc" } },
        { publishedAt: "desc" },
        { id: "asc" },
      ],
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
    prisma.faq.count({ where }),
  ]);

  return { rows, total };
}

export async function readPublicFaqs(query: FaqPublicQuery) {
  const result = await loadPublicFaqPage({
    search: query.search,
    category: query.category,
    page: query.page,
    limit: query.limit,
  });
  const groups = new Map<
    string,
    {
      category: { name: string; slug: string };
      items: ReturnType<typeof toPublicFaqItem>[];
    }
  >();

  for (const row of result.rows) {
    const existing = groups.get(row.categoryId);

    if (existing) {
      existing.items.push(toPublicFaqItem(row as FaqLike));
    } else {
      groups.set(row.categoryId, {
        category: { name: row.category.name, slug: row.category.slug },
        items: [toPublicFaqItem(row as FaqLike)],
      });
    }
  }

  return {
    data: [...groups.values()],
    meta: paginationMeta(query.page, query.limit, result.total),
  };
}

export async function getPublicFaqs(
  query: FaqPublicQuery,
  ip: string | null,
) {
  await enforcePublicRateLimit(ip);
  return readPublicFaqs(query);
}

async function loadFeaturedFaqs() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(HOMEPAGE_CACHE_TAG);

  return prisma.faq.findMany({
    where: {
      status: "PUBLISHED",
      isFeatured: true,
      category: { isActive: true },
    },
    include: faqListInclude,
    orderBy: { featuredOrder: "asc" },
    take: 5,
  });
}

export async function readFeaturedFaqs() {
  const rows = await loadFeaturedFaqs();
  return rows.map((row) => toFeaturedFaqItem(row as FaqLike));
}

export async function getFeaturedFaqs(ip: string | null) {
  await enforcePublicRateLimit(ip);
  return readFeaturedFaqs();
}

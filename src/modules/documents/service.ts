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
import { extractGoogleDriveFileId } from "@/lib/google-drive";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit, recordAuditBestEffort } from "@/modules/audit-log/service";
import { dateOnlyToUtc, todayWibDate } from "@/modules/members/normalize";
import {
  DOCUMENT_CATEGORIES,
  assertDocumentVersionLimit,
  assertNumberFormat,
  documentNumberPreview,
  documentDownloadSchema,
  documentListQuerySchema,
  documentPublicListQuerySchema,
  documentUpdateSchema,
  documentArchiveSchema,
  documentNumberRuleUpdateSchema,
  formatDocumentNumber,
  normalizeTags,
  validateDocumentMetadata,
  type DocumentCategory,
  type DocumentCreateInput,
  type DocumentListQuery,
  type DocumentPublicListQuery,
  type DocumentResetPeriod,
  type DocumentUpdateInput,
  type DocumentVersionCreateInput,
  type NumberRuleLike,
} from "./schemas";
import {
  documentFilename,
  toDocumentDetail,
  toDocumentSummary,
  toDocumentVersion,
  toPublicDocumentDetail,
  toPublicDocumentList,
} from "./serializers";

const PUBLIC_CACHE_TAG = "documents-public";

const userSelect = {
  select: { id: true, fullName: true },
} as const;

const versionInclude = {
  uploadedByUser: userSelect,
} satisfies Prisma.DocumentVersionInclude;

const detailInclude = {
  createdByUser: userSelect,
  updatedByUser: userSelect,
  versions: {
    include: versionInclude,
    orderBy: { versionNumber: "desc" },
  },
} satisfies Prisma.DocumentInclude;

const listInclude = {
  versions: {
    where: { isCurrent: true },
    include: versionInclude,
  },
} satisfies Prisma.DocumentInclude;

type RuleRow = {
  id: string;
  code: string;
  format: string;
  next_number: number;
  reset_period: DocumentResetPeriod;
  last_reset_year: number | null;
};

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function publicCacheInvalidate(): void {
  try {
    revalidateTag(PUBLIC_CACHE_TAG, "max");
  } catch {
    // Cache tag hanya tersedia di konteks request Next.js.
  }
}

async function enforceRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `documents:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan dokumen. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(
  scope: string,
  ip: string | null,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `documents:public:${scope}:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan dokumen. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

function assertStaleData(expectedUpdatedAt: string | undefined, actual: Date): void {
  if (
    expectedUpdatedAt !== undefined &&
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000
  ) {
    throw new ApiError(
      409,
      "DOC_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

function driveVersionFields(input: {
  driveUrl: string;
  mimeType: string;
  originalFilename?: string | null;
  sizeBytes?: number | null;
}) {
  const driveFileId = extractGoogleDriveFileId(input.driveUrl);

  if (!driveFileId) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Gunakan tautan berkas Google Drive, bukan folder atau Google Docs.",
    );
  }

  return {
    driveUrl: input.driveUrl,
    driveFileId,
    mimeType: input.mimeType,
    originalFilename: input.originalFilename ?? null,
    sizeBytes: input.sizeBytes ?? null,
  };
}

async function assertAdministrationExists(
  administrationId: string | null | undefined,
): Promise<void> {
  if (!administrationId) return;

  const administration = await prisma.administration.findUnique({
    where: { id: administrationId },
    select: { id: true },
  });

  if (!administration) {
    throw new ApiError(
      422,
      "DOC_ADMINISTRATION_NOT_FOUND",
      "Administrasi tidak ditemukan.",
    );
  }
}

function ruleLike(rule: {
  code: string;
  format: string;
  nextNumber: number;
  resetPeriod: DocumentResetPeriod;
  lastResetYear: number | null;
}): NumberRuleLike {
  return {
    code: rule.code,
    format: rule.format,
    nextNumber: rule.nextNumber,
    resetPeriod: rule.resetPeriod,
    lastResetYear: rule.lastResetYear,
  };
}

function serializedRule(rule: {
  category: DocumentCategory;
  code: string;
  format: string;
  nextNumber: number;
  resetPeriod: DocumentResetPeriod;
  lastResetYear: number | null;
  updatedAt: Date;
}) {
  return {
    category: rule.category,
    code: rule.code,
    format: rule.format,
    nextNumber: rule.nextNumber,
    resetPeriod: rule.resetPeriod,
    lastResetYear: rule.lastResetYear,
    preview: documentNumberPreview(ruleLike(rule)),
    updatedAt: rule.updatedAt.toISOString(),
  };
}

function normalizeDocumentListQuery(query: unknown): DocumentListQuery {
  const parsed = documentListQuerySchema.safeParse(query);

  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.");
  }

  return parsed.data;
}

function toDocumentWhere(query: DocumentListQuery): Prisma.DocumentWhereInput {
  return {
    ...(query.category ? { category: query.category } : {}),
    ...(query.visibility ? { visibility: query.visibility } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.tag ? { tags: { has: query.tag.toLowerCase() } } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: "insensitive" } },
            { documentNumber: { contains: query.search, mode: "insensitive" } },
            { description: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(query.year
      ? {
          documentDate: {
            gte: new Date(`${query.year}-01-01T00:00:00.000Z`),
            lt: new Date(`${query.year + 1}-01-01T00:00:00.000Z`),
          },
        }
      : {}),
    ...(query.dateFrom || query.dateTo
      ? {
          documentDate: {
            ...(query.dateFrom ? { gte: dateOnlyToUtc(query.dateFrom) } : {}),
            ...(query.dateTo ? { lte: dateOnlyToUtc(query.dateTo) } : {}),
          },
        }
      : {}),
  };
}

export async function listDocuments(actor: AuthSession, queryInput: unknown) {
  requirePermission(actor, "documents.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const query = normalizeDocumentListQuery(queryInput);
  const pagination = getPagination(query);
  const where = toDocumentWhere(query);
  const orderBy: Prisma.DocumentOrderByWithRelationInput = {
    [query.sort]: query.order,
  };
  const [rows, total] = await Promise.all([
    prisma.document.findMany({
      where,
      include: listInclude,
      orderBy,
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.document.count({ where }),
  ]);

  return {
    data: rows.map((document) =>
      toDocumentSummary(document, document.versions[0] ?? null),
    ),
    meta: paginationMeta(query.page, query.limit, total),
  };
}

export async function createDocument(
  actor: AuthSession,
  input: DocumentCreateInput,
  requestId: string,
) {
  requirePermission(actor, "documents.upload");
  await enforceRateLimit(actor, "upload", 20, 3_600);

  const metadata = validateDocumentMetadata(input.category, input.metadata, {
    required: true,
  });
  await assertAdministrationExists(input.administrationId);
  const drive = driveVersionFields(input);

  const now = new Date();
  const year = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
    }).format(now),
  );

  let saved: Prisma.DocumentGetPayload<{ include: typeof detailInclude }> | null =
    null;

  for (let attempt = 0; attempt < 2 && !saved; attempt += 1) {
    try {
      saved = await prisma.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<RuleRow[]>`
            SELECT id, code, format, next_number, reset_period, last_reset_year
            FROM document_number_rules
            WHERE category = ${input.category}::document_category
            FOR UPDATE
          `;
          const rule = rows[0];

          if (!rule) {
            throw new ApiError(
              500,
              "DOC_NUMBER_RULE_NOT_FOUND",
              "Aturan nomor dokumen tidak ditemukan.",
            );
          }

          let next = rule.next_number;

          if (
            rule.reset_period === "YEAR" &&
            rule.last_reset_year !== null &&
            rule.last_reset_year !== year
          ) {
            next = 1;
          }

          let candidate = "";

          for (let numberAttempt = 0; numberAttempt < 3; numberAttempt += 1) {
            candidate = formatDocumentNumber(
              { code: rule.code, format: rule.format },
              next,
              now,
            );
            const exists = await tx.document.findUnique({
              where: { documentNumber: candidate },
              select: { id: true },
            });

            if (!exists) break;
            next += 1;

            if (numberAttempt === 2) {
              throw new ApiError(
                409,
                "DOC_NUMBER_CONFLICT",
                "Nomor dokumen sudah dipakai.",
              );
            }
          }

          const created = await tx.document.create({
            data: {
              documentNumber: candidate,
              category: input.category,
              title: input.title,
              description: input.description ?? null,
              documentDate: dateOnlyToUtc(input.documentDate),
              visibility: input.visibility,
              status: "ACTIVE",
              administrationId: input.administrationId ?? null,
              tags: normalizeTags(input.tags),
              metadata: metadata as Prisma.InputJsonValue,
              issuedAt: now,
              createdBy: actor.user.id,
              updatedBy: actor.user.id,
              versions: {
                create: {
                  versionNumber: 1,
                  isCurrent: true,
                  changeNote: "Versi awal",
                  uploadedBy: actor.user.id,
                  ...drive,
                },
              },
            },
            include: detailInclude,
          });

          await tx.documentNumberRule.update({
            where: { category: input.category },
            data: {
              nextNumber: next + 1,
              lastResetYear: year,
              updatedBy: actor.user.id,
            },
          });

          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "DOCUMENT_CREATED",
              module: "documents",
              entityType: "document",
              entityId: created.id,
              description: "Membuat dokumen",
              metadata: {
                documentNumber: candidate,
                category: input.category,
                visibility: input.visibility,
              },
            },
            tx,
          );
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "DOCUMENT_NUMBER_ISSUED",
              module: "documents",
              entityType: "document",
              entityId: created.id,
              description: "Menerbitkan nomor dokumen",
              metadata: {
                documentNumber: candidate,
                category: input.category,
                sequence: next,
              },
            },
            tx,
          );

          return created;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
    } catch (error) {
      if (
        attempt === 0 &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        continue;
      }

      throw error;
    }
  }

  if (!saved) {
    throw new ApiError(
      409,
      "DOC_NUMBER_CONFLICT",
      "Nomor dokumen sudah dipakai.",
    );
  }

  if (saved.visibility === "PUBLIC") {
    publicCacheInvalidate();
  }

  return toDocumentDetail(saved, saved.versions);
}

export async function getDocument(actor: AuthSession, id: string) {
  requirePermission(actor, "documents.read");
  await enforceRateLimit(actor, "detail", 300, 60);

  const document = await prisma.document.findUnique({
    where: { id },
    include: detailInclude,
  });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  return toDocumentDetail(document, document.versions);
}

export async function updateDocument(
  actor: AuthSession,
  id: string,
  input: DocumentUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "documents.update");
  await enforceRateLimit(actor, "update", 60, 60);

  const parsed = documentUpdateSchema.safeParse(input);

  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.");
  }

  const value = parsed.data;
  const document = await prisma.document.findUnique({ where: { id } });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  if (document.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "DOC_ARCHIVED",
      "Dokumen diarsipkan; pulihkan sebelum mengubah.",
    );
  }

  if (value.category !== undefined) {
    throw new ApiError(
      422,
      "DOC_CATEGORY_IMMUTABLE",
      "Kategori tidak dapat diubah setelah nomor terbit.",
    );
  }

  if (value.documentNumber !== undefined) {
    throw new ApiError(
      422,
      "DOC_NUMBER_IMMUTABLE",
      "Nomor dokumen tidak dapat diubah.",
    );
  }

  assertStaleData(value.expectedUpdatedAt, document.updatedAt);
  await assertAdministrationExists(value.administrationId);

  const targetVisibility = value.visibility ?? document.visibility;
  const metadata =
    value.metadata === undefined
      ? document.metadata
      : validateDocumentMetadata(document.category, value.metadata);
  const tags = value.tags === undefined ? document.tags : normalizeTags(value.tags);
  const visibilityChanged = targetVisibility !== document.visibility;

  const updated = await prisma.$transaction(
    async (tx) => {
      const saved = await tx.document.update({
        where: { id },
        data: {
          ...(value.title !== undefined ? { title: value.title } : {}),
          ...(value.description !== undefined
            ? { description: value.description }
            : {}),
          ...(value.documentDate !== undefined
            ? { documentDate: dateOnlyToUtc(value.documentDate) }
            : {}),
          ...(value.visibility !== undefined
            ? { visibility: value.visibility }
            : {}),
          ...(value.tags !== undefined ? { tags } : {}),
          ...(value.metadata !== undefined
            ? { metadata: metadata as Prisma.InputJsonValue }
            : {}),
          ...(value.administrationId !== undefined
            ? { administrationId: value.administrationId }
            : {}),
          updatedBy: actor.user.id,
        },
        include: detailInclude,
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_UPDATED",
          module: "documents",
          entityType: "document",
          entityId: id,
          description: "Mengubah metadata dokumen",
        },
        tx,
      );

      if (visibilityChanged) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "DOCUMENT_VISIBILITY_CHANGED",
            module: "documents",
            entityType: "document",
            entityId: id,
            description: "Mengubah visibilitas dokumen",
            metadata: {
              from: document.visibility,
              to: targetVisibility,
            },
          },
          tx,
        );
      }

      return saved;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (document.visibility === "PUBLIC" || updated.visibility === "PUBLIC") {
    publicCacheInvalidate();
  }

  return toDocumentDetail(updated, updated.versions);
}

export async function uploadDocumentVersion(
  actor: AuthSession,
  id: string,
  input: DocumentVersionCreateInput,
  requestId: string,
) {
  requirePermission(actor, "documents.upload");
  await enforceRateLimit(actor, "version", 20, 3_600);

  const drive = driveVersionFields(input);
  const document = await prisma.document.findUnique({
    where: { id },
    select: { id: true, status: true, visibility: true },
  });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  if (document.status === "ARCHIVED") {
    throw new ApiError(
      422,
      "DOC_ARCHIVED",
      "Dokumen diarsipkan; pulihkan sebelum menambah versi.",
    );
  }

  const versionCount = await prisma.documentVersion.count({
    where: { documentId: id },
  });
  assertDocumentVersionLimit(versionCount);

  const saved = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM documents WHERE id = ${id}::uuid FOR UPDATE`;

      const locked = await tx.document.findUnique({
        where: { id },
        select: { id: true, status: true },
      });

      if (!locked) {
        throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
      }

      if (locked.status === "ARCHIVED") {
        throw new ApiError(
          422,
          "DOC_ARCHIVED",
          "Dokumen diarsipkan; pulihkan sebelum menambah versi.",
        );
      }

      const lockedCount = await tx.documentVersion.count({
        where: { documentId: id },
      });

      if (lockedCount !== versionCount) {
        throw new ApiError(
          409,
          "DOC_VERSION_CONFLICT",
          "Versi lain sedang dibuat. Muat ulang.",
        );
      }

      assertDocumentVersionLimit(lockedCount);

      const duplicate = await tx.documentVersion.findFirst({
        where: { documentId: id, driveFileId: drive.driveFileId },
        select: { id: true },
      });

      if (duplicate) {
        throw new ApiError(
          422,
          "DOC_VERSION_DUPLICATE",
          "Berkas sama dengan versi yang sudah ada.",
        );
      }

      const versionNumber = lockedCount + 1;

      await tx.documentVersion.updateMany({
        where: { documentId: id, isCurrent: true },
        data: { isCurrent: false },
      });

      const created = await tx.documentVersion.create({
        data: {
          documentId: id,
          versionNumber,
          isCurrent: true,
          changeNote: input.changeNote,
          uploadedBy: actor.user.id,
          ...drive,
        },
        include: versionInclude,
      });

      await tx.document.update({
        where: { id },
        data: { updatedBy: actor.user.id },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_VERSION_UPLOADED",
          module: "documents",
          entityType: "document",
          entityId: id,
          description: "Menambahkan versi dokumen baru",
          metadata: { versionNumber },
        },
        tx,
      );
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_VERSION_ACTIVATED",
          module: "documents",
          entityType: "document",
          entityId: id,
          description: "Mengaktifkan versi dokumen baru",
          metadata: { versionNumber },
        },
        tx,
      );

      return created;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (document.visibility === "PUBLIC") {
    publicCacheInvalidate();
  }

  return toDocumentVersion(saved);
}

export async function listDocumentVersions(actor: AuthSession, id: string) {
  requirePermission(actor, "documents.read");
  await enforceRateLimit(actor, "versions", 120, 60);

  const document = await prisma.document.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  const versions = await prisma.documentVersion.findMany({
    where: { documentId: id },
    include: versionInclude,
    orderBy: { versionNumber: "desc" },
  });

  return versions.map(toDocumentVersion);
}

export async function downloadDocument(
  actor: AuthSession,
  id: string,
  body: unknown,
  requestId: string,
  ip: string | null,
  userAgent: string | null,
) {
  const parsed = documentDownloadSchema.safeParse(body ?? {});

  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.");
  }

  requirePermission(actor, "documents.read");
  await enforceRateLimit(actor, "download", 120, 3_600);

  const document = await prisma.document.findUnique({
    where: { id },
    include: {
      versions: {
        where: { isCurrent: true },
        include: versionInclude,
      },
    },
  });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  let version: (typeof document.versions)[number] | null =
    document.versions[0] ?? null;

  if (parsed.data.versionId) {
    version = await prisma.documentVersion.findFirst({
      where: { id: parsed.data.versionId, documentId: id },
      include: versionInclude,
    });
  }

  if (!version) {
    throw new ApiError(404, "DOC_VERSION_NOT_FOUND", "Versi dokumen tidak ditemukan.");
  }

  if (document.visibility === "PRIVATE") {
    if (!actor.user.permissions.includes("documents.private.read")) {
      throw new ApiError(
        403,
        "DOC_PRIVATE_ACCESS_DENIED",
        "Anda tidak memiliki akses ke dokumen privat.",
      );
    }

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "DOCUMENT_DOWNLOADED",
      module: "documents",
      entityType: "document",
      entityId: id,
      description: "Mengunduh dokumen privat",
      ip,
      userAgent,
      metadata: { versionId: version.id, versionNumber: version.versionNumber },
    });
  }

  return {
    url: version.driveUrl,
    provider: "google_drive" as const,
    filename: documentFilename(document.title, version.mimeType),
  };
}

export async function archiveDocument(
  actor: AuthSession,
  id: string,
  body: unknown,
  requestId: string,
) {
  requirePermission(actor, "documents.archive");
  await enforceRateLimit(actor, "archive", 60, 60);

  const parsed = documentArchiveSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(
      422,
      "DOC_ARCHIVE_REASON_REQUIRED",
      "Alasan arsip wajib diisi (10–300 karakter).",
    );
  }

  const input = parsed.data;
  const document = await prisma.document.findUnique({ where: { id } });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  if (document.status === "ARCHIVED") {
    const existing = await prisma.document.findUniqueOrThrow({
      where: { id },
      include: detailInclude,
    });

    return toDocumentDetail(existing, existing.versions);
  }

  assertStaleData(input.expectedUpdatedAt, document.updatedAt);
  const archivedAt = new Date();

  const saved = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.document.update({
        where: { id },
        data: {
          status: "ARCHIVED",
          archivedAt,
          archiveReason: input.reason,
          updatedBy: actor.user.id,
        },
        include: detailInclude,
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_ARCHIVED",
          module: "documents",
          entityType: "document",
          entityId: id,
          description: "Mengarsipkan dokumen",
          metadata: { reason: input.reason },
        },
        tx,
      );

      return updated;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (document.visibility === "PUBLIC") {
    publicCacheInvalidate();
  }

  return toDocumentDetail(saved, saved.versions);
}

export async function restoreDocument(
  actor: AuthSession,
  id: string,
  requestId: string,
) {
  requirePermission(actor, "documents.archive");
  await enforceRateLimit(actor, "restore", 60, 60);

  const document = await prisma.document.findUnique({ where: { id } });

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  if (document.status !== "ARCHIVED") {
    throw new ApiError(
      409,
      "DOC_NOT_ARCHIVED",
      "Dokumen tidak sedang diarsipkan.",
    );
  }

  const saved = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.document.update({
        where: { id },
        data: {
          status: "ACTIVE",
          archivedAt: null,
          archiveReason: null,
          updatedBy: actor.user.id,
        },
        include: detailInclude,
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_RESTORED",
          module: "documents",
          entityType: "document",
          entityId: id,
          description: "Memulihkan dokumen",
        },
        tx,
      );

      return updated;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (saved.visibility === "PUBLIC") {
    publicCacheInvalidate();
  }

  return toDocumentDetail(saved, saved.versions);
}

export async function listDocumentNumberRules(actor: AuthSession) {
  requirePermission(actor, "documents.read");
  await enforceRateLimit(actor, "number-rules-read", 120, 60);

  const rules = await prisma.documentNumberRule.findMany();
  const byCategory = new Map(rules.map((rule) => [rule.category, rule]));

  return DOCUMENT_CATEGORIES.flatMap((category) => {
    const rule = byCategory.get(category);
    return rule ? [serializedRule(rule)] : [];
  });
}

export async function updateDocumentNumberRule(
  actor: AuthSession,
  categoryInput: string,
  body: unknown,
  requestId: string,
) {
  requirePermission(actor, "documents.number.manage");
  await enforceRateLimit(actor, "number-rules-update", 30, 60);

  if (!DOCUMENT_CATEGORIES.includes(categoryInput as DocumentCategory)) {
    throw new ApiError(
      404,
      "DOC_NUMBER_RULE_NOT_FOUND",
      "Aturan nomor dokumen tidak ditemukan.",
    );
  }

  const category = categoryInput as DocumentCategory;
  const parsed = documentNumberRuleUpdateSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.");
  }

  assertNumberFormat(parsed.data.format);
  const now = new Date();
  const year = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
    }).format(now),
  );

  const saved = await prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<RuleRow[]>`
        SELECT id, code, format, next_number, reset_period, last_reset_year
        FROM document_number_rules
        WHERE category = ${category}::document_category
        FOR UPDATE
      `;
      const rule = rows[0];

      if (!rule) {
        throw new ApiError(
          404,
          "DOC_NUMBER_RULE_NOT_FOUND",
          "Aturan nomor dokumen tidak ditemukan.",
        );
      }

      const resetPeriod = parsed.data.resetPeriod ?? rule.reset_period;
      let next = rule.next_number;

      if (
        resetPeriod === "YEAR" &&
        rule.last_reset_year !== null &&
        rule.last_reset_year !== year
      ) {
        next = 1;
      }

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const candidate = formatDocumentNumber(
          { code: rule.code, format: parsed.data.format },
          next,
          now,
        );
        const exists = await tx.document.findUnique({
          where: { documentNumber: candidate },
          select: { id: true },
        });

        if (!exists) break;
        next += 1;

        if (attempt === 2) {
          throw new ApiError(
            409,
            "DOC_NUMBER_CONFLICT",
            "Nomor dokumen sudah dipakai.",
          );
        }
      }

      const updated = await tx.documentNumberRule.update({
        where: { category },
        data: {
          format: parsed.data.format,
          resetPeriod,
          nextNumber: next,
          lastResetYear: resetPeriod === "YEAR" ? year : rule.last_reset_year,
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "DOCUMENT_NUMBER_RULE_UPDATED",
          module: "documents",
          entityType: "document_number_rule",
          entityId: updated.id,
          description: "Mengubah format nomor dokumen",
          metadata: {
            category,
            format: updated.format,
            resetPeriod,
          },
        },
        tx,
      );

      return updated;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  return serializedRule(saved);
}

type PublicListInput = {
  category?: DocumentCategory;
  search?: string;
  year?: number;
  tag?: string;
  page: number;
  limit: number;
};

async function loadPublicDocumentList(input: PublicListInput) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const where: Prisma.DocumentWhereInput = {
    visibility: "PUBLIC",
    status: "ACTIVE",
    versions: { some: { isCurrent: true } },
    ...(input.category ? { category: input.category } : {}),
    ...(input.tag ? { tags: { has: input.tag.toLowerCase() } } : {}),
    ...(input.year
      ? {
          documentDate: {
            gte: new Date(`${input.year}-01-01T00:00:00.000Z`),
            lt: new Date(`${input.year + 1}-01-01T00:00:00.000Z`),
          },
        }
      : {}),
    ...(input.search
      ? {
          OR: [
            { title: { contains: input.search, mode: "insensitive" } },
            { documentNumber: { contains: input.search, mode: "insensitive" } },
            { description: { contains: input.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.document.findMany({
      where,
      include: {
        versions: {
          where: { isCurrent: true },
          include: versionInclude,
        },
      },
      orderBy: [{ documentDate: "desc" }, { issuedAt: "desc" }],
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
    prisma.document.count({ where }),
  ]);

  return { rows, total };
}

export async function readPublicDocuments(query: DocumentPublicListQuery) {
  const result = await loadPublicDocumentList({
    category: query.category,
    search: query.search,
    year: query.year,
    tag: query.tag,
    page: query.page,
    limit: query.limit,
  });

  return {
    data: result.rows.flatMap((document) => {
      const current = document.versions[0];
      return current ? [toPublicDocumentList(document, current)] : [];
    }),
    meta: paginationMeta(query.page, query.limit, result.total),
  };
}

export async function getPublicDocuments(
  queryInput: unknown,
  ip: string | null,
) {
  const parsed = documentPublicListQuerySchema.safeParse(queryInput);

  if (!parsed.success) {
    throw new ApiError(422, "VALIDATION_ERROR", "Data yang dikirim tidak valid.");
  }

  await enforcePublicRateLimit("read", ip, 240, 60);
  return readPublicDocuments(parsed.data);
}

async function loadPublicDocumentDetail(id: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  return prisma.document.findFirst({
    where: {
      id,
      visibility: "PUBLIC",
      status: "ACTIVE",
      versions: { some: { isCurrent: true } },
    },
    include: {
      versions: {
        where: { isCurrent: true },
        include: versionInclude,
      },
    },
  });
}

const DOCUMENT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readPublicDocument(id: string) {
  if (!DOCUMENT_ID_PATTERN.test(id)) {
    return null;
  }

  const document = await loadPublicDocumentDetail(id);
  const current = document?.versions[0];

  if (!document || !current) {
    return null;
  }

  return toPublicDocumentDetail(document, current);
}

export async function getPublicDocument(id: string, ip: string | null) {
  await enforcePublicRateLimit("read", ip, 240, 60);

  const document = await readPublicDocument(id);

  if (!document) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  return document;
}

async function loadPublicDocumentForDownload(id: string) {
  return prisma.document.findFirst({
    where: {
      id,
      visibility: "PUBLIC",
      status: "ACTIVE",
      versions: { some: { isCurrent: true } },
    },
    include: {
      versions: {
        where: { isCurrent: true },
        include: versionInclude,
      },
    },
  });
}

function startOfWibDay(): Date {
  return new Date(`${todayWibDate()}T00:00:00+07:00`);
}

async function recordPublicDownloadAudit(documentId: string): Promise<void> {
  const existing = await prisma.auditLog.findFirst({
    where: {
      action: "DOCUMENT_PUBLIC_DOWNLOADED",
      entityType: "document",
      entityId: documentId,
      createdAt: { gte: startOfWibDay() },
    },
    select: { id: true },
  });

  if (existing) return;

  await recordAuditBestEffort({
    actor: "SYSTEM",
    action: "DOCUMENT_PUBLIC_DOWNLOADED",
    module: "documents",
    entityType: "document",
    entityId: documentId,
    description: "Unduhan dokumen publik (agregat harian)",
    metadata: { day: todayWibDate() },
  });
}

export async function getPublicDocumentDownload(
  id: string,
  ip: string | null,
) {
  await enforcePublicRateLimit("download", ip, 60, 60);

  const document = await loadPublicDocumentForDownload(id);
  const current = document?.versions[0];

  if (!document || !current) {
    throw new ApiError(404, "DOC_NOT_FOUND", "Dokumen tidak ditemukan.");
  }

  await recordPublicDownloadAudit(id);

  return {
    url: current.driveUrl,
    filename: documentFilename(document.title, current.mimeType),
  };
}

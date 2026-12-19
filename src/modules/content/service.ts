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
import {
  assertImageMagicBytes,
  contentStorageKey,
  deletePublicImage,
  uploadPublicImage,
} from "@/lib/cloudinary";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit, recordAuditBestEffort } from "@/modules/audit-log/service";
import {
  MAX_CONTENT_MEDIA,
  MAX_CONTENT_MEDIA_SIZE_BYTES,
  slugifyContentTitle,
  type ContentArchiveInput,
  type ContentCancelScheduleInput,
  type ContentCategoryCreateInput,
  type ContentCategoryListQuery,
  type ContentCategoryUpdateInput,
  type ContentCreateInput,
  type ContentListQuery,
  type ContentMediaFormInput,
  type ContentMediaMimeType,
  type ContentMediaUpdateInput,
  type ContentPublicQuery,
  type ContentPublishInput,
  type ContentRestoreInput,
  type ContentScheduleInput,
  type ContentTagCreateInput,
  type ContentTagListQuery,
  type ContentType,
  type ContentUpdateInput,
} from "./schemas";
import {
  coverMedia,
  parseContentSnapshot,
  toContentCategory,
  toContentDetail,
  toContentMedia,
  toContentRevisionDetail,
  toContentRevisionSummary,
  toContentSnapshot,
  toContentSummary,
  toContentTag,
  toPublicContentDetail,
  toPublicContentItem,
  type ContentLike,
  type ContentRevisionLike,
} from "./serializers";

const PUBLIC_CACHE_TAG = "content";
const READ_LIMIT = 240;
const MUTATION_LIMIT = 60;
const PREVIEW_LIMIT = 60;
const PUBLIC_READ_LIMIT = 120;
const UPLOAD_LIMIT = 20;
const COVER_MIN_RATIO = 1.76;
const COVER_MAX_RATIO = 1.7956;
const SCHEDULE_MIN_LEAD_MS = 5 * 60 * 1000;
const PUBLISH_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;
const MEDIA_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const userSelect = {
  select: { id: true, fullName: true },
} as const;

const categoryRefSelect = {
  select: {
    id: true,
    name: true,
    slug: true,
    isActive: true,
    sortOrder: true,
  },
} as const;

const tagRefSelect = {
  select: { id: true, name: true, slug: true },
} as const;

const eventRefSelect = {
  select: {
    id: true,
    title: true,
    status: true,
    firstScheduleDate: true,
  },
} as const;

const mediaSelect = {
  select: {
    id: true,
    contentId: true,
    isCover: true,
    storageKey: true,
    publicId: true,
    url: true,
    altText: true,
    caption: true,
    mimeType: true,
    sizeBytes: true,
    width: true,
    height: true,
    aspectRatio: true,
    sortOrder: true,
    consentConfirmed: true,
    deletedAt: true,
    createdAt: true,
  },
} as const;

const contentDetailInclude = {
  category: categoryRefSelect,
  event: eventRefSelect,
  tagAssignments: { include: { tag: tagRefSelect } },
  media: {
    where: { deletedAt: null },
    orderBy: { sortOrder: "asc" as const },
    ...mediaSelect,
  },
  createdByUser: userSelect,
  updatedByUser: userSelect,
  publishedByUser: userSelect,
  revisions: {
    orderBy: { revisionNumber: "desc" as const },
    take: 1,
    select: { revisionNumber: true },
  },
} satisfies Prisma.ContentInclude;

const contentListInclude = {
  category: categoryRefSelect,
  tagAssignments: { include: { tag: tagRefSelect } },
  media: {
    where: { deletedAt: null },
    orderBy: { sortOrder: "asc" as const },
    ...mediaSelect,
  },
} satisfies Prisma.ContentInclude;

const revisionInclude = {
  changedByUser: userSelect,
} satisfies Prisma.ContentRevisionInclude;

type ContentRow = Prisma.ContentGetPayload<{ include: typeof contentDetailInclude }>;
type ContentListRow = Prisma.ContentGetPayload<{
  include: typeof contentListInclude;
}>;
type DbClient = Prisma.TransactionClient | typeof prisma;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function hasPermission(actor: AuthSession, permission: string): boolean {
  return actor.user.permissions.includes(permission);
}

function invalidateContentCache(slug?: string, type?: ContentType): void {
  const tags = [PUBLIC_CACHE_TAG];

  if (slug) tags.push(`content:${slug}`);
  if (type) tags.push(`content:list:${type}`);

  for (const tag of tags) {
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
  const key = `content:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan konten. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `content:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, PUBLIC_READ_LIMIT);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan konten. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function assertStaleData(expectedUpdatedAt: string, actual: Date): void {
  if (
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000
  ) {
    throw new ApiError(
      409,
      "CNT_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

function assertArchiveReason(reason: string): string {
  const value = reason.trim();

  if (value.length < 10 || value.length > 300) {
    throw new ApiError(
      422,
      "CNT_ARCHIVE_REASON_REQUIRED",
      "Alasan arsip wajib diisi (10–300 karakter).",
    );
  }

  return value;
}

function assertBody(body: string): void {
  if (body.trim().length < 50) {
    throw new ApiError(
      422,
      "CNT_BODY_REQUIRED",
      "Isi konten wajib diisi sebelum terbit.",
    );
  }
}

function assertUniqueTagIds(tagIds: string[]): string[] {
  const unique = [...new Set(tagIds)];

  if (unique.length > 10) {
    throw new ApiError(422, "CNT_TAG_LIMIT", "Maksimal 10 tag.");
  }

  return unique;
}

async function assertTagsExist(tagIds: string[] | undefined): Promise<void> {
  if (!tagIds || tagIds.length === 0) return;

  const count = await prisma.contentTag.count({
    where: { id: { in: tagIds } },
  });

  if (count !== tagIds.length) {
    throw new ApiError(422, "VALIDATION_ERROR", "Tag tidak valid.");
  }
}

async function assertCategoryActive(categoryId: string): Promise<void> {
  const category = await prisma.contentCategory.findUnique({
    where: { id: categoryId },
    select: { id: true, isActive: true },
  });

  if (!category) {
    throw new ApiError(
      404,
      "CNT_CATEGORY_NOT_FOUND",
      "Kategori konten tidak ditemukan.",
    );
  }

  if (!category.isActive) {
    throw new ApiError(
      422,
      "CNT_CATEGORY_INACTIVE",
      "Kategori tidak aktif.",
    );
  }
}

async function assertEventAvailable(eventId: string | null | undefined): Promise<void> {
  if (!eventId) return;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true },
  });

  if (!event) {
    throw new ApiError(422, "VALIDATION_ERROR", "Event tidak valid.");
  }

  if (event.status === "CANCELLED") {
    throw new ApiError(422, "CNT_EVENT_CANCELLED", "Event sudah dibatalkan.");
  }
}

function resolveSlug(title: string, slug?: string): string {
  const value = slug ?? slugifyContentTitle(title);

  if (value.length < 3) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Slug tidak valid atau sudah dipakai.",
    );
  }

  return value;
}

async function assertSlugAvailable(slug: string, excludeId?: string): Promise<void> {
  const owner = await prisma.content.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (owner && owner.id !== excludeId) {
    throw new ApiError(
      409,
      "CNT_SLUG_DUPLICATE",
      "Slug sudah dipakai konten lain.",
    );
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function loadContentDetail(
  db: DbClient,
  id: string,
): Promise<ContentRow | null> {
  return db.content.findUnique({ where: { id }, include: contentDetailInclude });
}

async function findContentOrThrow(id: string): Promise<ContentRow> {
  const content = await loadContentDetail(prisma, id);

  if (!content) {
    throw new ApiError(404, "CNT_NOT_FOUND", "Konten tidak ditemukan.");
  }

  return content;
}

async function nextRevisionNumber(
  tx: Prisma.TransactionClient,
  contentId: string,
): Promise<number> {
  const aggregate = await tx.contentRevision.aggregate({
    where: { contentId },
    _max: { revisionNumber: true },
  });

  return (aggregate._max.revisionNumber ?? 0) + 1;
}

async function writeRevision(
  tx: Prisma.TransactionClient,
  content: ContentRow,
  action:
    | "CREATED"
    | "UPDATED"
    | "PUBLISHED"
    | "SCHEDULED"
    | "SCHEDULE_CANCELLED"
    | "ARCHIVED"
    | "RESTORED"
    | "SEO_UPDATED",
  actorId: string,
): Promise<number> {
  const revisionNumber = await nextRevisionNumber(tx, content.id);

  await tx.contentRevision.create({
    data: {
      contentId: content.id,
      revisionNumber,
      action,
      snapshot: toContentSnapshot(content as ContentLike),
      changedBy: actorId,
    },
  });

  content.revisions = [{ revisionNumber }];

  return revisionNumber;
}

async function detailAfterMutation(id: string) {
  return toContentDetail((await findContentOrThrow(id)) as ContentLike);
}

function hasNewsCover(content: ContentRow): boolean {
  return coverMedia(content as ContentLike) !== null;
}

function assertPublishReady(content: ContentRow): void {
  assertBody(content.body);

  if (!content.category.isActive) {
    throw new ApiError(
      422,
      "CNT_CATEGORY_INACTIVE",
      "Kategori tidak aktif.",
    );
  }

  if (content.type === "NEWS" && !hasNewsCover(content)) {
    throw new ApiError(
      422,
      "CNT_COVER_REQUIRED",
      "Berita wajib memiliki gambar cover.",
    );
  }
}

function assertOgImageAspect(content: ContentRow, url: string): void {
  const media = content.media.find((item) => item.url === url);

  if (
    !media ||
    Number(media.aspectRatio) < COVER_MIN_RATIO ||
    Number(media.aspectRatio) > COVER_MAX_RATIO
  ) {
    throw new ApiError(
      422,
      "CNT_OG_IMAGE_ASPECT",
      "Gambar Open Graph harus 16:9.",
    );
  }
}

export async function listContent(actor: AuthSession, query: ContentListQuery) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const where: Prisma.ContentWhereInput = {
    ...(query.type ? { type: query.type } : {}),
    ...(query.status ? { status: { in: query.status } } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.eventId ? { eventId: query.eventId } : {}),
    ...(query.isFeatured === undefined ? {} : { isFeatured: query.isFeatured }),
    ...(query.tagId
      ? { tagAssignments: { some: { tagId: query.tagId } } }
      : {}),
    ...(query.search
      ? {
          OR: [
            {
              title: {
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
    ...(query.dateFrom || query.dateTo
      ? {
          createdAt: {
            ...(query.dateFrom
              ? { gte: new Date(`${query.dateFrom}T00:00:00+07:00`) }
              : {}),
            ...(query.dateTo
              ? { lte: new Date(`${query.dateTo}T23:59:59.999+07:00`) }
              : {}),
          },
        }
      : {}),
  };
  const orderBy: Prisma.ContentOrderByWithRelationInput =
    query.sort === "title"
      ? { title: query.order }
      : query.sort === "publishedAt"
        ? { publishedAt: query.order }
        : { updatedAt: query.order };
  const pagination = getPagination(query);

  const [rows, total] = await prisma.$transaction([
    prisma.content.findMany({
      where,
      include: contentListInclude,
      orderBy,
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.content.count({ where }),
  ]);

  return {
    data: rows.map((row) => toContentSummary(row as ContentListRow as ContentLike)),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getContent(actor: AuthSession, id: string) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  return detailAfterMutation(id);
}

export async function previewContent(actor: AuthSession, id: string) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "preview", PREVIEW_LIMIT, 60);

  const content = await findContentOrThrow(id);
  const detail = toContentDetail(content as ContentLike);

  return { html: detail.html, renderedAt: new Date().toISOString() };
}

export async function createContent(
  actor: AuthSession,
  input: ContentCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.create");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const tagIds = assertUniqueTagIds(input.tagIds ?? []);

  await Promise.all([
    assertCategoryActive(input.categoryId),
    assertEventAvailable(input.eventId),
    assertTagsExist(tagIds),
  ]);

  const slug = resolveSlug(input.title, input.slug);
  await assertSlugAvailable(slug);

  let created: ContentRow;

  try {
    created = await prisma.$transaction(
      async (tx) => {
        const content = await tx.content.create({
          data: {
            type: input.type,
            categoryId: input.categoryId,
            title: input.title,
            slug,
            excerpt: input.excerpt ?? null,
            body: input.body,
            eventId: input.eventId ?? null,
            isFeatured: input.isFeatured,
            createdBy: actor.user.id,
            updatedBy: actor.user.id,
          },
        });

        if (tagIds.length > 0) {
          await tx.contentTagAssignment.createMany({
            data: tagIds.map((tagId) => ({
              contentId: content.id,
              tagId,
            })),
          });
        }

        const detail = await loadContentDetail(tx, content.id);

        if (!detail) {
          throw new Error("Konten gagal dimuat setelah dibuat.");
        }

        await writeRevision(tx, detail, "CREATED", actor.user.id);
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_CREATED",
            module: "content",
            entityType: "content",
            entityId: content.id,
            description: "Membuat konten",
            metadata: { type: content.type, slug: content.slug },
          },
          tx,
        );

        return detail;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "CNT_SLUG_DUPLICATE",
        "Slug sudah dipakai konten lain.",
      );
    }

    throw error;
  }

  invalidateContentCache(created.slug, created.type);
  return toContentDetail(created as ContentLike);
}

export async function updateContent(
  actor: AuthSession,
  id: string,
  input: ContentUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (
    existing.status === "PUBLISHED" &&
    !hasPermission(actor, "content.publish")
  ) {
    throw new ApiError(
      403,
      "CNT_PUBLISH_PERMISSION_REQUIRED",
      "Mengubah konten terbit memerlukan izin publikasi.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.metaTitle && input.metaTitle.length > 60) {
    throw new ApiError(
      422,
      "CNT_META_TITLE_TOO_LONG",
      "Meta title maksimal 60 karakter.",
    );
  }

  if (input.metaDescription && input.metaDescription.length > 160) {
    throw new ApiError(
      422,
      "CNT_META_DESCRIPTION_TOO_LONG",
      "Meta description maksimal 160 karakter.",
    );
  }

  if (input.ogImageUrl) {
    assertOgImageAspect(existing, input.ogImageUrl);
  }

  if (input.slug !== undefined && input.slug !== existing.slug) {
    if (existing.status === "PUBLISHED") {
      throw new ApiError(
        422,
        "CNT_SLUG_IMMUTABLE",
        "Slug tidak dapat diubah setelah konten terbit.",
      );
    }

    await assertSlugAvailable(input.slug, id);
  }

  if (input.categoryId !== undefined) {
    await assertCategoryActive(input.categoryId);
  }

  if (input.eventId !== undefined) {
    await assertEventAvailable(input.eventId);
  }

  const tagIds =
    input.tagIds !== undefined ? assertUniqueTagIds(input.tagIds) : undefined;

  if (tagIds) {
    await assertTagsExist(tagIds);
  }

  const seoFields = [
    "metaTitle",
    "metaDescription",
    "ogTitle",
    "ogDescription",
    "ogImageUrl",
  ] as const;
  const changedFields = Object.keys(input).filter(
    (field) => field !== "expectedUpdatedAt",
  );
  const onlySeo =
    changedFields.length > 0 &&
    changedFields.every((field) =>
      (seoFields as readonly string[]).includes(field),
    );
  const seoChanged = changedFields.some((field) =>
    (seoFields as readonly string[]).includes(field),
  );

  const data: Prisma.ContentUncheckedUpdateManyInput = {
    updatedBy: actor.user.id,
    updatedAt: new Date(),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.categoryId !== undefined
      ? { categoryId: input.categoryId }
      : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.slug !== undefined ? { slug: input.slug } : {}),
    ...(input.excerpt !== undefined ? { excerpt: input.excerpt } : {}),
    ...(input.body !== undefined ? { body: input.body } : {}),
    ...(input.eventId !== undefined ? { eventId: input.eventId } : {}),
    ...(input.isFeatured !== undefined
      ? { isFeatured: input.isFeatured }
      : {}),
    ...(input.metaTitle !== undefined ? { metaTitle: input.metaTitle } : {}),
    ...(input.metaDescription !== undefined
      ? { metaDescription: input.metaDescription }
      : {}),
    ...(input.ogTitle !== undefined ? { ogTitle: input.ogTitle } : {}),
    ...(input.ogDescription !== undefined
      ? { ogDescription: input.ogDescription }
      : {}),
    ...(input.ogImageUrl !== undefined ? { ogImageUrl: input.ogImageUrl } : {}),
  };

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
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
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      if (tagIds) {
        await tx.contentTagAssignment.deleteMany({ where: { contentId: id } });

        if (tagIds.length > 0) {
          await tx.contentTagAssignment.createMany({
            data: tagIds.map((tagId) => ({ contentId: id, tagId })),
          });
        }
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah diubah.");
      }

      if (content.status === "PUBLISHED") {
        assertPublishReady(content);
      }

      await writeRevision(
        tx,
        content,
        onlySeo ? "SEO_UPDATED" : "UPDATED",
        actor.user.id,
      );
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_UPDATED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Mengubah konten",
          metadata: { fields: changedFields },
        },
        tx,
      );
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_REVISION_CREATED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Membuat revisi konten",
          metadata: { action: onlySeo ? "SEO_UPDATED" : "UPDATED" },
        },
        tx,
      );

      if (seoChanged) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_SEO_UPDATED",
            module: "content",
            entityType: "content",
            entityId: id,
            description: "Memperbarui metadata SEO konten",
          },
          tx,
        );
      }

      if (
        input.eventId !== undefined &&
        input.eventId !== existing.eventId
      ) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_EVENT_LINKED",
            module: "content",
            entityType: "content",
            entityId: id,
            description: "Menautkan konten ke event",
            metadata: { eventId: input.eventId },
          },
          tx,
        );
      }

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (existing.status === "PUBLISHED" || updated.status === "PUBLISHED") {
    invalidateContentCache(existing.slug, existing.type);
    if (updated.slug !== existing.slug) {
      invalidateContentCache(updated.slug, updated.type);
    }
  }

  return toContentDetail(updated as ContentLike);
}

export async function publishContent(
  actor: AuthSession,
  id: string,
  input: ContentPublishInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (existing.status === "PUBLISHED") {
    return toContentDetail(existing as ContentLike);
  }

  if (existing.status !== "DRAFT" && existing.status !== "SCHEDULED") {
    throw new ApiError(
      409,
      "CNT_INVALID_TRANSITION",
      "Perubahan status tidak diizinkan.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);
  assertPublishReady(existing);

  const now = new Date();
  const publishedAt = input.publishedAt ? new Date(input.publishedAt) : now;

  if (
    publishedAt.getTime() > now.getTime() + 1_000 ||
    publishedAt.getTime() < now.getTime() - PUBLISH_BACKDATE_MS
  ) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Waktu terbit harus sekarang atau maksimal 30 hari ke belakang.",
    );
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { in: ["DRAFT", "SCHEDULED"] },
        },
        data: {
          status: "PUBLISHED",
          publishedAt,
          scheduledAt: null,
          publishedBy: actor.user.id,
          updatedBy: actor.user.id,
          updatedAt: now,
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah diterbitkan.");
      }

      await writeRevision(tx, content, "PUBLISHED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_PUBLISHED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Menerbitkan konten",
          metadata: { publishedAt: publishedAt.toISOString() },
        },
        tx,
      );

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateContentCache(updated.slug, updated.type);
  return toContentDetail(updated as ContentLike);
}

export async function scheduleContent(
  actor: AuthSession,
  id: string,
  input: ContentScheduleInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (existing.status !== "DRAFT" && existing.status !== "SCHEDULED") {
    throw new ApiError(
      409,
      "CNT_INVALID_TRANSITION",
      "Perubahan status tidak diizinkan.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);
  assertPublishReady(existing);

  const scheduledAt = new Date(input.scheduledAt);

  if (
    Number.isNaN(scheduledAt.getTime()) ||
    scheduledAt.getTime() < Date.now() + SCHEDULE_MIN_LEAD_MS
  ) {
    throw new ApiError(
      422,
      "CNT_SCHEDULE_TOO_SOON",
      "Jadwal terbit minimal 5 menit dari sekarang.",
    );
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { in: ["DRAFT", "SCHEDULED"] },
        },
        data: {
          status: "SCHEDULED",
          scheduledAt,
          publishedAt: null,
          publishedBy: actor.user.id,
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah dijadwalkan.");
      }

      await writeRevision(tx, content, "SCHEDULED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_SCHEDULED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Menjadwalkan penerbitan konten",
          metadata: { scheduledAt: scheduledAt.toISOString() },
        },
        tx,
      );

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  return toContentDetail(updated as ContentLike);
}

export async function cancelContentSchedule(
  actor: AuthSession,
  id: string,
  input: ContentCancelScheduleInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.publish");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (existing.status !== "SCHEDULED") {
    throw new ApiError(
      409,
      "CNT_INVALID_TRANSITION",
      "Perubahan status tidak diizinkan.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: "SCHEDULED",
        },
        data: {
          status: "DRAFT",
          scheduledAt: null,
          publishedBy: null,
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah jadwal dibatalkan.");
      }

      await writeRevision(tx, content, "SCHEDULE_CANCELLED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_SCHEDULE_CANCELLED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Membatalkan jadwal penerbitan konten",
        },
        tx,
      );

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  return toContentDetail(updated as ContentLike);
}

export async function archiveContent(
  actor: AuthSession,
  id: string,
  input: ContentArchiveInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.archive");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);
  const reason = assertArchiveReason(input.reason);
  const now = new Date();

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { not: "ARCHIVED" },
        },
        data: {
          status: "ARCHIVED",
          archivedAt: now,
          archiveReason: reason,
          scheduledAt: null,
          isFeatured: false,
          updatedBy: actor.user.id,
          updatedAt: now,
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah diarsipkan.");
      }

      await writeRevision(tx, content, "ARCHIVED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_ARCHIVED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Mengarsipkan konten",
          metadata: { reason, previousStatus: existing.status },
        },
        tx,
      );

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateContentCache(updated.slug, updated.type);
  return toContentDetail(updated as ContentLike);
}

export async function listContentRevisions(
  actor: AuthSession,
  id: string,
  query: { page: number; limit: number },
) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const content = await prisma.content.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!content) {
    throw new ApiError(404, "CNT_NOT_FOUND", "Konten tidak ditemukan.");
  }

  const pagination = getPagination(query);
  const where = { contentId: id };
  const [rows, total] = await prisma.$transaction([
    prisma.contentRevision.findMany({
      where,
      include: revisionInclude,
      orderBy: { revisionNumber: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.contentRevision.count({ where }),
  ]);

  return {
    data: rows.map((row) =>
      toContentRevisionSummary(row as ContentRevisionLike),
    ),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getContentRevision(
  actor: AuthSession,
  id: string,
  revisionId: string,
) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const revision = await prisma.contentRevision.findFirst({
    where: { id: revisionId, contentId: id },
    include: revisionInclude,
  });

  if (!revision) {
    throw new ApiError(
      404,
      "CNT_REVISION_NOT_FOUND",
      "Revisi konten tidak ditemukan.",
    );
  }

  return toContentRevisionDetail(revision as ContentRevisionLike);
}

export async function restoreContentRevision(
  actor: AuthSession,
  id: string,
  revisionId: string,
  input: ContentRestoreInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.archive");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findContentOrThrow(id);

  if (existing.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (
    existing.status === "PUBLISHED" &&
    !hasPermission(actor, "content.publish")
  ) {
    throw new ApiError(
      403,
      "CNT_PUBLISH_PERMISSION_REQUIRED",
      "Memulihkan revisi konten terbit memerlukan izin publikasi.",
    );
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const revision = await prisma.contentRevision.findFirst({
    where: { id: revisionId, contentId: id },
  });

  if (!revision) {
    throw new ApiError(
      404,
      "CNT_REVISION_NOT_FOUND",
      "Revisi konten tidak ditemukan.",
    );
  }

  const snapshot = parseContentSnapshot(revision.snapshot);
  await Promise.all([
    assertCategoryActive(snapshot.categoryId),
    assertEventAvailable(snapshot.eventId),
    assertTagsExist(snapshot.tagIds),
  ]);

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.content.updateMany({
        where: {
          id,
          updatedAt: existing.updatedAt,
          status: { not: "ARCHIVED" },
        },
        data: {
          type: snapshot.type,
          categoryId: snapshot.categoryId,
          title: snapshot.title,
          excerpt: snapshot.excerpt,
          body: snapshot.body,
          eventId: snapshot.eventId,
          isFeatured: snapshot.isFeatured,
          metaTitle: snapshot.metaTitle,
          metaDescription: snapshot.metaDescription,
          ogTitle: snapshot.ogTitle,
          ogDescription: snapshot.ogDescription,
          ogImageUrl: snapshot.ogImageUrl,
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "CNT_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      await tx.contentTagAssignment.deleteMany({ where: { contentId: id } });

      if (snapshot.tagIds.length > 0) {
        await tx.contentTagAssignment.createMany({
          data: snapshot.tagIds.map((tagId) => ({ contentId: id, tagId })),
        });
      }

      const now = new Date();
      await tx.contentMedia.updateMany({
        where: { contentId: id, deletedAt: null },
        data: { isCover: false, deletedAt: now },
      });

      if (snapshot.mediaIds.length > 0) {
        await tx.contentMedia.updateMany({
          where: { contentId: id, id: { in: snapshot.mediaIds } },
          data: { deletedAt: null, isCover: false },
        });

        for (const [index, mediaId] of snapshot.mediaIds.entries()) {
          await tx.contentMedia.updateMany({
            where: { contentId: id, id: mediaId },
            data: { sortOrder: index },
          });
        }
      }

      if (snapshot.coverMediaId) {
        await tx.contentMedia.updateMany({
          where: { contentId: id, id: snapshot.coverMediaId, deletedAt: null },
          data: { isCover: true },
        });
      }

      const content = await loadContentDetail(tx, id);

      if (!content) {
        throw new Error("Konten gagal dimuat setelah revisi dipulihkan.");
      }

      if (content.status === "PUBLISHED") {
        assertPublishReady(content);
      }

      await writeRevision(tx, content, "RESTORED", actor.user.id);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_REVISION_RESTORED",
          module: "content",
          entityType: "content",
          entityId: id,
          description: "Memulihkan revisi konten",
          metadata: {
            revisionId,
            revisionNumber: revision.revisionNumber,
          },
        },
        tx,
      );

      return content;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateContentCache(updated.slug, updated.type);
  return toContentDetail(updated as ContentLike);
}

export async function listContentCategories(
  actor: AuthSession,
  query: ContentCategoryListQuery,
) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const where: Prisma.ContentCategoryWhereInput = {
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { slug: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const pagination = getPagination(query);
  const [rows, total] = await prisma.$transaction([
    prisma.contentCategory.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.contentCategory.count({ where }),
  ]);

  const data = await Promise.all(
    rows.map(async (category) => {
      const [contentCount, publishedCount] = await Promise.all([
        prisma.content.count({ where: { categoryId: category.id } }),
        prisma.content.count({
          where: { categoryId: category.id, status: "PUBLISHED" },
        }),
      ]);

      return toContentCategory(category, { contentCount, publishedCount });
    }),
  );

  return {
    data,
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

async function assertCategoryUnique(
  input: { name?: string; slug?: string; isActive?: boolean },
  excludeId?: string,
): Promise<void> {
  if (input.slug !== undefined) {
    const owner = await prisma.contentCategory.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });

    if (owner && owner.id !== excludeId) {
      throw new ApiError(
        409,
        "CNT_SLUG_DUPLICATE",
        "Slug kategori sudah dipakai.",
      );
    }
  }

  if (input.name !== undefined && input.isActive !== false) {
    const owner = await prisma.contentCategory.findFirst({
      where: {
        name: { equals: input.name, mode: "insensitive" },
        isActive: true,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (owner) {
      throw new ApiError(409, "CNT_SLUG_DUPLICATE", "Nama kategori sudah dipakai.");
    }
  }
}

async function categoryWithCounts(id: string) {
  const category = await prisma.contentCategory.findUnique({ where: { id } });

  if (!category) {
    throw new ApiError(
      404,
      "CNT_CATEGORY_NOT_FOUND",
      "Kategori konten tidak ditemukan.",
    );
  }

  const [contentCount, publishedCount] = await Promise.all([
    prisma.content.count({ where: { categoryId: id } }),
    prisma.content.count({
      where: { categoryId: id, status: "PUBLISHED" },
    }),
  ]);

  return toContentCategory(category, { contentCount, publishedCount });
}

export async function createContentCategory(
  actor: AuthSession,
  input: ContentCategoryCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);
  await assertCategoryUnique(input);

  let categoryId: string;

  try {
    categoryId = await prisma.$transaction(
      async (tx) => {
        const category = await tx.contentCategory.create({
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
            action: "CONTENT_CATEGORY_CREATED",
            module: "content",
            entityType: "content_category",
            entityId: category.id,
            description: "Membuat kategori konten",
            metadata: { slug: category.slug },
          },
          tx,
        );

        return category.id;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "CNT_SLUG_DUPLICATE",
        "Slug atau nama kategori sudah dipakai.",
      );
    }

    throw error;
  }

  return categoryWithCounts(categoryId);
}

export async function updateContentCategory(
  actor: AuthSession,
  id: string,
  input: ContentCategoryUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await prisma.contentCategory.findUnique({ where: { id } });

  if (!existing) {
    throw new ApiError(
      404,
      "CNT_CATEGORY_NOT_FOUND",
      "Kategori konten tidak ditemukan.",
    );
  }

  await assertCategoryUnique(
    {
      name: input.name,
      slug: input.slug,
      isActive: input.isActive ?? existing.isActive,
    },
    id,
  );

  if (input.isActive === false) {
    const used = await prisma.content.count({
      where: {
        categoryId: id,
        status: { in: ["DRAFT", "SCHEDULED"] },
      },
    });

    if (used > 0) {
      throw new ApiError(
        409,
        "CNT_CATEGORY_IN_USE",
        "Kategori masih dipakai konten.",
      );
    }
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.contentCategory.update({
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
            ...(input.isActive !== undefined
              ? { isActive: input.isActive }
              : {}),
            updatedBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_CATEGORY_UPDATED",
            module: "content",
            entityType: "content_category",
            entityId: id,
            description: "Mengubah kategori konten",
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "CNT_SLUG_DUPLICATE",
        "Slug atau nama kategori sudah dipakai.",
      );
    }

    throw error;
  }

  invalidateContentCache();
  return categoryWithCounts(id);
}

export async function listContentTags(
  actor: AuthSession,
  query: ContentTagListQuery,
) {
  requirePermission(actor, "content.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const where: Prisma.ContentTagWhereInput = query.search
    ? {
        OR: [
          { name: { contains: query.search, mode: "insensitive" } },
          { slug: { contains: query.search, mode: "insensitive" } },
        ],
      }
    : {};
  const pagination = getPagination(query);
  const [rows, total] = await prisma.$transaction([
    prisma.contentTag.findMany({
      where,
      include: { _count: { select: { assignments: true } } },
      orderBy: { name: "asc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.contentTag.count({ where }),
  ]);

  return {
    data: rows.map((row) =>
      toContentTag(row, row._count.assignments),
    ),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createContentTag(
  actor: AuthSession,
  input: ContentTagCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const [slugOwner, nameOwner] = await Promise.all([
    prisma.contentTag.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    }),
    prisma.contentTag.findFirst({
      where: { name: { equals: input.name, mode: "insensitive" } },
      select: { id: true },
    }),
  ]);

  if (slugOwner || nameOwner) {
    throw new ApiError(409, "CNT_SLUG_DUPLICATE", "Tag sudah dipakai.");
  }

  try {
    const tag = await prisma.$transaction(
      async (tx) => {
        const created = await tx.contentTag.create({
          data: { name: input.name, slug: input.slug },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_TAG_CREATED",
            module: "content",
            entityType: "content_tag",
            entityId: created.id,
            description: "Membuat tag konten",
            metadata: { slug: created.slug },
          },
          tx,
        );

        return created;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    return toContentTag(tag, 0);
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(409, "CNT_SLUG_DUPLICATE", "Tag sudah dipakai.");
    }

    throw error;
  }
}

export async function uploadContentMedia(
  actor: AuthSession,
  contentId: string,
  file: File,
  input: ContentMediaFormInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.create");
  await enforceActorRateLimit(actor, "media-upload", UPLOAD_LIMIT, 3_600);

  const content = await findContentOrThrow(contentId);

  if (content.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  if (content.media.length >= MAX_CONTENT_MEDIA) {
    throw new ApiError(
      422,
      "CNT_MEDIA_LIMIT",
      "Maksimal 10 media per konten.",
    );
  }

  if (file.size === 0) {
    throw new ApiError(422, "UPLOAD_EMPTY", "Berkas kosong.");
  }

  if (file.size > MAX_CONTENT_MEDIA_SIZE_BYTES) {
    throw new ApiError(
      422,
      "UPLOAD_TOO_LARGE",
      "Ukuran gambar maksimal 5 MB.",
    );
  }

  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    throw new ApiError(
      422,
      "CNT_MEDIA_TYPE_NOT_ALLOWED",
      "Tipe gambar tidak didukung.",
    );
  }

  if (input.containsChild && !input.consentConfirmed) {
    throw new ApiError(
      422,
      "CNT_CONSENT_REQUIRED",
      "Persetujuan foto anak wajib dicentang.",
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = assertImageMagicBytes(
    buffer,
    file.type,
  ) as ContentMediaMimeType;
  const uploaded = await uploadPublicImage(buffer);

  const aspectRatio = Number(
    (uploaded.width / uploaded.height).toFixed(4),
  );

  if (
    uploaded.width < 300 ||
    uploaded.width > 6_000 ||
    uploaded.height < 300 ||
    uploaded.height > 6_000
  ) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_DIMENSION_INVALID",
      "Dimensi gambar tidak valid.",
    );
  }

  if (
    input.isCover &&
    (aspectRatio < COVER_MIN_RATIO || aspectRatio > COVER_MAX_RATIO)
  ) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Gambar cover harus 16:9.",
    );
  }

  if (!input.isCover && (aspectRatio < 0.75 || aspectRatio > 3)) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Rasio gambar tidak valid.",
    );
  }

  try {
    const media = await prisma.$transaction(
      async (tx) => {
        if (input.isCover) {
          await tx.contentMedia.updateMany({
            where: { contentId, isCover: true, deletedAt: null },
            data: { isCover: false },
          });
        }

        const created = await tx.contentMedia.create({
          data: {
            contentId,
            isCover: input.isCover,
            storageKey: contentStorageKey(uploaded.publicId, mimeType),
            publicId: uploaded.publicId,
            url: uploaded.secureUrl,
            altText: input.altText,
            caption: input.caption ?? null,
            mimeType,
            sizeBytes: uploaded.bytes,
            width: uploaded.width,
            height: uploaded.height,
            aspectRatio,
            sortOrder: input.sortOrder,
            consentConfirmed: input.consentConfirmed,
            createdBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "CONTENT_MEDIA_UPLOADED",
            module: "content",
            entityType: "content_media",
            entityId: created.id,
            description: "Mengunggah media konten",
            metadata: {
              contentId,
              width: uploaded.width,
              height: uploaded.height,
              isCover: input.isCover,
            },
          },
          tx,
        );

        if (input.isCover) {
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "CONTENT_COVER_CHANGED",
              module: "content",
              entityType: "content",
              entityId: contentId,
              description: "Mengubah gambar cover konten",
              metadata: { mediaId: created.id },
            },
            tx,
          );
        }

        return created;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    if (content.status === "PUBLISHED") {
      invalidateContentCache(content.slug, content.type);
    }

    return toContentMedia(media);
  } catch (error) {
    await deletePublicImage(uploaded.publicId);
    throw error;
  }
}

async function findMediaOrThrow(contentId: string, mediaId: string) {
  const media = await prisma.contentMedia.findFirst({
    where: { id: mediaId, contentId, deletedAt: null },
  });

  if (!media) {
    throw new ApiError(404, "CNT_NOT_FOUND", "Media tidak ditemukan.");
  }

  return media;
}

export async function updateContentMedia(
  actor: AuthSession,
  contentId: string,
  mediaId: string,
  input: ContentMediaUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const content = await findContentOrThrow(contentId);

  if (content.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  await findMediaOrThrow(contentId, mediaId);

  const media = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.contentMedia.update({
        where: { id: mediaId },
        data: {
          ...(input.altText !== undefined ? { altText: input.altText } : {}),
          ...(input.caption !== undefined ? { caption: input.caption } : {}),
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_UPDATED",
          module: "content",
          entityType: "content_media",
          entityId: mediaId,
          description: "Mengubah metadata media konten",
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );

      return updated;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (content.status === "PUBLISHED") {
    invalidateContentCache(content.slug, content.type);
  }

  return toContentMedia(media);
}

export async function deleteContentMedia(
  actor: AuthSession,
  contentId: string,
  mediaId: string,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const content = await findContentOrThrow(contentId);

  if (content.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  const media = await findMediaOrThrow(contentId, mediaId);
  const now = new Date();

  await prisma.$transaction(
    async (tx) => {
      await tx.contentMedia.update({
        where: { id: mediaId },
        data: { isCover: false, deletedAt: now },
      });

      if (media.isCover) {
        // Cover wajib 16:9; media non-16:9 dilewati karena belum ada crop otomatis.
        const next = await tx.contentMedia.findFirst({
          where: {
            contentId,
            id: { not: mediaId },
            deletedAt: null,
            aspectRatio: { gte: COVER_MIN_RATIO, lte: COVER_MAX_RATIO },
          },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });

        if (next) {
          await tx.contentMedia.update({
            where: { id: next.id },
            data: { isCover: true },
          });
        }
      }

      const remaining = await tx.contentMedia.findMany({
        where: { contentId, deletedAt: null },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, sortOrder: true },
      });

      for (const [index, item] of remaining.entries()) {
        if (item.sortOrder !== index) {
          await tx.contentMedia.update({
            where: { id: item.id },
            data: { sortOrder: index },
          });
        }
      }

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_MEDIA_DELETED",
          module: "content",
          entityType: "content_media",
          entityId: mediaId,
          description: "Menghapus media konten",
          metadata: { contentId, wasCover: media.isCover },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (content.status === "PUBLISHED") {
    invalidateContentCache(content.slug, content.type);
  }
}

export async function setContentCover(
  actor: AuthSession,
  contentId: string,
  mediaId: string,
  requestId?: string | null,
) {
  requirePermission(actor, "content.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const content = await findContentOrThrow(contentId);

  if (content.status === "ARCHIVED") {
    throw new ApiError(
      409,
      "CNT_ARCHIVED",
      "Konten sudah diarsipkan dan tidak dapat diubah.",
    );
  }

  const media = await findMediaOrThrow(contentId, mediaId);
  const ratio = Number(media.aspectRatio);

  if (ratio < COVER_MIN_RATIO || ratio > COVER_MAX_RATIO) {
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Gambar cover harus 16:9.",
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.contentMedia.updateMany({
        where: { contentId, isCover: true, deletedAt: null },
        data: { isCover: false },
      });
      await tx.contentMedia.update({
        where: { id: mediaId },
        data: { isCover: true },
      });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "CONTENT_COVER_CHANGED",
          module: "content",
          entityType: "content",
          entityId: contentId,
          description: "Mengubah gambar cover konten",
          metadata: { mediaId },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (content.status === "PUBLISHED") {
    invalidateContentCache(content.slug, content.type);
  }

  return toContentMedia({ ...media, isCover: true });
}

async function loadPublicContentPage(input: {
  type?: ContentType;
  category?: string;
  tag?: string;
  search?: string;
  featured?: boolean;
  page: number;
  limit: number;
}) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);
  cacheTag(`content:list:${input.type ?? "all"}`);

  const where: Prisma.ContentWhereInput = {
    status: "PUBLISHED",
    publishedAt: { lte: new Date() },
    type: input.type ?? { not: "PAGE" },
    category: {
      isActive: true,
      ...(input.category ? { slug: input.category } : {}),
    },
    ...(input.featured === undefined
      ? {}
      : { isFeatured: input.featured }),
    ...(input.tag
      ? { tagAssignments: { some: { tag: { slug: input.tag } } } }
      : {}),
    ...(input.search
      ? {
          OR: [
            {
              title: {
                contains: input.search,
                mode: "insensitive",
              },
            },
            {
              excerpt: {
                contains: input.search,
                mode: "insensitive",
              },
            },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: contentListInclude,
      orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
    prisma.content.count({ where }),
  ]);

  return {
    items: rows.map((row) =>
      toPublicContentItem(row as ContentListRow as ContentLike),
    ),
    total,
  };
}

export async function readPublicContentList(query: ContentPublicQuery) {
  const result = await loadPublicContentPage({
    type: query.type,
    category: query.category,
    tag: query.tag,
    search: query.search,
    featured: query.featured,
    page: query.page,
    limit: query.limit,
  });

  return {
    data: result.items,
    meta: paginationMeta(query.page, query.limit, result.total),
  };
}

export async function getPublicContentList(
  query: ContentPublicQuery,
  ip: string | null,
) {
  await enforcePublicRateLimit(ip);
  return readPublicContentList(query);
}

async function loadPublicContentBySlug(slug: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);
  cacheTag(`content:${slug}`);

  const content = await prisma.content.findUnique({
    where: { slug },
    include: contentDetailInclude,
  });

  if (!content) return { state: "missing" as const };
  if (content.status === "ARCHIVED") {
    return { state: "archived" as const };
  }

  if (
    content.status !== "PUBLISHED" ||
    !content.publishedAt ||
    content.publishedAt.getTime() > Date.now()
  ) {
    return { state: "missing" as const };
  }

  return {
    state: "ok" as const,
    detail: toPublicContentDetail(content as ContentLike),
  };
}

export async function readPublicContentBySlug(slug: string) {
  return loadPublicContentBySlug(slug);
}

export async function getPublicContentBySlug(
  slug: string,
  ip: string | null,
) {
  await enforcePublicRateLimit(ip);

  const result = await readPublicContentBySlug(slug);

  if (result.state === "missing") {
    throw new ApiError(404, "CNT_NOT_FOUND", "Konten tidak ditemukan.");
  }

  if (result.state === "archived") {
    throw new ApiError(410, "CNT_GONE", "Konten sudah tidak tersedia.");
  }

  return result.detail;
}

export async function listSitemapContent() {
  const rows = await prisma.content.findMany({
    where: {
      status: "PUBLISHED",
      publishedAt: { lte: new Date() },
      type: { in: ["NEWS", "DEVOTIONAL", "PAGE"] },
    },
    select: {
      slug: true,
      type: true,
      updatedAt: true,
      publishedAt: true,
    },
    orderBy: { publishedAt: "desc" },
  });

  return rows;
}

export async function publishScheduledContent(input?: {
  now?: Date;
  limit?: number;
}) {
  const now = input?.now ?? new Date();
  const limit = Math.min(Math.max(input?.limit ?? 100, 1), 100);
  const due = await prisma.content.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { lte: now },
    },
    select: { id: true, scheduledAt: true },
    orderBy: { scheduledAt: "asc" },
    take: limit,
  });

  const publishedIds: string[] = [];

  for (const item of due) {
    try {
      const published = await prisma.$transaction(
        async (tx) => {
          const current = await loadContentDetail(tx, item.id);

          if (
            !current ||
            current.status !== "SCHEDULED" ||
            !current.scheduledAt ||
            current.scheduledAt.getTime() > now.getTime()
          ) {
            return null;
          }

          assertPublishReady(current);

          const claimed = await tx.content.updateMany({
            where: {
              id: current.id,
              status: "SCHEDULED",
              scheduledAt: current.scheduledAt,
            },
            data: {
              status: "PUBLISHED",
              publishedAt: current.scheduledAt,
              scheduledAt: null,
              updatedAt: now,
            },
          });

          if (claimed.count === 0) {
            return null;
          }

          const updated = await loadContentDetail(tx, current.id);

          if (!updated) {
            return null;
          }

          await writeRevision(
            tx,
            updated,
            "PUBLISHED",
            updated.publishedBy ?? updated.updatedBy,
          );
          await recordAudit(
            {
              actor: "SYSTEM",
              action: "CONTENT_PUBLISHED",
              module: "content",
              entityType: "content",
              entityId: updated.id,
              description: "Menerbitkan konten sesuai jadwal",
              metadata: {
                automatic: true,
                publishedAt: current.scheduledAt.toISOString(),
              },
            },
            tx,
          );

          return updated;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );

      if (published) {
        publishedIds.push(published.id);
        invalidateContentCache(published.slug, published.type);
      }
    } catch (error) {
      console.error("CONTENT_SCHEDULE_PUBLISH_FAILED", {
        contentId: item.id,
        error,
      });
      await recordAuditBestEffort({
        actor: "SYSTEM",
        action: "CONTENT_PUBLISHED",
        module: "content",
        entityType: "content",
        entityId: item.id,
        outcome: "FAILURE",
        description: "Gagal menerbitkan konten sesuai jadwal",
      });
    }
  }

  return {
    scanned: due.length,
    published: publishedIds.length,
    contentIds: publishedIds,
  };
}

export async function purgeDeletedContentMedia(input?: {
  now?: Date;
  limit?: number;
}) {
  const now = input?.now ?? new Date();
  const limit = Math.min(Math.max(input?.limit ?? 100, 1), 200);
  const cutoff = new Date(now.getTime() - MEDIA_RETENTION_MS);
  const rows = await prisma.contentMedia.findMany({
    where: {
      deletedAt: { lte: cutoff },
      publicId: { not: null },
    },
    select: { id: true, publicId: true },
    orderBy: { deletedAt: "asc" },
    take: limit,
  });

  let purged = 0;

  for (const row of rows) {
    if (!row.publicId) continue;

    if (await deletePublicImage(row.publicId)) {
      await prisma.contentMedia.update({
        where: { id: row.id },
        data: { publicId: null },
      });
      purged += 1;
    }
  }

  return { scanned: rows.length, purged };
}

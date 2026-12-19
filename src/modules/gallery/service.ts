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
  deletePublicImage,
  uploadPublicImage,
} from "@/lib/cloudinary";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit } from "@/modules/audit-log/service";
import {
  MAX_GALLERY_SIZE_BYTES,
  type GalleryDeleteInput,
  type GalleryListQuery,
  type GalleryMimeType,
  type GalleryPublicQuery,
  type GallerySortField,
  type GalleryUpdateInput,
  type GalleryUploadFormInput,
} from "./schemas";
import {
  toGalleryImage,
  toGalleryImageSummary,
  toPublicGalleryDetail,
  toPublicGalleryImage,
  type GalleryImageLike,
} from "./serializers";
import {
  dateOnlyToUtc,
  galleryAspectRatio,
  galleryStorageKey,
  isFutureDocumentationDate,
  isGalleryAspectRatioValid,
  isValidGallerySlug,
  slugifyGalleryTitle,
} from "./utils";

const PUBLIC_CACHE_TAG = "gallery";
const READ_LIMIT = 240;
const MUTATION_LIMIT = 120;
const UPLOAD_LIMIT = 20;
const PUBLIC_READ_LIMIT = 240;
const MEDIA_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const uploadedByInclude = {
  uploadedByUser: { select: { id: true, fullName: true } },
} as const;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

async function enforceActorRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `gallery:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan galeri. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(
  scope: string,
  ip: string | null,
): Promise<void> {
  const key = `gallery:public:${scope}:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, PUBLIC_READ_LIMIT);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan galeri. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function invalidateGalleryCache(): void {
  try {
    revalidateTag(PUBLIC_CACHE_TAG, "max");
  } catch {
    // Cache tag hanya tersedia di konteks request Next.js.
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function assertDocumentationDateNotFuture(value: string, now = new Date()): void {
  if (isFutureDocumentationDate(value, now)) {
    throw new ApiError(
      422,
      "GAL_DATE_FUTURE",
      "Tanggal dokumentasi tidak boleh melewati hari ini.",
    );
  }
}

function assertStaleData(expectedUpdatedAt: string, actual: Date): void {
  if (
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) >
    1_000
  ) {
    throw new ApiError(
      409,
      "GAL_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

async function loadGalleryById(id: string): Promise<GalleryImageLike | null> {
  if (!UUID_PATTERN.test(id)) {
    return null;
  }

  return prisma.galleryImage.findUnique({
    where: { id },
    include: uploadedByInclude,
  });
}

async function findGalleryOrThrow(id: string): Promise<GalleryImageLike> {
  const image = await loadGalleryById(id);

  if (!image) {
    throw new ApiError(404, "GAL_NOT_FOUND", "Foto tidak ditemukan.");
  }

  return image;
}

async function assertSlugAvailable(
  slug: string,
  ignoreId?: string,
): Promise<void> {
  const owner = await prisma.galleryImage.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (owner && owner.id !== ignoreId) {
    throw new ApiError(
      409,
      "GAL_SLUG_DUPLICATE",
      "Slug sudah dipakai foto lain.",
    );
  }
}

function resolveCreateSlug(input: GalleryUploadFormInput): string {
  const slug = input.slug ?? slugifyGalleryTitle(input.title);

  if (!isValidGallerySlug(slug)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Slug tidak valid atau sudah dipakai.",
    );
  }

  return slug;
}

function assertUploadFile(file: File): void {
  if (file.size === 0) {
    throw new ApiError(422, "UPLOAD_EMPTY", "Berkas kosong.");
  }

  if (file.size > MAX_GALLERY_SIZE_BYTES) {
    throw new ApiError(
      422,
      "UPLOAD_TOO_LARGE",
      "Ukuran foto maksimal 5 MB.",
    );
  }

  if (
    file.type !== "image/jpeg" &&
    file.type !== "image/png" &&
    file.type !== "image/webp"
  ) {
    throw new ApiError(
      422,
      "UPLOAD_TYPE_NOT_ALLOWED",
      "Tipe foto tidak didukung.",
    );
  }
}

function assertConsent(
  containsChild: boolean,
  consentConfirmed: boolean,
): void {
  if (containsChild && !consentConfirmed) {
    throw new ApiError(
      422,
      "GAL_CONSENT_REQUIRED",
      "Persetujuan foto anak wajib dicentang.",
    );
  }
}

function buildSearchWhere(search?: string): Prisma.GalleryImageWhereInput {
  const term = search?.trim();

  if (!term) {
    return {};
  }

  return {
    OR: [
      { title: { contains: term, mode: "insensitive" } },
      { description: { contains: term, mode: "insensitive" } },
    ],
  };
}

function buildDateWhere(
  dateFrom?: string,
  dateTo?: string,
): Prisma.DateTimeFilter | undefined {
  if (!dateFrom && !dateTo) {
    return undefined;
  }

  return {
    ...(dateFrom ? { gte: dateOnlyToUtc(dateFrom) } : {}),
    ...(dateTo ? { lte: dateOnlyToUtc(dateTo) } : {}),
  };
}

function buildCmsOrderBy(
  sort: GallerySortField,
  order: "asc" | "desc",
): Prisma.GalleryImageOrderByWithRelationInput[] {
  if (sort === "title") {
    return [{ title: order }, { documentationDate: "desc" }, { id: "asc" }];
  }

  if (sort === "createdAt") {
    return [{ createdAt: order }, { id: "asc" }];
  }

  return [{ documentationDate: order }, { createdAt: "desc" }, { id: "asc" }];
}

async function validateUploadedImage(
  uploaded: Awaited<ReturnType<typeof uploadPublicImage>>,
): Promise<void> {
  if (
    uploaded.bytes < 1 ||
    uploaded.bytes > MAX_GALLERY_SIZE_BYTES
  ) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(422, "UPLOAD_TOO_LARGE", "Ukuran foto maksimal 5 MB.");
  }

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
      "Dimensi foto tidak valid.",
    );
  }

  if (!isGalleryAspectRatioValid(uploaded.width, uploaded.height)) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Foto galeri harus berbentuk persegi (1:1).",
    );
  }
}

export async function listGallery(
  actor: AuthSession,
  query: GalleryListQuery,
) {
  requirePermission(actor, "gallery.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const pagination = getPagination({ page: query.page, limit: query.limit });
  const where: Prisma.GalleryImageWhereInput = {
    deletedAt: null,
    ...buildSearchWhere(query.search),
  };

  if (query.isPublished !== undefined) {
    where.isPublished = query.isPublished;
  }

  const dateWhere = buildDateWhere(query.dateFrom, query.dateTo);
  if (dateWhere) {
    where.documentationDate = dateWhere;
  }

  const [rows, total] = await Promise.all([
    prisma.galleryImage.findMany({
      where,
      orderBy: buildCmsOrderBy(query.sort, query.order),
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.galleryImage.count({ where }),
  ]);

  return {
    data: rows.map(toGalleryImageSummary),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getGalleryImage(actor: AuthSession, id: string) {
  requirePermission(actor, "gallery.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const image = await findGalleryOrThrow(id);

  if (image.deletedAt) {
    throw new ApiError(404, "GAL_NOT_FOUND", "Foto tidak ditemukan.");
  }

  return toGalleryImage(image);
}

export async function uploadGalleryImage(
  actor: AuthSession,
  file: File,
  input: GalleryUploadFormInput,
  requestId?: string | null,
) {
  requirePermission(actor, "gallery.upload");
  await enforceActorRateLimit(actor, "upload", UPLOAD_LIMIT, 3_600);

  assertUploadFile(file);
  assertDocumentationDateNotFuture(input.documentationDate);
  assertConsent(input.containsChild, input.consentConfirmed);

  const slug = resolveCreateSlug(input);
  await assertSlugAvailable(slug);

  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = assertImageMagicBytes(buffer, file.type);
  let uploaded: Awaited<ReturnType<typeof uploadPublicImage>>;

  try {
    uploaded = await uploadPublicImage(buffer, "public/gallery");
  } catch {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Gagal mengunggah foto. Coba lagi.",
    );
  }

  await validateUploadedImage(uploaded);

  const storageKey = galleryStorageKey(uploaded.publicId, mimeType);
  const now = new Date();
  const originalFilename = file.name.trim().slice(0, 255) || null;

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        const image = await tx.galleryImage.create({
          data: {
            title: input.title,
            slug,
            description: input.description ?? null,
            documentationDate: dateOnlyToUtc(input.documentationDate),
            storageKey,
            publicId: uploaded.publicId,
            url: uploaded.secureUrl,
            originalFilename,
            altText: input.altText,
            mimeType,
            sizeBytes: uploaded.bytes,
            width: uploaded.width,
            height: uploaded.height,
            aspectRatio: galleryAspectRatio(uploaded.width, uploaded.height),
            sortOrder: input.sortOrder,
            isPublished: input.isPublished,
            publishedAt: input.isPublished ? now : null,
            consentConfirmed: input.consentConfirmed,
            uploadedBy: actor.user.id,
          },
          include: uploadedByInclude,
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "GALLERY_IMAGE_UPLOADED",
            module: "gallery",
            entityType: "gallery_image",
            entityId: image.id,
            description: "Mengunggah foto galeri",
            metadata: {
              slug: image.slug,
              width: image.width,
              height: image.height,
              isPublished: image.isPublished,
            },
          },
          tx,
        );

        return image;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    invalidateGalleryCache();
    return toGalleryImage(created);
  } catch (error) {
    await deletePublicImage(uploaded.publicId);

    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "GAL_SLUG_DUPLICATE",
        "Slug sudah dipakai foto lain.",
      );
    }

    throw error;
  }
}

export async function updateGalleryImage(
  actor: AuthSession,
  id: string,
  input: GalleryUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "gallery.update");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 3_600);

  const existing = await findGalleryOrThrow(id);

  if (existing.deletedAt) {
    throw new ApiError(409, "GAL_DELETED", "Foto sudah dihapus.");
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.documentationDate !== undefined) {
    assertDocumentationDateNotFuture(input.documentationDate);
  }

  const consentConfirmed =
    input.consentConfirmed ?? existing.consentConfirmed;
  if (input.containsChild !== undefined) {
    assertConsent(input.containsChild, consentConfirmed);
  }

  if (input.slug !== undefined && input.slug !== existing.slug) {
    await assertSlugAvailable(input.slug, id);
  }

  const now = new Date();
  const publishTransition =
    input.isPublished === true && !existing.isPublished;
  const unpublishTransition =
    input.isPublished === false && existing.isPublished;
  const changedFields = Object.keys(input).filter(
    (field) => field !== "expectedUpdatedAt",
  );

  const data: Prisma.GalleryImageUpdateManyMutationInput = {
    updatedAt: now,
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.slug !== undefined ? { slug: input.slug } : {}),
    ...(input.description !== undefined
      ? { description: input.description }
      : {}),
    ...(input.documentationDate !== undefined
      ? { documentationDate: dateOnlyToUtc(input.documentationDate) }
      : {}),
    ...(input.altText !== undefined ? { altText: input.altText } : {}),
    ...(input.consentConfirmed !== undefined
      ? { consentConfirmed: input.consentConfirmed }
      : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    ...(input.isPublished !== undefined
      ? { isPublished: input.isPublished }
      : {}),
    ...(publishTransition
      ? { publishedAt: existing.publishedAt ?? now }
      : {}),
  };

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        const claimed = await tx.galleryImage.updateMany({
          where: {
            id,
            updatedAt: existing.updatedAt,
            deletedAt: null,
          },
          data,
        });

        if (claimed.count === 0) {
          throw new ApiError(
            409,
            "GAL_STALE_DATA",
            "Data sudah diubah pengguna lain. Muat ulang halaman.",
          );
        }

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "GALLERY_IMAGE_UPDATED",
            module: "gallery",
            entityType: "gallery_image",
            entityId: id,
            description: "Mengubah metadata foto galeri",
            metadata: { fields: changedFields, slug: input.slug ?? existing.slug },
          },
          tx,
        );

        if (publishTransition) {
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "GALLERY_IMAGE_PUBLISHED",
              module: "gallery",
              entityType: "gallery_image",
              entityId: id,
              description: "Menampilkan foto galeri di publik",
              metadata: { slug: input.slug ?? existing.slug },
            },
            tx,
          );
        }

        if (unpublishTransition) {
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "GALLERY_IMAGE_UNPUBLISHED",
              module: "gallery",
              entityType: "gallery_image",
              entityId: id,
              description: "Menyembunyikan foto galeri dari publik",
              metadata: { slug: input.slug ?? existing.slug },
            },
            tx,
          );
        }

        const image = await tx.galleryImage.findUnique({
          where: { id },
          include: uploadedByInclude,
        });

        if (!image) {
          throw new Error("Foto galeri gagal dimuat setelah diubah.");
        }

        return image;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    invalidateGalleryCache();
    return toGalleryImage(updated);
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "GAL_SLUG_DUPLICATE",
        "Slug sudah dipakai foto lain.",
      );
    }

    throw error;
  }
}

export async function deleteGalleryImage(
  actor: AuthSession,
  id: string,
  input: GalleryDeleteInput = {},
  requestId?: string | null,
) {
  requirePermission(actor, "gallery.delete");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 3_600);

  const existing = await findGalleryOrThrow(id);

  if (existing.deletedAt) {
    return;
  }

  const now = new Date();
  const changed = await prisma.$transaction(
    async (tx) => {
      const result = await tx.galleryImage.updateMany({
        where: { id, deletedAt: null },
        data: {
          deletedAt: now,
          isPublished: false,
          updatedAt: now,
        },
      });

      if (result.count === 0) {
        return false;
      }

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "GALLERY_IMAGE_DELETED",
          module: "gallery",
          entityType: "gallery_image",
          entityId: id,
          description: "Menghapus foto galeri",
          metadata: {
            imageId: id,
            slug: existing.slug,
            title: existing.title,
            reason: input.reason ?? null,
            deletedAt: now.toISOString(),
          },
        },
        tx,
      );

      return true;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  if (changed) {
    invalidateGalleryCache();
  }
}

async function loadPublicGalleryPage(query: GalleryPublicQuery) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const where: Prisma.GalleryImageWhereInput = {
    isPublished: true,
    deletedAt: null,
    ...buildSearchWhere(query.search),
  };
  const dateWhere = buildDateWhere(query.dateFrom, query.dateTo);
  if (dateWhere) {
    where.documentationDate = dateWhere;
  }

  const [rows, total] = await Promise.all([
    prisma.galleryImage.findMany({
      where,
      orderBy: [
        { sortOrder: "asc" },
        { documentationDate: "desc" },
        { createdAt: "desc" },
        { id: "asc" },
      ],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.galleryImage.count({ where }),
  ]);

  return {
    items: rows.map(toPublicGalleryImage),
    total,
  };
}

export async function readPublicGallery(query: GalleryPublicQuery) {
  const result = await loadPublicGalleryPage(query);
  const meta = paginationMeta(query.page, query.limit, result.total);

  if (query.page > meta.totalPages) {
    throw new ApiError(404, "GAL_NOT_FOUND", "Halaman galeri tidak ditemukan.");
  }

  return { data: result.items, meta };
}

export async function getPublicGallery(
  query: GalleryPublicQuery,
  ip: string | null,
) {
  await enforcePublicRateLimit("list", ip);
  return readPublicGallery(query);
}

async function loadPublicGalleryDetail(slug: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const image = await prisma.galleryImage.findFirst({
    where: {
      slug,
      isPublished: true,
      deletedAt: null,
    },
  });

  return image ? toPublicGalleryDetail(image) : null;
}

export async function readPublicGalleryDetail(slug: string) {
  return loadPublicGalleryDetail(slug);
}

export async function getPublicGalleryDetail(
  slug: string,
  ip: string | null,
) {
  await enforcePublicRateLimit("detail", ip);
  const detail = await readPublicGalleryDetail(slug);

  if (!detail) {
    throw new ApiError(404, "GAL_NOT_FOUND", "Foto tidak ditemukan.");
  }

  return detail;
}

export async function purgeDeletedGalleryImages(input?: {
  now?: Date;
  limit?: number;
}) {
  const now = input?.now ?? new Date();
  const limit = Math.min(Math.max(input?.limit ?? 100, 1), 200);
  const cutoff = new Date(now.getTime() - MEDIA_RETENTION_MS);
  const rows = await prisma.galleryImage.findMany({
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
      await prisma.galleryImage.update({
        where: { id: row.id },
        data: { publicId: null },
      });
      purged += 1;
    }
  }

  return { scanned: rows.length, purged };
}

export type { GalleryMimeType };

import { z } from "zod";

export const GALLERY_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const GALLERY_SORT_FIELDS = [
  "documentationDate",
  "createdAt",
  "title",
] as const;
export const GALLERY_ORDER = ["asc", "desc"] as const;
export const MAX_GALLERY_SIZE_BYTES = 5_242_880;
export const MAX_GALLERY_BATCH = 10;

export type GalleryMimeType = (typeof GALLERY_MIME_TYPES)[number];
export type GallerySortField = (typeof GALLERY_SORT_FIELDS)[number];

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDateOnly(value: string): boolean {
  const match = DATE_ONLY_PATTERN.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const booleanQuery = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean().optional());

const formBoolean = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === "") {
      return fallback;
    }

    return (
      value === true ||
      value === "true" ||
      value === "1" ||
      value === "on"
    );
  }, z.boolean());

const nullableText = (max: number, message: string) =>
  z.preprocess(
    (value) =>
      value === "" ||
      value === null ||
      (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    z.string().trim().max(max, message).nullable().optional(),
  );

const slugSchema = z
  .string()
  .trim()
  .min(3, "Slug tidak valid atau sudah dipakai.")
  .max(120, "Slug tidak valid atau sudah dipakai.")
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Slug tidak valid atau sudah dipakai.",
  );

const optionalSlugSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  slugSchema.optional(),
);

const titleSchema = z
  .string()
  .trim()
  .min(3, "Judul foto wajib diisi (3–150 karakter).")
  .max(150, "Judul foto wajib diisi (3–150 karakter).");

const altTextSchema = z
  .string()
  .trim()
  .min(5, "Alt text wajib diisi (5–150 karakter).")
  .max(150, "Alt text wajib diisi (5–150 karakter).");

const descriptionSchema = nullableText(300, "Deskripsi maksimal 300 karakter.");

const documentationDateSchema = z
  .string()
  .trim()
  .refine(isValidDateOnly, "Tanggal dokumentasi tidak valid.")
  .refine(
    (value) => value >= "1900-01-01",
    "Tanggal dokumentasi tidak valid.",
  );

const optionalFilterDateSchema = z
  .string()
  .trim()
  .refine(isValidDateOnly, "Tanggal tidak valid.")
  .optional();

const sortOrderSchema = z.coerce
  .number()
  .int()
  .min(0, "Urutan harus 0–999.")
  .max(999, "Urutan harus 0–999.");

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

export const galleryListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    dateFrom: optionalFilterDateSchema,
    dateTo: optionalFilterDateSchema,
    isPublished: booleanQuery,
    sort: z.enum(GALLERY_SORT_FIELDS).default("documentationDate"),
    order: z.enum(GALLERY_ORDER).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
  })
  .strict();

export const galleryUploadFormSchema = z
  .object({
    title: titleSchema,
    slug: optionalSlugSchema,
    description: descriptionSchema,
    documentationDate: documentationDateSchema,
    altText: altTextSchema,
    containsChild: formBoolean(false),
    consentConfirmed: formBoolean(false),
    isPublished: formBoolean(true),
    sortOrder: sortOrderSchema.default(0),
  })
  .strict();

export const galleryUpdateSchema = z
  .object({
    title: titleSchema.optional(),
    slug: slugSchema.optional(),
    description: descriptionSchema,
    documentationDate: documentationDateSchema.optional(),
    altText: altTextSchema.optional(),
    containsChild: z.boolean().optional(),
    consentConfirmed: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.title !== undefined ||
      value.slug !== undefined ||
      value.description !== undefined ||
      value.documentationDate !== undefined ||
      value.altText !== undefined ||
      value.containsChild !== undefined ||
      value.consentConfirmed !== undefined ||
      value.isPublished !== undefined ||
      value.sortOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const galleryDeleteSchema = z
  .object({
    reason: nullableText(300, "Alasan maksimal 300 karakter."),
  })
  .strict();

export const galleryPublicQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    dateFrom: optionalFilterDateSchema,
    dateTo: optionalFilterDateSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(24).default(12),
  })
  .strict();

export type GalleryListQuery = z.infer<typeof galleryListQuerySchema>;
export type GalleryUploadFormInput = z.infer<typeof galleryUploadFormSchema>;
export type GalleryUpdateInput = z.infer<typeof galleryUpdateSchema>;
export type GalleryDeleteInput = z.infer<typeof galleryDeleteSchema>;
export type GalleryPublicQuery = z.infer<typeof galleryPublicQuerySchema>;

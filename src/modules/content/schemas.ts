import { z } from "zod";

export const CONTENT_TYPES = [
  "NEWS",
  "ANNOUNCEMENT",
  "DEVOTIONAL",
  "PAGE",
] as const;
export const CONTENT_STATUSES = [
  "DRAFT",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
] as const;
export const CONTENT_REVISION_ACTIONS = [
  "CREATED",
  "UPDATED",
  "PUBLISHED",
  "SCHEDULED",
  "SCHEDULE_CANCELLED",
  "ARCHIVED",
  "RESTORED",
  "SEO_UPDATED",
] as const;

export const CONTENT_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const MAX_CONTENT_MEDIA_SIZE_BYTES = 5_242_880;
export const MAX_CONTENT_MEDIA = 10;

export type ContentType = (typeof CONTENT_TYPES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type ContentRevisionAction =
  (typeof CONTENT_REVISION_ACTIONS)[number];
export type ContentMediaMimeType =
  (typeof CONTENT_MEDIA_MIME_TYPES)[number];

const booleanQuery = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean().optional());

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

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

const titleSchema = z
  .string()
  .trim()
  .min(5, "Judul wajib diisi (5–150 karakter).")
  .max(150, "Judul wajib diisi (5–150 karakter).");

const bodySchema = z
  .string()
  .min(50, "Isi konten wajib diisi (minimal 50 karakter).")
  .max(50_000, "Isi konten maksimal 50.000 karakter.");

const optionalDateSchema = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z.string().datetime({ message: "Tanggal tidak valid." }).nullable().optional(),
);

const tagIdsSchema = z
  .array(z.string().uuid("Tag tidak valid."))
  .max(10, "Maksimal 10 tag.");

const ogImageUrlSchema = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z
    .string()
    .trim()
    .max(2_000, "URL gambar Open Graph tidak valid.")
    .url("URL gambar Open Graph tidak valid.")
    .refine((value) => value.startsWith("https://"), "URL gambar Open Graph tidak valid.")
    .nullable()
    .optional(),
);

const multiStatusSchema = z.preprocess((value) => {
  if (value === undefined || value === "") return undefined;
  const values = Array.isArray(value) ? value : String(value).split(",");
  return values.map((item) => item.trim()).filter(Boolean);
}, z.array(z.enum(CONTENT_STATUSES)).min(1).max(4).optional());

export const contentListQuerySchema = z
  .object({
    type: z.enum(CONTENT_TYPES).optional(),
    status: multiStatusSchema,
    categoryId: z.string().uuid("ID kategori tidak valid.").optional(),
    tagId: z.string().uuid("ID tag tidak valid.").optional(),
    eventId: z.string().uuid("ID event tidak valid.").optional(),
    search: z.string().trim().max(100).optional(),
    dateFrom: z.string().date("Tanggal tidak valid.").optional(),
    dateTo: z.string().date("Tanggal tidak valid.").optional(),
    isFeatured: booleanQuery,
    sort: z.enum(["updatedAt", "publishedAt", "title"]).default("updatedAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const contentCreateSchema = z
  .object({
    type: z.enum(CONTENT_TYPES, { message: "Tipe konten wajib dipilih." }),
    categoryId: z.string().uuid("Kategori wajib dipilih."),
    title: titleSchema,
    slug: slugSchema.optional(),
    excerpt: nullableText(300, "Ringkasan maksimal 300 karakter."),
    body: bodySchema,
    eventId: z
      .preprocess(
        (value) => (value === "" || value === null ? null : value),
        z.string().uuid("Event tidak valid.").nullable().optional(),
      ),
    tagIds: tagIdsSchema.default([]),
    isFeatured: z.boolean().default(false),
  })
  .strict();

export const contentUpdateSchema = z
  .object({
    type: z.enum(CONTENT_TYPES).optional(),
    categoryId: z.string().uuid("Kategori wajib dipilih.").optional(),
    title: titleSchema.optional(),
    slug: slugSchema.optional(),
    excerpt: nullableText(300, "Ringkasan maksimal 300 karakter."),
    body: bodySchema.optional(),
    eventId: z
      .preprocess(
        (value) => (value === "" || value === null ? null : value),
        z.string().uuid("Event tidak valid.").nullable().optional(),
      ),
    tagIds: tagIdsSchema.optional(),
    isFeatured: z.boolean().optional(),
    metaTitle: nullableText(1_000, "Meta title tidak valid."),
    metaDescription: nullableText(1_000, "Meta description tidak valid."),
    ogTitle: nullableText(70, "OG title maksimal 70 karakter."),
    ogDescription: nullableText(200, "OG description maksimal 200 karakter."),
    ogImageUrl: ogImageUrlSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.type !== undefined ||
      value.categoryId !== undefined ||
      value.title !== undefined ||
      value.slug !== undefined ||
      value.excerpt !== undefined ||
      value.body !== undefined ||
      value.eventId !== undefined ||
      value.tagIds !== undefined ||
      value.isFeatured !== undefined ||
      value.metaTitle !== undefined ||
      value.metaDescription !== undefined ||
      value.ogTitle !== undefined ||
      value.ogDescription !== undefined ||
      value.ogImageUrl !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const contentPublishSchema = z
  .object({
    expectedUpdatedAt: expectedUpdatedAtSchema,
    publishedAt: optionalDateSchema,
  })
  .strict();

export const contentScheduleSchema = z
  .object({
    scheduledAt: z.string().datetime({ message: "Jadwal terbit tidak valid." }),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict();

export const contentCancelScheduleSchema = z
  .object({ expectedUpdatedAt: expectedUpdatedAtSchema })
  .strict();

export const contentArchiveSchema = z
  .object({
    reason: z.string().trim().max(300).default(""),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict();

export const contentRestoreSchema = z
  .object({ expectedUpdatedAt: expectedUpdatedAtSchema })
  .strict();

export const contentRevisionListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const contentMediaUpdateSchema = z
  .object({
    altText: z
      .string()
      .trim()
      .min(5, "Alt text wajib diisi (5–150 karakter).")
      .max(150, "Alt text wajib diisi (5–150 karakter).")
      .optional(),
    caption: nullableText(200, "Caption maksimal 200 karakter."),
    sortOrder: z.coerce.number().int().min(0).max(9).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.altText !== undefined ||
      value.caption !== undefined ||
      value.sortOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

const formBoolean = z.preprocess(
  (value) =>
    value === true || value === "true" || value === "1" || value === "on",
  z.boolean(),
);

export const contentMediaFormSchema = z
  .object({
    altText: z
      .string()
      .trim()
      .min(5, "Alt text wajib diisi (5–150 karakter).")
      .max(150, "Alt text wajib diisi (5–150 karakter)."),
    caption: nullableText(200, "Caption maksimal 200 karakter."),
    isCover: formBoolean.default(false),
    containsChild: formBoolean.default(false),
    consentConfirmed: formBoolean.default(false),
    sortOrder: z.coerce.number().int().min(0).max(9).default(0),
  })
  .strict();

export const contentCategoryListQuerySchema = z
  .object({
    isActive: booleanQuery,
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Nama kategori wajib diisi (2–80 karakter).")
  .max(80, "Nama kategori wajib diisi (2–80 karakter).");

const categorySlugSchema = z
  .string()
  .trim()
  .min(2, "Slug kategori tidak valid atau sudah dipakai.")
  .max(80, "Slug kategori tidak valid atau sudah dipakai.")
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Slug kategori tidak valid atau sudah dipakai.",
  );

export const contentCategoryCreateSchema = z
  .object({
    name: categoryNameSchema,
    slug: categorySlugSchema,
    description: nullableText(200, "Deskripsi maksimal 200 karakter."),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const contentCategoryUpdateSchema = z
  .object({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    description: nullableText(200, "Deskripsi maksimal 200 karakter."),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.slug !== undefined ||
      value.description !== undefined ||
      value.sortOrder !== undefined ||
      value.isActive !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const contentTagListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

const tagNameSchema = z
  .string()
  .trim()
  .min(1, "Nama tag wajib diisi (1–40 karakter).")
  .max(40, "Nama tag wajib diisi (1–40 karakter).");

export const contentTagCreateSchema = z
  .object({
    name: tagNameSchema,
    slug: z
      .string()
      .trim()
      .min(1, "Slug tag tidak valid.")
      .max(40, "Slug tag tidak valid.")
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug tag tidak valid."),
  })
  .strict();

export const contentPublicQuerySchema = z
  .object({
    type: z.enum(CONTENT_TYPES).optional(),
    category: z.string().trim().max(80).optional(),
    tag: z.string().trim().max(40).optional(),
    search: z.string().trim().max(100).optional(),
    featured: booleanQuery,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(24).default(9),
  })
  .strict();

export type ContentListQuery = z.infer<typeof contentListQuerySchema>;
export type ContentCreateInput = z.infer<typeof contentCreateSchema>;
export type ContentUpdateInput = z.infer<typeof contentUpdateSchema>;
export type ContentPublishInput = z.infer<typeof contentPublishSchema>;
export type ContentScheduleInput = z.infer<typeof contentScheduleSchema>;
export type ContentCancelScheduleInput = z.infer<
  typeof contentCancelScheduleSchema
>;
export type ContentArchiveInput = z.infer<typeof contentArchiveSchema>;
export type ContentRestoreInput = z.infer<typeof contentRestoreSchema>;
export type ContentMediaUpdateInput = z.infer<
  typeof contentMediaUpdateSchema
>;
export type ContentMediaFormInput = z.infer<typeof contentMediaFormSchema>;
export type ContentCategoryListQuery = z.infer<
  typeof contentCategoryListQuerySchema
>;
export type ContentCategoryCreateInput = z.infer<
  typeof contentCategoryCreateSchema
>;
export type ContentCategoryUpdateInput = z.infer<
  typeof contentCategoryUpdateSchema
>;
export type ContentTagListQuery = z.infer<typeof contentTagListQuerySchema>;
export type ContentTagCreateInput = z.infer<typeof contentTagCreateSchema>;
export type ContentPublicQuery = z.infer<typeof contentPublicQuerySchema>;

export function slugifyContentTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

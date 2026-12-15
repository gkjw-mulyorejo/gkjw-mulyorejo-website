import { z } from "zod";

export const FAQ_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const FAQ_REVISION_ACTIONS = [
  "CREATED",
  "UPDATED",
  "PUBLISHED",
  "ARCHIVED",
  "RESTORED",
] as const;

export type FaqStatus = (typeof FAQ_STATUSES)[number];
export type FaqRevisionAction = (typeof FAQ_REVISION_ACTIONS)[number];

const booleanQuery = z.preprocess(
  (value) => {
    if (value === "true" || value === true) return true;
    if (value === "false" || value === false) return false;
    return value;
  },
  z.boolean().optional(),
);

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

const nullableText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === "" || value === null ? null : value),
    z.string().trim().max(max, message).nullable().optional(),
  );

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

const sortOrderSchema = z.coerce
  .number()
  .int("Urutan harus 0–999.")
  .min(0, "Urutan harus 0–999.")
  .max(999, "Urutan harus 0–999.");

const questionSchema = z
  .string()
  .trim()
  .min(5, "Pertanyaan wajib diisi (5–150 karakter).")
  .max(500, "Pertanyaan maksimal 150 karakter.");

const answerHtmlSchema = z
  .string()
  .max(20_000, "Jawaban maksimal 500 karakter.")
  .refine((value) => value.trim().length > 0, "Jawaban wajib diisi.");

const featuredOrderSchema = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (value === "" || value === null) return null;
    return value;
  },
  z.coerce.number().int().min(0).max(4).nullable().optional(),
);

const multiStatusSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === "") return undefined;
    const values = Array.isArray(value) ? value : String(value).split(",");
    return values.map((item) => item.trim()).filter(Boolean);
  },
  z
    .array(z.enum(FAQ_STATUSES, { message: "Status FAQ tidak valid." }))
    .min(1, "Status FAQ tidak valid.")
    .max(FAQ_STATUSES.length, "Status FAQ tidak valid.")
    .optional(),
);

export const faqListQuerySchema = z
  .object({
    categoryId: z.string().uuid("ID kategori tidak valid.").optional(),
    status: multiStatusSchema,
    isFeatured: booleanQuery,
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),
    sort: z.enum(["updatedAt", "publishedAt", "question"]).default("updatedAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const faqCreateSchema = z
  .object({
    categoryId: z.string().uuid("Kategori wajib dipilih."),
    question: questionSchema,
    answerHtml: answerHtmlSchema,
    isFeatured: z.boolean().default(false),
  })
  .strict();

export const faqUpdateSchema = z
  .object({
    categoryId: z.string().uuid("Kategori wajib dipilih.").optional(),
    question: questionSchema.optional(),
    answerHtml: answerHtmlSchema.optional(),
    isFeatured: z.boolean().optional(),
    featuredOrder: featuredOrderSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.categoryId !== undefined ||
      value.question !== undefined ||
      value.answerHtml !== undefined ||
      value.isFeatured !== undefined ||
      value.featuredOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const faqPublishSchema = z
  .object({
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const faqArchiveSchema = z
  .object({
    reason: z.string().trim().max(300, "Alasan arsip maksimal 300 karakter.").default(""),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const faqRestoreSchema = z
  .object({
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const faqRevisionListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const faqPublicQuerySchema = z
  .object({
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),
    category: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const faqCategoryListQuerySchema = z
  .object({
    isActive: booleanQuery,
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const faqCategoryCreateSchema = z
  .object({
    name: categoryNameSchema,
    slug: categorySlugSchema,
    description: nullableText(200, "Deskripsi maksimal 200 karakter."),
    sortOrder: sortOrderSchema.default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const faqCategoryUpdateSchema = z
  .object({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    description: nullableText(200, "Deskripsi maksimal 200 karakter."),
    sortOrder: sortOrderSchema.optional(),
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

export type FaqListQuery = z.infer<typeof faqListQuerySchema>;
export type FaqCreateInput = z.infer<typeof faqCreateSchema>;
export type FaqUpdateInput = z.infer<typeof faqUpdateSchema>;
export type FaqPublishInput = z.infer<typeof faqPublishSchema>;
export type FaqArchiveInput = z.infer<typeof faqArchiveSchema>;
export type FaqRestoreInput = z.infer<typeof faqRestoreSchema>;
export type FaqPublicQuery = z.infer<typeof faqPublicQuerySchema>;
export type FaqCategoryListQuery = z.infer<
  typeof faqCategoryListQuerySchema
>;
export type FaqCategoryCreateInput = z.infer<
  typeof faqCategoryCreateSchema
>;
export type FaqCategoryUpdateInput = z.infer<
  typeof faqCategoryUpdateSchema
>;

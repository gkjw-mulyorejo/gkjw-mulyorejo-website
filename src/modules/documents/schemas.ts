import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { googleDriveFileUrlSchema } from "@/lib/google-drive";
import { dateSchema } from "@/modules/members/schemas";
import { isFutureDate } from "@/modules/members/normalize";

export const DOCUMENT_CATEGORIES = [
  "ADMINISTRASI",
  "KEUANGAN",
  "HUKUM",
  "NOTULEN",
  "KEBIJAKAN",
  "LAINNYA",
] as const;

export const DOCUMENT_VISIBILITIES = ["PUBLIC", "PRIVATE"] as const;
export const DOCUMENT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export const DOCUMENT_RESET_PERIODS = ["YEAR", "NEVER"] as const;
export const DOCUMENT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const DOCUMENT_MIME_EXTENSIONS: Record<
  (typeof DOCUMENT_ALLOWED_MIME_TYPES)[number],
  string
> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export const MAX_DOCUMENT_SIZE_BYTES = 20_971_520;
export const MAX_DOCUMENT_METADATA_BYTES = 2_048;
const MAX_DOCUMENT_VERSIONS = 50;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];
export type DocumentResetPeriod = (typeof DOCUMENT_RESET_PERIODS)[number];
export type DocumentMimeType = (typeof DOCUMENT_ALLOWED_MIME_TYPES)[number];

const optionalNullableText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === "" || value === null ? null : value),
    z.string().trim().max(max, message).nullable().optional(),
  );

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

const categorySchema = z.enum(DOCUMENT_CATEGORIES, {
  message: "Kategori dokumen tidak valid.",
});

const visibilitySchema = z.enum(DOCUMENT_VISIBILITIES, {
  message: "Visibilitas tidak valid.",
});

const titleSchema = z
  .string()
  .trim()
  .min(3, "Judul dokumen wajib diisi (3–150 karakter).")
  .max(150, "Judul dokumen wajib diisi (3–150 karakter).");

const descriptionSchema = optionalNullableText(
  500,
  "Deskripsi maksimal 500 karakter.",
);

const documentDateSchema = dateSchema.refine(
  (value) => !isFutureDate(value),
  "Tanggal dokumen tidak valid.",
);

const tagSchema = z
  .string()
  .trim()
  .min(1, "Maksimal 10 tag (masing-masing 1–30 karakter).")
  .max(30, "Maksimal 10 tag (masing-masing 1–30 karakter).");

export const documentTagsSchema = z
  .array(tagSchema)
  .max(10, "Maksimal 10 tag (masing-masing 1–30 karakter).");

const administrationIdSchema = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z.string().uuid("ID administrasi tidak valid.").nullable().optional(),
);

const mimeTypeSchema = z.enum(DOCUMENT_ALLOWED_MIME_TYPES, {
  message: "Tipe dokumen tidak didukung.",
});

const sizeBytesSchema = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? null : value),
  z.coerce
    .number()
    .int("Ukuran dokumen tidak valid.")
    .min(1, "Ukuran dokumen tidak valid.")
    .max(MAX_DOCUMENT_SIZE_BYTES, "Ukuran dokumen maksimal 20 MB.")
    .nullable()
    .optional(),
);

const documentFileFields = {
  driveUrl: googleDriveFileUrlSchema,
  mimeType: mimeTypeSchema,
  originalFilename: optionalNullableText(
    255,
    "Nama berkas maksimal 255 karakter.",
  ),
  sizeBytes: sizeBytesSchema,
};

function filenameMatchesMimeType(value: {
  mimeType: DocumentMimeType;
  originalFilename?: string | null;
}): boolean {
  if (!value.originalFilename) return true;

  const dot = value.originalFilename.lastIndexOf(".");
  const extension =
    dot > 0 ? value.originalFilename.slice(dot + 1).toLowerCase() : "";

  return extension === DOCUMENT_MIME_EXTENSIONS[value.mimeType];
}

export const documentCreateInputSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    category: categorySchema,
    documentDate: documentDateSchema,
    visibility: visibilitySchema.default("PRIVATE"),
    tags: z.preprocess(parseTagsInput, documentTagsSchema.default([])),
    administrationId: administrationIdSchema,
    metadata: z.unknown().optional(),
    ...documentFileFields,
  })
  .strict()
  .refine(filenameMatchesMimeType, {
    message: "Nama berkas tidak sesuai tipe dokumen.",
    path: ["originalFilename"],
  });

export const documentUpdateSchema = z
  .object({
    title: titleSchema.optional(),
    description: optionalNullableText(
      500,
      "Deskripsi maksimal 500 karakter.",
    ),
    documentDate: documentDateSchema.optional(),
    visibility: visibilitySchema.optional(),
    tags: documentTagsSchema.optional(),
    metadata: z.unknown().optional(),
    administrationId: administrationIdSchema,
    category: categorySchema.optional(),
    documentNumber: z.string().optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.title !== undefined ||
      value.description !== undefined ||
      value.documentDate !== undefined ||
      value.visibility !== undefined ||
      value.tags !== undefined ||
      value.metadata !== undefined ||
      value.administrationId !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const documentVersionCreateSchema = z
  .object({
    changeNote: z
      .string()
      .trim()
      .min(5, "Catatan perubahan wajib diisi (5–300 karakter).")
      .max(300, "Catatan perubahan wajib diisi (5–300 karakter)."),
    ...documentFileFields,
  })
  .strict()
  .refine(filenameMatchesMimeType, {
    message: "Nama berkas tidak sesuai tipe dokumen.",
    path: ["originalFilename"],
  });

export const documentArchiveSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(10, "Alasan arsip wajib diisi (10–300 karakter).")
      .max(300, "Alasan arsip wajib diisi (10–300 karakter)."),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const documentDownloadSchema = z
  .object({
    versionId: z.preprocess(
      (value) => (value === "" || value === null ? null : value),
      z.string().uuid("ID versi tidak valid.").nullable().optional(),
    ),
  })
  .strict();

export const documentListQuerySchema = z
  .object({
    category: categorySchema.optional(),
    visibility: visibilitySchema.optional(),
    status: z.enum(DOCUMENT_STATUSES, { message: "Status dokumen tidak valid." }).optional(),
    search: z.string().trim().max(100, "Pencarian maksimal 100 karakter.").optional(),
    year: z.coerce.number().int().min(1900).max(2100).optional(),
    dateFrom: dateSchema.optional(),
    dateTo: dateSchema.optional(),
    tag: z.string().trim().max(30).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(["documentDate", "issuedAt", "title"]).default("documentDate"),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .refine((value) => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo, {
    message: "Rentang tanggal tidak valid.",
    path: ["dateTo"],
  });

export const documentPublicListQuerySchema = z
  .object({
    category: categorySchema.optional(),
    search: z.string().trim().max(100, "Pencarian maksimal 100 karakter.").optional(),
    year: z.coerce.number().int().min(1900).max(2100).optional(),
    tag: z.string().trim().max(30).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(24).default(12),
  })
  .strict();

export const documentNumberRuleUpdateSchema = z
  .object({
    format: z
      .string()
      .trim()
      .min(5, "Format nomor wajib memuat token urutan.")
      .max(100, "Format nomor wajib memuat token urutan."),
    resetPeriod: z
      .enum(DOCUMENT_RESET_PERIODS, { message: "Periode reset tidak valid." })
      .optional(),
  })
  .strict();

const metadataIssuerSchema = z.string().trim().min(2).max(100);
const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Periode harus berformat YYYY-MM.");

const categoryMetadataSchemas: Record<DocumentCategory, z.ZodType> = {
  ADMINISTRASI: z
    .object({ issuer: metadataIssuerSchema.optional() })
    .strict(),
  KEUANGAN: z.object({ period: periodSchema }).strict(),
  HUKUM: z.object({ effectiveDate: dateSchema }).strict(),
  NOTULEN: z.object({ meetingDate: dateSchema }).strict(),
  KEBIJAKAN: z.object({ effectiveDate: dateSchema }).strict(),
  LAINNYA: z.object({}).strict(),
};

export type DocumentCreateInput = z.infer<typeof documentCreateInputSchema>;
export type DocumentUpdateInput = z.infer<typeof documentUpdateSchema>;
export type DocumentArchiveInput = z.infer<typeof documentArchiveSchema>;
export type DocumentVersionCreateInput = z.infer<
  typeof documentVersionCreateSchema
>;
export type DocumentListQuery = z.infer<typeof documentListQuerySchema>;
export type DocumentPublicListQuery = z.infer<
  typeof documentPublicListQuerySchema
>;
export type DocumentNumberRuleUpdateInput = z.infer<
  typeof documentNumberRuleUpdateSchema
>;

export type NumberRuleLike = {
  code: string;
  format: string;
  nextNumber: number;
  resetPeriod: DocumentResetPeriod;
  lastResetYear: number | null;
};

const NUMBER_TOKEN_PATTERN =
  /\{seq(?::([1-6]))?\}|\{code\}|\{year\}|\{month\}|\{roman_month\}/g;

const WIB_PARTS_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

function wibDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = WIB_PARTS_FORMATTER.formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );

  return {
    year: values.year,
    month: values.month,
    day: values.day,
  };
}

export function assertNumberFormat(format: string): void {
  if (!/\{seq(?::[1-6])?\}/.test(format)) {
    throw new ApiError(
      422,
      "DOC_NUMBER_FORMAT_INVALID",
      "Format nomor wajib memuat token urutan.",
    );
  }

  const remaining = format.replace(NUMBER_TOKEN_PATTERN, "");

  if (/[{}]/.test(remaining)) {
    throw new ApiError(
      422,
      "DOC_NUMBER_TOKEN_INVALID",
      "Token nomor tidak dikenal.",
    );
  }
}

export function formatDocumentNumber(
  rule: Pick<NumberRuleLike, "code" | "format">,
  sequence: number,
  date: Date = new Date(),
): string {
  assertNumberFormat(rule.format);
  const parts = wibDateParts(date);

  return rule.format.replace(
    NUMBER_TOKEN_PATTERN,
    (token, padding: string | undefined) => {
      if (token.startsWith("{seq")) {
        return String(sequence).padStart(padding ? Number(padding) : 1, "0");
      }

      if (token === "{code}") return rule.code;
      if (token === "{year}") return String(parts.year);
      if (token === "{month}") return String(parts.month).padStart(2, "0");
      if (token === "{roman_month}") return ROMAN_MONTHS[parts.month - 1] ?? "";
      return token;
    },
  );
}

export function effectiveNextNumber(
  rule: NumberRuleLike,
  date: Date = new Date(),
): number {
  const { year } = wibDateParts(date);

  if (
    rule.resetPeriod === "YEAR" &&
    rule.lastResetYear !== null &&
    rule.lastResetYear !== year
  ) {
    return 1;
  }

  return Math.max(1, rule.nextNumber);
}

export function documentNumberPreview(
  rule: NumberRuleLike,
  date: Date = new Date(),
): string {
  return formatDocumentNumber(rule, effectiveNextNumber(rule, date), date);
}

export function parseTagsInput(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      throw new ApiError(422, "VALIDATION_ERROR", "Format tag tidak valid.");
    }
  }

  return trimmed
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeTags(tags: string[]): string[] {
  const unique = new Set<string>();

  for (const tag of tags) {
    const normalized = tag.trim().toLowerCase();

    if (normalized) {
      unique.add(normalized);
    }
  }

  return [...unique].sort();
}

export function parseMetadataInput(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return {};
  }

  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new ApiError(
      422,
      "DOC_METADATA_INVALID",
      "Metadata kategori tidak valid.",
    );
  }
}

export function validateDocumentMetadata(
  category: DocumentCategory,
  value: unknown,
  options: { required?: boolean } = {},
): Record<string, string> {
  const parsedInput = parseMetadataInput(value);
  const schema = categoryMetadataSchemas[category];
  const result = schema.safeParse(parsedInput);

  if (!result.success) {
    const isEmptyObject =
      typeof parsedInput === "object" &&
      parsedInput !== null &&
      !Array.isArray(parsedInput) &&
      Object.keys(parsedInput).length === 0;
    const categoryNeedsMetadata = category !== "ADMINISTRASI" && category !== "LAINNYA";

    if (options.required && isEmptyObject && categoryNeedsMetadata) {
      throw new ApiError(
        422,
        "DOC_METADATA_REQUIRED",
        "Metadata kategori tidak lengkap.",
      );
    }

    throw new ApiError(
      422,
      "DOC_METADATA_INVALID",
      "Metadata kategori tidak valid.",
    );
  }

  const metadata = result.data as Record<string, string>;
  const size = Buffer.byteLength(JSON.stringify(metadata), "utf8");

  if (size > MAX_DOCUMENT_METADATA_BYTES) {
    throw new ApiError(
      422,
      "DOC_METADATA_INVALID",
      "Metadata kategori tidak valid.",
    );
  }

  return metadata;
}

export function assertDocumentVersionLimit(versionCount: number): void {
  if (versionCount >= MAX_DOCUMENT_VERSIONS) {
    throw new ApiError(
      422,
      "DOC_VERSION_LIMIT",
      "Maksimal 50 versi per dokumen.",
    );
  }
}


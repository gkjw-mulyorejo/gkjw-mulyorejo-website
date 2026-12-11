import { z } from "zod";
import { googleDriveUrlSchema } from "@/lib/google-drive";
import { dateSchema } from "@/modules/members/schemas";

export const ADMINISTRATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "VERIFIED",
  "APPROVED",
  "ISSUED",
  "ARCHIVED",
  "REJECTED",
] as const;

export const ADMINISTRATION_PARTICIPANT_ROLES = [
  "SPOUSE",
  "CHILD",
  "PARENT",
  "WITNESS",
  "OTHER",
] as const;

const nullableText = (max: number, message: string) =>
  z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().max(max, message).nullable().optional(),
  );

const optionalUuid = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z.string().uuid("ID tidak valid.").nullable().optional(),
);

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

const typeCodeSchema = z
  .string()
  .trim()
  .min(2, "Kode jenis 2–30 karakter huruf kapital, angka, atau garis bawah.")
  .max(30, "Kode jenis 2–30 karakter huruf kapital, angka, atau garis bawah.")
  .regex(
    /^[A-Z][A-Z0-9_]{1,29}$/,
    "Kode jenis 2–30 karakter huruf kapital, angka, atau garis bawah.",
  );

const nameSchema = (max: number, message: string) =>
  z.string().trim().min(2, message).max(max, message);

const sortOrderSchema = z.coerce
  .number()
  .int("Urutan tampilan harus bilangan bulat.")
  .min(0, "Urutan tampilan 0–999.")
  .max(999, "Urutan tampilan 0–999.");

const reasonSchema = z.preprocess(
  (value) => (value === undefined || value === null ? "" : value),
  z.string().trim().max(300, "Alasan wajib diisi, 10–300 karakter."),
);

const workflowNotesSchema = nullableText(500, "Catatan maksimal 500 karakter.");

export const administrationTypeCreateSchema = z
  .object({
    code: typeCodeSchema,
    name: nameSchema(100, "Nama jenis wajib diisi (2–100 karakter)."),
    description: nullableText(500, "Deskripsi maksimal 500 karakter."),
    requiresNumber: z.boolean().optional().default(true),
    sortOrder: sortOrderSchema.optional().default(0),
  })
  .strict();

export const administrationTypeUpdateSchema = z
  .object({
    code: typeCodeSchema.optional(),
    name: nameSchema(100, "Nama jenis wajib diisi (2–100 karakter).").optional(),
    description: nullableText(500, "Deskripsi maksimal 500 karakter."),
    requiresNumber: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.code !== undefined ||
      value.name !== undefined ||
      value.description !== undefined ||
      value.requiresNumber !== undefined ||
      value.sortOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const administrationTypeListQuerySchema = z
  .object({
    isActive: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
  })
  .strict();

export const administrationRequirementCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Kode persyaratan 2–30 karakter.")
      .max(30, "Kode persyaratan 2–30 karakter."),
    name: nameSchema(150, "Nama persyaratan wajib diisi (2–150 karakter)."),
    description: nullableText(500, "Deskripsi maksimal 500 karakter."),
    isMandatory: z.boolean().optional().default(true),
    requiresDocument: z.boolean().optional().default(false),
    sortOrder: sortOrderSchema.optional().default(0),
  })
  .strict();

export const administrationRequirementUpdateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Kode persyaratan 2–30 karakter.")
      .max(30, "Kode persyaratan 2–30 karakter.")
      .optional(),
    name: nameSchema(
      150,
      "Nama persyaratan wajib diisi (2–150 karakter).",
    ).optional(),
    description: nullableText(500, "Deskripsi maksimal 500 karakter."),
    isMandatory: z.boolean().optional(),
    requiresDocument: z.boolean().optional(),
    isActive: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.code !== undefined ||
      value.name !== undefined ||
      value.description !== undefined ||
      value.isMandatory !== undefined ||
      value.requiresDocument !== undefined ||
      value.isActive !== undefined ||
      value.sortOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const administrationListQuerySchema = z
  .object({
    typeId: z.string().uuid("ID jenis tidak valid.").optional(),
    status: z
      .enum(ADMINISTRATION_STATUSES, { message: "Status administrasi tidak valid." })
      .optional(),
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),
    memberId: z.string().uuid("ID anggota tidak valid.").optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    isHistorical: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z
      .enum(["eventDate", "recordedDate", "createdAt"], {
        message: "Pengurutan tidak didukung.",
      })
      .default("recordedDate"),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "Rentang tanggal tidak valid.",
    path: ["to"],
  });

export const administrationCreateSchema = z
  .object({
    typeId: z.string().uuid("Jenis administrasi wajib dipilih."),
    subjectMemberId: optionalUuid,
    subjectName: nullableText(100, "Nama subjek wajib diisi (2–100 karakter)."),
    eventDate: dateSchema,
    recordedDate: dateSchema.optional(),
    notes: nullableText(1000, "Catatan maksimal 1.000 karakter."),
  })
  .strict();

export const administrationUpdateSchema = z
  .object({
    typeId: z.string().uuid("ID jenis tidak valid.").optional(),
    subjectMemberId: optionalUuid,
    subjectName: nullableText(100, "Nama subjek wajib diisi (2–100 karakter)."),
    eventDate: dateSchema.optional(),
    recordedDate: dateSchema.optional(),
    notes: nullableText(1000, "Catatan maksimal 1.000 karakter."),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.typeId !== undefined ||
      value.subjectMemberId !== undefined ||
      value.subjectName !== undefined ||
      value.eventDate !== undefined ||
      value.recordedDate !== undefined ||
      value.notes !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const administrationParticipantCreateSchema = z
  .object({
    memberId: optionalUuid,
    name: nullableText(100, "Nama peserta wajib diisi (2–100 karakter)."),
    role: z.enum(ADMINISTRATION_PARTICIPANT_ROLES, {
      message: "Peran peserta wajib dipilih.",
    }),
    notes: nullableText(300, "Catatan peserta maksimal 300 karakter."),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationRequirementUpdateCompletionSchema = z
  .object({
    isCompleted: z.boolean(),
    documentId: optionalUuid,
    notes: nullableText(300, "Catatan maksimal 300 karakter."),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationWorkflowNotesSchema = z
  .object({
    notes: workflowNotesSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationSubmitSchema = administrationWorkflowNotesSchema;

export const administrationRejectSchema = z
  .object({
    reason: reasonSchema,
    notes: workflowNotesSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationReopenSchema = z
  .object({
    reason: reasonSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationIssueSchema = z
  .object({
    issuedAt: z
      .string()
      .datetime({
        offset: true,
        message: "issuedAt harus berupa tanggal ISO 8601 dengan zona waktu.",
      })
      .optional(),
    notes: workflowNotesSchema,
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationArchiveSchema = administrationWorkflowNotesSchema;

export const administrationDocumentFormSchema = z
  .object({
    requirementId: optionalUuid,
    documentNumber: nullableText(50, "Nomor dokumen maksimal 50 karakter."),
    driveUrl: googleDriveUrlSchema,
    notes: nullableText(300, "Catatan maksimal 300 karakter."),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const administrationHistoricalCreateSchema = z
  .object({
    typeId: z.string().uuid("Jenis administrasi wajib dipilih."),
    subjectMemberId: optionalUuid,
    subjectName: nullableText(100, "Nama subjek wajib diisi (2–100 karakter)."),
    eventDate: dateSchema,
    recordedDate: dateSchema.optional(),
    administrationNumber: nullableText(
      50,
      "Nomor administrasi maksimal 50 karakter.",
    ),
    notes: nullableText(1000, "Catatan maksimal 1.000 karakter."),
  })
  .strict();

export const deathConfirmationCreateSchema = z
  .object({
    memberId: z.string().uuid("Anggota wajib dipilih."),
    deathDate: dateSchema,
    confirmedByName: nameSchema(
      100,
      "Nama pengonfirmasi wajib diisi (2–100 karakter).",
    ),
    confirmedByRelation: nullableText(
      100,
      "Hubungan pengonfirmasi maksimal 100 karakter.",
    ),
    administrationId: optionalUuid,
    notes: nullableText(500, "Catatan maksimal 500 karakter."),
    confirm: z.boolean().refine((value) => value === true, {
      message: "Centang konfirmasi sebelum melanjutkan.",
    }),
  })
  .strict();

export type AdministrationTypeCreateInput = z.infer<
  typeof administrationTypeCreateSchema
>;
export type AdministrationTypeUpdateInput = z.infer<
  typeof administrationTypeUpdateSchema
>;
export type AdministrationRequirementCreateInput = z.infer<
  typeof administrationRequirementCreateSchema
>;
export type AdministrationRequirementUpdateInput = z.infer<
  typeof administrationRequirementUpdateSchema
>;
export type AdministrationListQuery = z.infer<
  typeof administrationListQuerySchema
>;
export type AdministrationCreateInput = z.infer<
  typeof administrationCreateSchema
>;
export type AdministrationUpdateInput = z.infer<
  typeof administrationUpdateSchema
>;
export type AdministrationParticipantCreateInput = z.infer<
  typeof administrationParticipantCreateSchema
>;
export type AdministrationRequirementCompletionInput = z.infer<
  typeof administrationRequirementUpdateCompletionSchema
>;
export type AdministrationWorkflowNotesInput = z.infer<
  typeof administrationWorkflowNotesSchema
>;
export type AdministrationRejectInput = z.infer<
  typeof administrationRejectSchema
>;
export type AdministrationReopenInput = z.infer<
  typeof administrationReopenSchema
>;
export type AdministrationIssueInput = z.infer<
  typeof administrationIssueSchema
>;
export type AdministrationDocumentFormInput = z.infer<
  typeof administrationDocumentFormSchema
>;
export type AdministrationHistoricalCreateInput = z.infer<
  typeof administrationHistoricalCreateSchema
>;
export type DeathConfirmationCreateInput = z.infer<
  typeof deathConfirmationCreateSchema
>;

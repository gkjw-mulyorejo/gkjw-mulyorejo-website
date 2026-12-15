import { z } from "zod";
import { dateSchema } from "@/modules/members/schemas";

export const CONTACT_STATUSES = [
  "NEW",
  "IN_PROGRESS",
  "RESOLVED",
  "SPAM",
] as const;

export const CONTACT_REPLY_STATUSES = ["QUEUED", "SENT", "FAILED"] as const;

export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export type ContactReplyStatus = (typeof CONTACT_REPLY_STATUSES)[number];

export const CONTACT_STATUS_TRANSITIONS: Record<
  ContactStatus,
  readonly ContactStatus[]
> = {
  NEW: ["IN_PROGRESS", "RESOLVED", "SPAM"],
  IN_PROGRESS: ["RESOLVED", "SPAM"],
  RESOLVED: ["IN_PROGRESS", "SPAM"],
  SPAM: ["NEW"],
};

export function isContactTransitionAllowed(
  from: ContactStatus,
  to: ContactStatus,
): boolean {
  return from === to || CONTACT_STATUS_TRANSITIONS[from].includes(to);
}

const contactStatusSchema = z.enum(CONTACT_STATUSES, {
  message: "Status tidak valid.",
});

const nameSchema = z
  .string()
  .trim()
  .min(2, "Nama wajib diisi (2–100 karakter).")
  .max(100, "Nama wajib diisi (2–100 karakter).");

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120, "Email tidak valid.")
  .email("Email tidak valid.");

const subjectSchema = z
  .string()
  .trim()
  .min(5, "Subjek wajib diisi (5–150 karakter).")
  .max(150, "Subjek wajib diisi (5–150 karakter).");

const messageSchema = z
  .string()
  .trim()
  .min(20, "Pesan wajib diisi (20–2.000 karakter).")
  .max(2000, "Pesan wajib diisi (20–2.000 karakter).");

const replyBodySchema = z
  .string()
  .trim()
  .min(20, "Balasan wajib diisi (20–2.000 karakter).")
  .max(10_000, "Balasan wajib diisi (20–2.000 karakter).");

export const contactPublicInputSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    subject: subjectSchema,
    message: messageSchema,
    consent: z.boolean().default(false),
    website: z.string().max(200).optional().default(""),
  })
  .strict();

const multiStatusSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === "") return undefined;
    const values = Array.isArray(value) ? value : String(value).split(",");
    return values.map((item) => item.trim()).filter(Boolean);
  },
  z
    .array(contactStatusSchema)
    .min(1, "Status tidak valid.")
    .max(CONTACT_STATUSES.length, "Status tidak valid.")
    .optional(),
);

export const contactListQuerySchema = z
  .object({
    status: multiStatusSchema,
    dateFrom: dateSchema.optional(),
    dateTo: dateSchema.optional(),
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),
    sort: z.enum(["createdAt", "updatedAt"]).default("createdAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine(
    (value) => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo,
    { message: "Rentang tanggal tidak valid.", path: ["dateTo"] },
  );

export const contactStatusUpdateSchema = z
  .object({
    status: contactStatusSchema,
    reason: z
      .string()
      .trim()
      .min(5, "Alasan spam wajib diisi (5–300 karakter).")
      .max(300, "Alasan spam wajib diisi (5–300 karakter).")
      .optional(),
    note: z
      .string()
      .trim()
      .max(300, "Catatan maksimal 300 karakter.")
      .optional(),
    expectedUpdatedAt: z
      .string()
      .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." })
      .optional(),
  })
  .strict();

export const contactReplyCreateSchema = z
  .object({
    body: replyBodySchema,
  })
  .strict();

export const contactDeleteSchema = z
  .object({
    confirmText: z.string().trim().min(1).max(10),
  })
  .strict();

export type ContactPublicInput = z.infer<typeof contactPublicInputSchema>;
export type ContactListQuery = z.infer<typeof contactListQuerySchema>;
export type ContactStatusUpdateInput = z.infer<
  typeof contactStatusUpdateSchema
>;
export type ContactReplyCreateInput = z.infer<
  typeof contactReplyCreateSchema
>;
export type ContactDeleteInput = z.infer<typeof contactDeleteSchema>;

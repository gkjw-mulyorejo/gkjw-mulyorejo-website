import { z } from "zod";
import {
  REPORT_FORMATS,
  REPORT_FREQUENCIES,
  REPORT_RUN_STATUSES,
  REPORT_TYPES,
} from "./constants";

const reportTypeSchema = z.enum(REPORT_TYPES);
const reportFormatSchema = z.enum(REPORT_FORMATS);
const filtersSchema = z.record(z.string(), z.unknown()).default({});
const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD.");
const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Waktu tidak valid.");

const pageSchema = z.coerce.number().int().min(1).max(10_000).optional();
const limitSchema = z.coerce.number().int().min(1).max(100).optional();
const booleanQuery = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean().optional());

export const reportPreviewSchema = z
  .object({
    reportType: reportTypeSchema,
    filters: filtersSchema,
  })
  .strict();

export const reportExportSchema = z
  .object({
    reportType: reportTypeSchema,
    format: reportFormatSchema,
    filters: filtersSchema,
  })
  .strict();

export const reportRunListQuerySchema = z
  .object({
    reportType: reportTypeSchema.optional(),
    status: z.enum(REPORT_RUN_STATUSES).optional(),
    format: reportFormatSchema.optional(),
    dateFrom: dateOnlySchema.optional(),
    dateTo: dateOnlySchema.optional(),
    page: pageSchema,
    limit: limitSchema,
  })
  .strict();

export const reportScheduleListQuerySchema = z
  .object({
    reportType: reportTypeSchema.optional(),
    isActive: booleanQuery,
    page: pageSchema,
    limit: limitSchema,
  })
  .strict();

export const reportScheduleCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Nama laporan wajib diisi (3–100 karakter).")
      .max(100, "Nama laporan wajib diisi (3–100 karakter)."),
    reportType: reportTypeSchema,
    format: reportFormatSchema,
    filters: filtersSchema,
    frequency: z.enum(REPORT_FREQUENCIES),
    dayOfWeek: z.coerce
      .number()
      .int("Hari tidak valid.")
      .min(0, "Hari tidak valid.")
      .max(6, "Hari tidak valid.")
      .nullable()
      .optional(),
    dayOfMonth: z.coerce
      .number()
      .int("Tanggal harus 1–28.")
      .min(1, "Tanggal harus 1–28.")
      .max(28, "Tanggal harus 1–28.")
      .nullable()
      .optional(),
    timeOfDay: timeOfDaySchema.default("06:00"),
    isActive: z.boolean().optional(),
  })
  .strict();

export const reportScheduleUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Nama laporan wajib diisi (3–100 karakter).")
      .max(100, "Nama laporan wajib diisi (3–100 karakter).")
      .optional(),
    format: reportFormatSchema.optional(),
    filters: filtersSchema.optional(),
    frequency: z.enum(REPORT_FREQUENCIES).optional(),
    dayOfWeek: z.coerce
      .number()
      .int("Hari tidak valid.")
      .min(0, "Hari tidak valid.")
      .max(6, "Hari tidak valid.")
      .nullable()
      .optional(),
    dayOfMonth: z.coerce
      .number()
      .int("Tanggal harus 1–28.")
      .min(1, "Tanggal harus 1–28.")
      .max(28, "Tanggal harus 1–28.")
      .nullable()
      .optional(),
    timeOfDay: timeOfDaySchema.optional(),
    isActive: z.boolean().optional(),
    expectedUpdatedAt: z.string().datetime({
      message: "expectedUpdatedAt harus berupa tanggal ISO 8601.",
    }),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.format !== undefined ||
      value.filters !== undefined ||
      value.frequency !== undefined ||
      value.dayOfWeek !== undefined ||
      value.dayOfMonth !== undefined ||
      value.timeOfDay !== undefined ||
      value.isActive !== undefined,
    { message: "Tidak ada perubahan jadwal." },
  );

export type ReportPreviewInput = z.infer<typeof reportPreviewSchema>;
export type ReportExportInput = z.infer<typeof reportExportSchema>;
export type ReportRunListQuery = z.infer<typeof reportRunListQuerySchema>;
export type ReportScheduleListQuery = z.infer<
  typeof reportScheduleListQuerySchema
>;
export type ReportScheduleCreateInput = z.infer<
  typeof reportScheduleCreateSchema
>;
export type ReportScheduleUpdateInput = z.infer<
  typeof reportScheduleUpdateSchema
>;

import { z } from "zod";
import { MAX_ERROR_PAYLOAD_BYTES, MONITORING_SEVERITIES } from "./constants";

const optionalNullableText = (max: number) =>
  z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? null : value,
    z.string().trim().max(max).nullable(),
  );

const nullableErrorCode = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined ? null : value,
  z
    .string()
    .trim()
    .regex(/^[A-Z][A-Z0-9_]{2,79}$/, "Kode error tidak valid.")
    .nullable(),
);

const isoDateTime = z
  .string()
  .trim()
  .min(1, "Waktu kejadian wajib diisi.")
  .max(64, "Waktu kejadian tidak valid.")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Waktu kejadian tidak valid.");

export const monitoringIngestSchema = z.object({
  environment: z.string().trim().min(1).max(40),
  occurredAt: isoDateTime,
  errorCode: nullableErrorCode.optional().default(null),
  message: z
    .string()
    .trim()
    .min(1, "Pesan error wajib diisi.")
    .max(MAX_ERROR_PAYLOAD_BYTES, "Pesan error terlalu panjang."),
  module: optionalNullableText(40).optional().default(null),
  severity: z.enum(MONITORING_SEVERITIES).nullable().optional(),
  stackTrace: z.string().nullable().optional(),
  requestId: optionalNullableText(100).optional().default(null),
  actorLabel: optionalNullableText(1_000).optional().default(null),
  context: z.record(z.string(), z.unknown()).nullable().optional(),
});

const dateFilterSchema = z.string().trim().max(64).optional();

const filterShape = {
  dateFrom: dateFilterSchema,
  dateTo: dateFilterSchema,
  severity: z.enum(MONITORING_SEVERITIES).optional(),
  module: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,39}$/, "Modul tidak valid.")
    .optional(),
  errorCode: z
    .string()
    .trim()
    .regex(/^[A-Z][A-Z0-9_]{2,79}$/, "Kode error tidak valid.")
    .optional(),
  fingerprint: z
    .string()
    .trim()
    .regex(/^(?:[a-f0-9]{12}|[a-f0-9]{64})$/i, "Fingerprint tidak valid.")
    .transform((value) => value.toLowerCase())
    .optional(),
  requestId: z.string().trim().max(100, "Request ID terlalu panjang.").optional(),
  q: z.string().trim().max(100, "Pencarian maksimal 100 karakter.").optional(),
};

export const monitoringSummaryQuerySchema = z
  .object({
    dateFrom: dateFilterSchema,
    dateTo: dateFilterSchema,
  })
  .strict();

export const monitoringListQuerySchema = z
  .object({
    ...filterShape,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const monitoringExportQuerySchema = z
  .object({
    ...filterShape,
    format: z
      .enum(["CSV", "XLSX", "csv", "xlsx"])
      .transform((value) => value.toUpperCase() as "CSV" | "XLSX"),
  })
  .strict();

export type MonitoringIngestInput = z.infer<typeof monitoringIngestSchema>;
export type MonitoringSummaryQuery = z.infer<typeof monitoringSummaryQuerySchema>;
export type MonitoringListQuery = z.infer<typeof monitoringListQuerySchema>;
export type MonitoringExportQuery = z.infer<typeof monitoringExportQuerySchema>;

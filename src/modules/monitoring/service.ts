import ExcelJS from "exceljs";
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
import { requirePermission } from "@/modules/auth/session";
import type { AuthSession } from "@/modules/auth/types";
import { recordAudit, recordAuditBestEffort } from "@/modules/audit-log/service";
import { dispatchNotification } from "@/modules/notifications/dispatch";
import {
  DEFAULT_ERROR_CODE,
  ERROR_RETENTION_DAYS,
  MAX_EXPORT_ROWS,
  MAX_GROUPS_PER_QUERY,
  MAX_DATE_RANGE_MS,
  REPEATED_ERROR_THRESHOLD,
  REPEATED_ERROR_WINDOW_MS,
  UNKNOWN_MODULE,
  type MonitoringSeverity,
} from "./constants";
import type {
  MonitoringExportQuery,
  MonitoringIngestInput,
  MonitoringListQuery,
  MonitoringSummaryQuery,
} from "./schemas";
import {
  createFingerprint,
  normalizeErrorCode,
  normalizeModule,
  sanitizeActorLabel,
  sanitizeContext,
  sanitizeMessage,
  sanitizeRequestId,
  sanitizeStackTrace,
} from "./sanitize";
import {
  shortFingerprint,
  toErrorDetail,
  toErrorGroup,
  toErrorOccurrence,
} from "./serializers";

const READ_LIMIT = 120;
const DETAIL_LIMIT = 60;
const EXPORT_LIMIT = 5;
const INGEST_LIMIT = 600;
const OCCURRED_AT_MAX_SKEW_MS = 5 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MonitoringFilter = Pick<
  MonitoringListQuery,
  | "dateFrom"
  | "dateTo"
  | "severity"
  | "module"
  | "errorCode"
  | "fingerprint"
  | "requestId"
  | "q"
>;

type MonitoringDateRange = {
  from: Date;
  to: Date;
};

type RawGroupRow = {
  fingerprint: string;
  occurrenceCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  severity: MonitoringSeverity;
  errorCode: string;
  module: string;
  sampleMessage: string;
  sampleId: string;
};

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
  const key = `monitoring:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan monitoring. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

export async function enforceMonitoringIngestRateLimit(
  token: string,
): Promise<void> {
  const key = `monitoring:ingest:${hashValue(token)}`;
  const state = await getRateLimit(key, INGEST_LIMIT);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak kiriman error. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return false;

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

function parseDateBoundary(value: string, endOfDay: boolean): Date | null {
  const trimmed = value.trim();

  if (isDateOnly(trimmed)) {
    if (!isValidDateOnly(trimmed)) {
      return null;
    }

    return new Date(
      `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+07:00`,
    );
  }

  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const parsed = new Date(hasTimeZone ? trimmed : `${trimmed}+07:00`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveMonitoringDateRange(
  input: { dateFrom?: string; dateTo?: string },
  now = new Date(),
): MonitoringDateRange {
  let from: Date | null = null;
  let to: Date | null = null;

  if (!input.dateFrom && !input.dateTo) {
    return { from: new Date(now.getTime() - DAY_MS), to: now };
  }

  if (input.dateTo) {
    to = parseDateBoundary(input.dateTo, true);
  } else {
    to = now;
  }

  if (!to || Number.isNaN(to.getTime())) {
    throw new ApiError(
      422,
      "MONITORING_FILTER_INVALID",
      "Filter tanggal monitoring tidak valid.",
    );
  }

  if (!from && input.dateFrom) {
    from = parseDateBoundary(input.dateFrom, false);
  }

  if (!from && input.dateTo) {
    from = isDateOnly(input.dateTo)
      ? parseDateBoundary(input.dateTo, false)
      : new Date(to.getTime() - DAY_MS);
  }

  if (!from || !to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new ApiError(
      422,
      "MONITORING_FILTER_INVALID",
      "Filter tanggal monitoring tidak valid.",
    );
  }

  if (from.getTime() > to.getTime()) {
    throw new ApiError(
      422,
      "MONITORING_FILTER_INVALID",
      "Rentang tanggal monitoring tidak valid.",
    );
  }

  if (to.getTime() - from.getTime() > MAX_DATE_RANGE_MS) {
    throw new ApiError(
      422,
      "MONITORING_RANGE_INVALID",
      "Rentang monitoring maksimal tujuh hari.",
    );
  }

  return { from, to };
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function buildErrorWhere(
  range: MonitoringDateRange,
  query: Partial<MonitoringFilter>,
): Prisma.SystemErrorLogWhereInput {
  const where: Prisma.SystemErrorLogWhereInput = {
    occurredAt: { gte: range.from, lte: range.to },
  };

  if (query.severity) where.severity = query.severity;
  if (query.module) where.module = query.module;
  if (query.errorCode) where.errorCode = query.errorCode;
  if (query.requestId) where.requestId = query.requestId;

  if (query.fingerprint) {
    where.fingerprint =
      query.fingerprint.length === 64
        ? query.fingerprint
        : { startsWith: query.fingerprint };
  }

  if (query.q) {
    where.message = {
      contains: escapeLikePattern(query.q),
      mode: "insensitive",
    };
  }

  return where;
}

function buildRawFilterSql(
  range: MonitoringDateRange,
  query: Partial<MonitoringFilter>,
): Prisma.Sql {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`occurred_at >= ${range.from.toISOString()}::timestamptz AND occurred_at <= ${range.to.toISOString()}::timestamptz`,
  ];

  if (query.severity) {
    conditions.push(Prisma.sql`severity = ${query.severity}`);
  }
  if (query.module) {
    conditions.push(Prisma.sql`module = ${query.module}`);
  }
  if (query.errorCode) {
    conditions.push(Prisma.sql`error_code = ${query.errorCode}`);
  }
  if (query.requestId) {
    conditions.push(Prisma.sql`request_id = ${query.requestId}`);
  }
  if (query.fingerprint) {
    conditions.push(
      query.fingerprint.length === 64
        ? Prisma.sql`fingerprint = ${query.fingerprint}`
        : Prisma.sql`fingerprint LIKE ${`${query.fingerprint}%`}`,
    );
  }
  if (query.q) {
    conditions.push(
      Prisma.sql`message ILIKE ${`%${escapeLikePattern(query.q)}%`}`,
    );
  }

  return Prisma.join(conditions, " AND ");
}

async function queryGroupRows(
  range: MonitoringDateRange,
  query: Partial<MonitoringFilter>,
  pagination: { take: number; skip: number },
  orderBy: "lastSeen" | "count",
): Promise<RawGroupRow[]> {
  const whereSql = buildRawFilterSql(range, query);
  const orderSql =
    orderBy === "count"
      ? Prisma.sql`"occurrenceCount" DESC, "lastSeenAt" DESC, fingerprint ASC`
      : Prisma.sql`"lastSeenAt" DESC, fingerprint ASC`;

  return prisma.$queryRaw<RawGroupRow[]>(
    Prisma.sql`
      SELECT
        fingerprint,
        count(*)::int AS "occurrenceCount",
        min(occurred_at) AS "firstSeenAt",
        max(occurred_at) AS "lastSeenAt",
        max(severity) AS severity,
        (array_agg(error_code ORDER BY occurred_at DESC, id DESC))[1] AS "errorCode",
        (array_agg(module ORDER BY occurred_at DESC, id DESC))[1] AS module,
        (array_agg(message ORDER BY occurred_at DESC, id DESC))[1] AS "sampleMessage",
        (array_agg(id ORDER BY occurred_at DESC, id DESC))[1] AS "sampleId"
      FROM system_error_logs
      WHERE ${whereSql}
      GROUP BY fingerprint
      ORDER BY ${orderSql}
      LIMIT ${Math.min(pagination.take, MAX_GROUPS_PER_QUERY)}
      OFFSET ${pagination.skip}
    `,
  );
}

async function countGroupRows(
  range: MonitoringDateRange,
  query: Partial<MonitoringFilter>,
): Promise<number> {
  const whereSql = buildRawFilterSql(range, query);
  const rows = await prisma.$queryRaw<Array<{ total: number }>>(
    Prisma.sql`
      SELECT count(*)::int AS total
      FROM (
        SELECT fingerprint
        FROM system_error_logs
        WHERE ${whereSql}
        GROUP BY fingerprint
      ) grouped
    `,
  );

  return Number(rows[0]?.total ?? 0);
}

export async function ingestMonitoringError(
  input: MonitoringIngestInput,
  now = new Date(),
): Promise<{ accepted: true; id: string } | { accepted: false }> {
  if (input.environment !== "production") {
    return { accepted: false };
  }

  const occurredAt = new Date(input.occurredAt);

  if (
    Number.isNaN(occurredAt.getTime()) ||
    occurredAt.getTime() < now.getTime() - OCCURRED_AT_MAX_SKEW_MS ||
    occurredAt.getTime() > now.getTime() + OCCURRED_AT_MAX_SKEW_MS
  ) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Waktu kejadian di luar batas 5 menit dari waktu server.",
    );
  }

  const rawContext =
    input.context && !Array.isArray(input.context) ? input.context : undefined;
  const contextModule =
    typeof rawContext?.module === "string" ? rawContext.module : null;
  let moduleName = normalizeModule(input.module);

  if (moduleName === UNKNOWN_MODULE) {
    moduleName = normalizeModule(contextModule);
  }
  const errorCode = input.errorCode
    ? normalizeErrorCode(input.errorCode)
    : DEFAULT_ERROR_CODE;
  const message = sanitizeMessage(input.message);
  const { stackTrace, stackTruncated } = sanitizeStackTrace(input.stackTrace);
  const context = sanitizeContext(rawContext);
  const actorLabel = sanitizeActorLabel(input.actorLabel);
  const requestId = sanitizeRequestId(input.requestId);
  const severity = input.severity === "FATAL" ? "FATAL" : "ERROR";
  const fingerprint = createFingerprint({
    module: moduleName || UNKNOWN_MODULE,
    errorCode,
    message,
    stackTrace,
  });

  const created = await prisma.systemErrorLog.create({
    data: {
      fingerprint,
      errorCode,
      message,
      module: moduleName,
      environment: "production",
      severity,
      stackTrace,
      stackTruncated,
      requestId,
      actorLabel,
      context: context as Prisma.InputJsonValue,
      occurredAt,
    },
    select: { id: true },
  });

  return { accepted: true, id: created.id };
}

function floorToWibHour(date: Date): Date {
  const wall = new Date(date.getTime() + WIB_OFFSET_MS);

  return new Date(
    Date.UTC(
      wall.getUTCFullYear(),
      wall.getUTCMonth(),
      wall.getUTCDate(),
      wall.getUTCHours(),
    ),
  );
}

function floorToWibDay(date: Date): Date {
  const wall = new Date(date.getTime() + WIB_OFFSET_MS);

  return new Date(
    Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()),
  );
}

function formatWibHourBucket(date: Date): string {
  return `${date.toISOString().slice(0, 13)}:00:00+07:00`;
}

function formatWibDayBucket(date: Date): string {
  return `${date.toISOString().slice(0, 10)}T00:00:00+07:00`;
}

async function loadHourlyCounts(range: MonitoringDateRange) {
  return prisma.$queryRaw<Array<{ bucket: string; count: number }>>(
    Prisma.sql`
      SELECT
        to_char(
          date_trunc('hour', occurred_at AT TIME ZONE 'Asia/Jakarta'),
          'YYYY-MM-DD"T"HH24'
        ) AS bucket,
        count(*)::int AS count
      FROM system_error_logs
      WHERE occurred_at >= ${range.from.toISOString()}::timestamptz
        AND occurred_at <= ${range.to.toISOString()}::timestamptz
      GROUP BY 1
    `,
  );
}

async function loadDailyCounts(range: MonitoringDateRange) {
  return prisma.$queryRaw<Array<{ bucket: string; count: number }>>(
    Prisma.sql`
      SELECT
        to_char(
          date_trunc('day', occurred_at AT TIME ZONE 'Asia/Jakarta'),
          'YYYY-MM-DD'
        ) AS bucket,
        count(*)::int AS count
      FROM system_error_logs
      WHERE occurred_at >= ${range.from.toISOString()}::timestamptz
        AND occurred_at <= ${range.to.toISOString()}::timestamptz
      GROUP BY 1
    `,
  );
}

function buildBucketSeries(
  range: MonitoringDateRange,
  bucketRows: Array<{ bucket: string; count: number }>,
) {
  const counts = new Map(
    bucketRows.map((row) => [row.bucket, Number(row.count)]),
  );
  const useHourly = range.to.getTime() - range.from.getTime() <= DAY_MS;

  if (useHourly) {
    const end = floorToWibHour(range.to);

    return Array.from({ length: 24 }, (_, index) => {
      const bucket = new Date(end.getTime() - (23 - index) * HOUR_MS);
      const key = bucket.toISOString().slice(0, 13);

      return {
        hour: formatWibHourBucket(bucket),
        count: counts.get(key) ?? 0,
      };
    });
  }

  const endDay = floorToWibDay(range.to);
  const startDay = floorToWibDay(range.from);
  const boundedStart = new Date(
    Math.max(startDay.getTime(), endDay.getTime() - 6 * DAY_MS),
  );
  const series: Array<{ hour: string; count: number }> = [];

  for (
    let time = boundedStart.getTime();
    time <= endDay.getTime();
    time += DAY_MS
  ) {
    const bucket = new Date(time);
    const key = bucket.toISOString().slice(0, 10);
    series.push({
      hour: formatWibDayBucket(bucket),
      count: counts.get(key) ?? 0,
    });
  }

  return series;
}

export async function getMonitoringSummary(
  actor: AuthSession,
  query: MonitoringSummaryQuery,
  now = new Date(),
) {
  requirePermission(actor, "monitoring.read");
  await enforceActorRateLimit(actor, "summary", READ_LIMIT, 60);

  const range = resolveMonitoringDateRange(query, now);
  const useHourly = range.to.getTime() - range.from.getTime() <= DAY_MS;
  const fromIso = range.from.toISOString();
  const toIso = range.to.toISOString();
  const whereSql = Prisma.sql`occurred_at >= ${fromIso}::timestamptz AND occurred_at <= ${toIso}::timestamptz`;

  const [summaryRows, topRows, bucketRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        totalErrors: number;
        fatalErrors: number;
        affectedModules: number;
        groupCount: number;
      }>
    >(
      Prisma.sql`
        SELECT
          count(*)::int AS "totalErrors",
          count(*) FILTER (WHERE severity = 'FATAL')::int AS "fatalErrors",
          count(DISTINCT module)::int AS "affectedModules",
          count(DISTINCT fingerprint)::int AS "groupCount"
        FROM system_error_logs
        WHERE ${whereSql}
      `,
    ),
    queryGroupRows(range, {}, { take: 5, skip: 0 }, "count"),
    useHourly
      ? loadHourlyCounts(range)
      : loadDailyCounts(range),
  ]);

  const totals = summaryRows[0];

  return {
    totalErrors: Number(totals?.totalErrors ?? 0),
    fatalErrors: Number(totals?.fatalErrors ?? 0),
    affectedModules: Number(totals?.affectedModules ?? 0),
    groupCount: Number(totals?.groupCount ?? 0),
    topGroups: topRows.map((row) => ({
      fingerprint: shortFingerprint(row.fingerprint),
      module: row.module,
      errorCode: row.errorCode,
      occurrenceCount: row.occurrenceCount,
      lastSeenAt: row.lastSeenAt.toISOString(),
    })),
    hourly: buildBucketSeries(range, bucketRows),
  };
}

export async function listMonitoringErrorGroups(
  actor: AuthSession,
  query: MonitoringListQuery,
) {
  requirePermission(actor, "monitoring.read");
  await enforceActorRateLimit(actor, "groups", READ_LIMIT, 60);

  const range = resolveMonitoringDateRange(query);
  const pagination = getPagination(query);
  const [rows, total] = await Promise.all([
    queryGroupRows(range, query, pagination, "lastSeen"),
    countGroupRows(range, query),
  ]);

  return {
    data: rows.map(toErrorGroup),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function listMonitoringErrors(
  actor: AuthSession,
  query: MonitoringListQuery,
) {
  requirePermission(actor, "monitoring.read");
  await enforceActorRateLimit(actor, "errors", READ_LIMIT, 60);

  const range = resolveMonitoringDateRange(query);
  const pagination = getPagination(query);
  const where = buildErrorWhere(range, query);
  const [rows, total] = await Promise.all([
    prisma.systemErrorLog.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        occurredAt: true,
        severity: true,
        module: true,
        errorCode: true,
        message: true,
        requestId: true,
        fingerprint: true,
        stackTrace: true,
      },
    }),
    prisma.systemErrorLog.count({ where }),
  ]);

  return {
    data: rows.map(toErrorOccurrence),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getMonitoringErrorDetail(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "monitoring.read");
  await enforceActorRateLimit(actor, "detail", DETAIL_LIMIT, 60);

  if (!UUID_PATTERN.test(id)) {
    throw new ApiError(
      404,
      "MONITORING_ERROR_NOT_FOUND",
      "Error tidak ditemukan.",
    );
  }

  const item = await prisma.systemErrorLog.findUnique({ where: { id } });

  if (!item) {
    throw new ApiError(
      404,
      "MONITORING_ERROR_NOT_FOUND",
      "Error tidak ditemukan.",
    );
  }

  const canViewDetail = actor.user.permissions.includes(
    "monitoring.detail.read",
  );

  if (canViewDetail && item.stackTrace) {
    await recordAuditBestEffort({
      requestId: requestId ?? null,
      actor: actorContext(actor),
      action: "MONITORING_DETAIL_VIEWED",
      module: "monitoring",
      entityType: "system_error_log",
      entityId: item.id,
      description: "Melihat stack trace error sistem",
      metadata: { fingerprint: item.fingerprint },
    });
  }

  return toErrorDetail(
    {
      id: item.id,
      occurredAt: item.occurredAt,
      severity: item.severity,
      module: item.module,
      errorCode: item.errorCode,
      message: item.message,
      requestId: item.requestId,
      fingerprint: item.fingerprint,
      actorLabel: item.actorLabel,
      environment: item.environment,
      context: item.context,
      stackTrace: item.stackTrace,
      stackTruncated: item.stackTruncated,
    },
    canViewDetail,
  );
}

type ExportRow = {
  occurredAt: Date;
  fingerprint: string;
  severity: string;
  module: string;
  errorCode: string;
  message: string;
  requestId: string | null;
};

function safeSpreadsheetCell(value: string | null | undefined): string {
  const text = value ?? "";

  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }

  return text;
}

function csvCell(value: string | null | undefined): string {
  return `"${safeSpreadsheetCell(value).replace(/"/g, '""')}"`;
}

const EXPORT_HEADERS = [
  "waktu",
  "fingerprint",
  "severity",
  "module",
  "error_code",
  "pesan",
  "request_id",
] as const;

function exportRowValues(row: ExportRow): string[] {
  return [
    row.occurredAt.toISOString(),
    shortFingerprint(row.fingerprint),
    row.severity,
    row.module,
    row.errorCode,
    row.message,
    row.requestId ?? "",
  ];
}

function buildExportCsv(rows: ExportRow[]): Buffer {
  const lines = [
    EXPORT_HEADERS.map(csvCell).join(","),
    ...rows.map((row) => exportRowValues(row).map(csvCell).join(",")),
  ];

  return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
}

async function buildExportXlsx(rows: ExportRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Monitoring Errors");

  sheet.columns = [
    { header: "waktu", key: "occurredAt", width: 26 },
    { header: "fingerprint", key: "fingerprint", width: 16 },
    { header: "severity", key: "severity", width: 10 },
    { header: "module", key: "module", width: 20 },
    { header: "error_code", key: "errorCode", width: 30 },
    { header: "pesan", key: "message", width: 60 },
    { header: "request_id", key: "requestId", width: 30 },
  ];

  for (const row of rows) {
    const values = exportRowValues(row);
    sheet.addRow(
      Object.fromEntries(
        sheet.columns.map((column, index) => [
          column.key,
          safeSpreadsheetCell(values[index]),
        ]),
      ),
    );
  }

  const buffer = await workbook.xlsx.writeBuffer();

  return Buffer.from(buffer);
}

function exportFilename(
  format: "CSV" | "XLSX",
  now = new Date(),
): string {
  const wall = new Date(now.getTime() + WIB_OFFSET_MS);
  const stamp = wall.toISOString().slice(0, 16).replace(/[-:T]/g, "");

  return `monitoring-errors-${stamp.slice(0, 8)}-${stamp.slice(8, 12)}.${format.toLowerCase()}`;
}

export async function exportMonitoringErrors(
  actor: AuthSession,
  query: MonitoringExportQuery,
  requestId?: string | null,
) {
  requirePermission(actor, "monitoring.read");
  await enforceActorRateLimit(actor, "export", EXPORT_LIMIT, 3600);

  const range = resolveMonitoringDateRange(query);
  const where = buildErrorWhere(range, query);
  const total = await prisma.systemErrorLog.count({ where });

  if (total > MAX_EXPORT_ROWS) {
    throw new ApiError(
      422,
      "MONITORING_EXPORT_TOO_LARGE",
      "Export melebihi 10.000 baris. Persempit filter.",
    );
  }

  const rows = await prisma.systemErrorLog.findMany({
    where,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: MAX_EXPORT_ROWS,
    select: {
      occurredAt: true,
      fingerprint: true,
      severity: true,
      module: true,
      errorCode: true,
      message: true,
      requestId: true,
    },
  });
  const format = query.format;
  const buffer =
    format === "CSV" ? buildExportCsv(rows) : await buildExportXlsx(rows);

  await recordAudit({
    requestId: requestId ?? null,
    actor: actorContext(actor),
    action: "MONITORING_EXPORTED",
    module: "monitoring",
    entityType: "system_error_log",
    description: "Export error monitoring",
    metadata: {
      rowCount: rows.length,
      format,
      dateFrom: query.dateFrom ?? null,
      dateTo: query.dateTo ?? null,
    },
  });

  return {
    buffer,
    filename: exportFilename(format),
    contentType:
      format === "CSV"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}

function wibHourDedupeKey(date: Date): string {
  const wall = new Date(date.getTime() + WIB_OFFSET_MS);

  return wall.toISOString().slice(0, 13).replace("T", "-");
}

export async function notifyRepeatedErrors(input?: { now?: Date }) {
  const now = input?.now ?? new Date();
  const windowStart = new Date(now.getTime() - REPEATED_ERROR_WINDOW_MS);
  const rows = await prisma.$queryRaw<
    Array<{
      fingerprint: string;
      occurrenceCount: number;
      module: string;
      errorCode: string;
    }>
  >(
    Prisma.sql`
      SELECT
        fingerprint,
        count(*)::int AS "occurrenceCount",
        (array_agg(module ORDER BY occurred_at DESC, id DESC))[1] AS module,
        (array_agg(error_code ORDER BY occurred_at DESC, id DESC))[1] AS "errorCode"
      FROM system_error_logs
      WHERE occurred_at >= ${windowStart.toISOString()}::timestamptz
        AND occurred_at <= ${now.toISOString()}::timestamptz
      GROUP BY fingerprint
      HAVING count(*) >= ${REPEATED_ERROR_THRESHOLD}
      ORDER BY "occurrenceCount" DESC, fingerprint ASC
      LIMIT 200
    `,
  );
  const hourKey = wibHourDedupeKey(now);
  let notified = 0;
  let deduped = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    const shortFingerprintValue = shortFingerprint(row.fingerprint);
    const action = `Error ${row.module} (${row.errorCode}) fingerprint ${shortFingerprintValue} terjadi ${row.occurrenceCount} kali dalam 1 jam terakhir.`;

    try {
      const result = await dispatchNotification({
        eventType: "SYSTEM_ERROR_REPEATED",
        module: "monitoring",
        entityType: "system_error",
        entityId: null,
        linkUrl: "/cms/monitoring",
        dedupeKey: `error:${row.fingerprint}:${hourKey}`,
        variables: {
          entityName: row.module,
          action,
          link: "/cms/monitoring",
        },
      });

      if (result.skipped) {
        skipped += 1;
      } else if (result.deduped) {
        deduped += 1;
      } else if (result.notificationId) {
        notified += 1;
      }
    } catch (error) {
      failed += 1;
      console.error("Monitoring repeated error notification failed", {
        fingerprint: shortFingerprintValue,
        error,
      });
    }
  }

  return {
    scanned: rows.length,
    notified,
    deduped,
    skipped,
    failed,
  };
}

export async function purgeExpiredErrorLogs(input?: {
  now?: Date;
  batchSize?: number;
  maxBatches?: number;
}) {
  const now = input?.now ?? new Date();
  const cutoff = new Date(
    now.getTime() - ERROR_RETENTION_DAYS * DAY_MS,
  );
  const batchSize = Math.min(
    Math.max(input?.batchSize ?? 5_000, 1),
    5_000,
  );
  const maxBatches = Math.min(
    Math.max(input?.maxBatches ?? 20, 1),
    20,
  );
  let deleted = 0;
  let batches = 0;

  while (batches < maxBatches) {
    const rows = await prisma.systemErrorLog.findMany({
      where: { occurredAt: { lt: cutoff } },
      select: { id: true },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      take: batchSize,
    });

    if (rows.length === 0) {
      break;
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        "SET LOCAL app.monitoring_retention = 'on'",
      );

      return tx.systemErrorLog.deleteMany({
        where: { id: { in: rows.map((row) => row.id) } },
      });
    });

    deleted += result.count;
    batches += 1;

    if (rows.length < batchSize) {
      break;
    }
  }

  if (deleted > 0) {
    console.info("Monitoring retention deleted error logs", {
      deleted,
      batches,
      cutoff: cutoff.toISOString(),
    });
  }

  return {
    cutoff: cutoff.toISOString(),
    deleted,
    batches,
  };
}

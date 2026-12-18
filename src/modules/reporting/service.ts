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
  deletePrivateRaw,
  privateRawDownloadUrl,
  uploadPrivateRaw,
} from "@/lib/cloudinary";
import type { AuthSession } from "@/modules/auth/types";
import { recordAudit, recordAuditBestEffort } from "@/modules/audit-log/service";
import { REPORT_DEFINITIONS, type ReportDefinition } from "./catalog";
import {
  DEFAULT_CHURCH_NAME,
  FILE_RETENTION_DAYS,
  MAX_ACTIVE_SCHEDULES,
  MAX_EXPORT_ROWS,
  MAX_FILE_BYTES,
  MAX_GENERATION_MS,
  MAX_PREVIEW_ROWS,
  REPORT_TYPES,
  RUNNING_STALE_MS,
  RUN_RETENTION_DAYS,
  SIGNED_URL_MINUTES,
  WIB_TIMEZONE,
  type ReportFormat,
  type ReportFrequency,
  type ReportType,
} from "./constants";
import { validateReportFilters } from "./filters";
import {
  buildReportCsv,
  buildReportPdf,
  buildReportXlsx,
  type ReportFileInput,
  type ReportRow,
} from "./formatters";
import { executeReport } from "./queries";
import type {
  ReportExportInput,
  ReportPreviewInput,
  ReportRunListQuery,
  ReportScheduleCreateInput,
  ReportScheduleListQuery,
  ReportScheduleUpdateInput,
} from "./schemas";
import { hasPermission, toReportActor, type ReportActor } from "./scope";
import {
  applySchedulePeriodFilters,
  computeNextRunAt,
  fileExtension,
  formatTimeOfDay,
  hashFilters,
  parseTimeOfDay,
  reportFilename,
  reportStorageKey,
  timeOfDayToDate,
  wibEndOfDay,
  wibStartOfDay,
} from "./utils";

function assertPermission(actor: ReportActor, permission: string): void {
  if (!hasPermission(actor, permission)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Anda tidak memiliki akses untuk tindakan ini.",
    );
  }
}

function assertDomainPermission(
  actor: ReportActor,
  reportType: ReportType,
): void {
  const definition = REPORT_DEFINITIONS[reportType];

  if (!hasPermission(actor, definition.permission)) {
    throw new ApiError(
      403,
      "REPORT_TYPE_FORBIDDEN",
      "Anda tidak memiliki akses ke laporan ini.",
    );
  }
}

function auditActor(actor: ReportActor) {
  return {
    userId: actor.id,
    label: actor.fullName,
    role: actor.roles[0] ?? null,
  };
}

async function enforceRateLimit(
  actor: ReportActor,
  action: string,
  limit: number,
  windowSeconds: number,
  message: string,
): Promise<void> {
  const key = `reporting:${action}:${hashValue(actor.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(429, "RATE_LIMITED", message, undefined, rateLimitHeaders(state));
  }

  await recordRateLimitFailure(key, windowSeconds);
}

function reportTypeDefinition(reportType: ReportType): ReportDefinition {
  const definition = REPORT_DEFINITIONS[reportType];

  if (!definition) {
    throw new ApiError(422, "REPORT_TYPE_INVALID", "Jenis laporan tidak valid.");
  }

  return definition;
}

function allowedTypes(actor: ReportActor): ReportType[] {
  return REPORT_TYPES.filter((type) =>
    hasPermission(actor, REPORT_DEFINITIONS[type].permission),
  );
}

function jsonFilters(filters: Record<string, unknown>): Prisma.InputJsonValue {
  return filters as Prisma.InputJsonObject;
}

function filtersFromJson(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

export function listReportTypes(session: AuthSession) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.read");

  return REPORT_TYPES.filter((type) =>
    hasPermission(actor, REPORT_DEFINITIONS[type].permission),
  ).map((type) => {
    const definition = REPORT_DEFINITIONS[type];
    return {
      code: definition.code,
      name: definition.name,
      description: definition.description,
      formats: [...definition.formats],
      filters: definition.filters.map((filter) => ({ ...filter })),
      permission: definition.permission,
    };
  });
}

export async function previewReport(
  session: AuthSession,
  input: ReportPreviewInput,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.read");
  assertDomainPermission(actor, input.reportType);
  const definition = reportTypeDefinition(input.reportType);

  const filters = validateReportFilters(input.reportType, input.filters);

  if (filters.includeContact === true && input.reportType === "MEMBERS") {
    if (!hasPermission(actor, "members.read")) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Anda tidak memiliki akses ke data kontak laporan ini.",
      );
    }
  }

  await enforceRateLimit(
    actor,
    "preview",
    30,
    60,
    "Terlalu banyak preview laporan. Coba lagi nanti.",
  );

  const result = await executeReport(input.reportType, filters, actor, {
    take: MAX_PREVIEW_ROWS,
  });
  const truncated = result.totalCount > MAX_PREVIEW_ROWS;

  return {
    columns: definition ? result.columns : result.columns,
    rows: result.rows,
    rowCount: result.totalCount,
    truncated,
  };
}

export async function createReportExport(
  session: AuthSession,
  input: ReportExportInput,
  requestId?: string | null,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.export");
  assertDomainPermission(actor, input.reportType);
  reportTypeDefinition(input.reportType);

  const filters = validateReportFilters(input.reportType, input.filters);

  if (filters.includeContact === true && input.reportType === "MEMBERS") {
    if (!hasPermission(actor, "members.read")) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Anda tidak memiliki akses ke data kontak laporan ini.",
      );
    }
  }

  await enforceRateLimit(
    actor,
    "export",
    10,
    3_600,
    "Terlalu banyak export laporan. Coba lagi nanti.",
  );

  const preflight = await executeReport(input.reportType, filters, actor, {
    skipFetch: true,
  });

  if (preflight.totalCount > MAX_EXPORT_ROWS) {
    throw new ApiError(
      422,
      "REPORT_TOO_LARGE",
      "Laporan melebihi 50.000 baris.",
    );
  }

  const run = await prisma.reportRun.create({
    data: {
      reportType: input.reportType,
      format: input.format,
      filters: jsonFilters(filters),
      status: "QUEUED",
      requestedBy: actor.id,
    },
  });

  await recordAudit({
    requestId: requestId ?? null,
    actor: auditActor(actor),
    action: "REPORT_EXPORT_REQUESTED",
    module: "reporting",
    entityType: "report_run",
    entityId: run.id,
    description: "Meminta export laporan",
    metadata: {
      reportType: run.reportType,
      format: run.format,
      rowCount: preflight.totalCount,
      filtersHash: hashFilters(filters),
    },
  });

  return {
    runId: run.id,
    status: run.status,
    reportType: run.reportType,
    format: run.format,
    createdAt: run.createdAt.toISOString(),
  };
}

type ReportRunWithUsers = Prisma.ReportRunGetPayload<{
  include: {
    requestedByUser: { select: { id: true; fullName: true } };
    schedule: { select: { createdBy: true } };
  };
}>;

function canAccessRun(actor: ReportActor, run: ReportRunWithUsers): boolean {
  return (
    actor.roles.includes("admin_gereja") ||
    actor.roles.includes("super_admin") ||
    run.requestedBy === actor.id ||
    run.schedule?.createdBy === actor.id
  );
}

function serializeRunListItem(run: ReportRunWithUsers) {
  return {
    id: run.id,
    reportType: run.reportType,
    format: run.format,
    status: run.status,
    rowCount: run.rowCount,
    fileSize: run.fileSize,
    requestedBy: run.requestedByUser
      ? { id: run.requestedByUser.id, fullName: run.requestedByUser.fullName }
      : null,
    createdAt: run.createdAt.toISOString(),
    completedAt: run.completedAt?.toISOString() ?? null,
    expiresAt: run.expiresAt?.toISOString() ?? null,
    errorCode: run.errorCode,
  };
}

function serializeRunDetail(run: ReportRunWithUsers) {
  return {
    id: run.id,
    reportType: run.reportType,
    format: run.format,
    status: run.status,
    rowCount: run.rowCount,
    fileSize: run.fileSize,
    filters: filtersFromJson(run.filters),
    requestedBy: run.requestedByUser
      ? { id: run.requestedByUser.id, fullName: run.requestedByUser.fullName }
      : null,
    createdAt: run.createdAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
    expiresAt: run.expiresAt?.toISOString() ?? null,
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
  };
}

const RUN_INCLUDE = {
  requestedByUser: { select: { id: true, fullName: true } },
  schedule: { select: { createdBy: true } },
} as const;

export async function listReportRuns(
  session: AuthSession,
  query: ReportRunListQuery,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.read");
  const allowed = allowedTypes(actor);

  if (query.reportType && !allowed.includes(query.reportType)) {
    throw new ApiError(
      403,
      "REPORT_TYPE_FORBIDDEN",
      "Anda tidak memiliki akses ke laporan ini.",
    );
  }

  const dateFrom = query.dateFrom;
  const dateTo = query.dateTo;

  if ((dateFrom && !/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) || (dateTo && !/^\d{4}-\d{2}-\d{2}$/.test(dateTo))) {
    throw new ApiError(422, "REPORT_DATE_RANGE_INVALID", "Rentang tanggal tidak valid.");
  }

  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new ApiError(422, "REPORT_DATE_RANGE_INVALID", "Rentang tanggal tidak valid.");
  }

  const isAdmin =
    actor.roles.includes("admin_gereja") || actor.roles.includes("super_admin");
  const pagination = getPagination(query);
  const where: Prisma.ReportRunWhereInput = {
    reportType: query.reportType
      ? query.reportType
      : { in: allowed },
    ...(query.status ? { status: query.status } : {}),
    ...(query.format ? { format: query.format } : {}),
    ...(dateFrom || dateTo
      ? {
          createdAt: {
            ...(dateFrom ? { gte: wibStartOfDay(dateFrom) } : {}),
            ...(dateTo ? { lte: wibEndOfDay(dateTo) } : {}),
          },
        }
      : {}),
    ...(isAdmin
      ? {}
      : {
          OR: [
            { requestedBy: actor.id },
            { schedule: { createdBy: actor.id } },
          ],
        }),
  };

  const [items, total] = await Promise.all([
    prisma.reportRun.findMany({
      where,
      include: RUN_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.reportRun.count({ where }),
  ]);

  return {
    data: items.map(serializeRunListItem),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getReportRun(
  session: AuthSession,
  runId: string,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.read");
  const run = await prisma.reportRun.findUnique({
    where: { id: runId },
    include: RUN_INCLUDE,
  });

  if (!run) {
    throw new ApiError(404, "REPORT_NOT_FOUND", "Laporan tidak ditemukan.");
  }

  assertDomainPermission(actor, run.reportType as ReportType);

  if (!canAccessRun(actor, run)) {
    throw new ApiError(
      403,
      "REPORT_ACCESS_DENIED",
      "Anda tidak memiliki akses ke file laporan ini.",
    );
  }

  return serializeRunDetail(run);
}

export async function downloadReportRun(
  session: AuthSession,
  runId: string,
  requestId?: string | null,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.export");
  await enforceRateLimit(
    actor,
    "download",
    60,
    3_600,
    "Terlalu banyak unduhan laporan. Coba lagi nanti.",
  );

  const run = await prisma.reportRun.findUnique({
    where: { id: runId },
    include: RUN_INCLUDE,
  });

  if (!run) {
    throw new ApiError(404, "REPORT_NOT_FOUND", "Laporan tidak ditemukan.");
  }

  if (!canAccessRun(actor, run)) {
    throw new ApiError(
      403,
      "REPORT_ACCESS_DENIED",
      "Anda tidak memiliki akses ke file laporan ini.",
    );
  }

  assertDomainPermission(actor, run.reportType as ReportType);

  if (run.status !== "COMPLETED") {
    throw new ApiError(409, "CONFLICT", "Laporan belum selesai dibuat.");
  }

  const now = new Date();

  if (!run.fileKey || !run.expiresAt || run.expiresAt <= now) {
    throw new ApiError(
      410,
      "REPORT_FILE_EXPIRED",
      "File laporan sudah kedaluwarsa.",
    );
  }

  const expiresAt = new Date(now.getTime() + SIGNED_URL_MINUTES * 60 * 1000);
  const extension = fileExtension(run.format as ReportFormat);
  const url = privateRawDownloadUrl(run.fileKey, extension, expiresAt);
  const filename = reportFilename(
    run.reportType as ReportType,
    run.createdAt,
    extension,
  );

  await recordAudit({
    requestId: requestId ?? null,
    actor: auditActor(actor),
    action: "REPORT_DOWNLOADED",
    module: "reporting",
    entityType: "report_run",
    entityId: run.id,
    description: "Mengunduh file laporan",
    metadata: {
      reportType: run.reportType,
      format: run.format,
      expiresAt: expiresAt.toISOString(),
    },
  });

  return {
    url,
    expiresAt: expiresAt.toISOString(),
    filename,
  };
}

function serializeSchedule(schedule: {
  id: string;
  name: string;
  reportType: string;
  format: string;
  filters: unknown;
  frequency: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: Date;
  isActive: boolean;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
  createdBy: string;
  createdByUser: { id: string; fullName: string };
  updatedAt: Date;
}) {
  return {
    id: schedule.id,
    name: schedule.name,
    reportType: schedule.reportType,
    format: schedule.format,
    filters: filtersFromJson(schedule.filters),
    frequency: schedule.frequency,
    dayOfWeek: schedule.dayOfWeek,
    dayOfMonth: schedule.dayOfMonth,
    timeOfDay: formatTimeOfDay(schedule.timeOfDay),
    isActive: schedule.isActive,
    nextRunAt: schedule.nextRunAt?.toISOString() ?? null,
    lastRunAt: schedule.lastRunAt?.toISOString() ?? null,
    createdBy: {
      id: schedule.createdByUser.id,
      fullName: schedule.createdByUser.fullName,
    },
    updatedAt: schedule.updatedAt.toISOString(),
  };
}

const SCHEDULE_INCLUDE = {
  createdByUser: { select: { id: true, fullName: true } },
} as const;

type ScheduleWithUser = Prisma.ScheduledReportGetPayload<{
  include: { createdByUser: { select: { id: true; fullName: true } } };
}>;

function isAdminActor(actor: ReportActor): boolean {
  return (
    actor.roles.includes("admin_gereja") || actor.roles.includes("super_admin")
  );
}

async function loadOwnedSchedule(
  actor: ReportActor,
  scheduleId: string,
): Promise<ScheduleWithUser> {
  const schedule = await prisma.scheduledReport.findUnique({
    where: { id: scheduleId },
    include: SCHEDULE_INCLUDE,
  });

  if (!schedule) {
    throw new ApiError(
      404,
      "REPORT_SCHEDULE_NOT_FOUND",
      "Jadwal laporan tidak ditemukan.",
    );
  }

  if (!isAdminActor(actor) && schedule.createdBy !== actor.id) {
    throw new ApiError(
      404,
      "REPORT_SCHEDULE_NOT_FOUND",
      "Jadwal laporan tidak ditemukan.",
    );
  }

  return schedule;
}

function resolveScheduleDays(
  frequency: ReportFrequency,
  dayOfWeekInput: number | null | undefined,
  dayOfMonthInput: number | null | undefined,
  existing?: { dayOfWeek: number | null; dayOfMonth: number | null },
): { dayOfWeek: number | null; dayOfMonth: number | null } {
  if (frequency === "DAILY") {
    return { dayOfWeek: null, dayOfMonth: null };
  }

  if (frequency === "WEEKLY") {
    const dayOfWeek =
      dayOfWeekInput !== undefined ? dayOfWeekInput : existing?.dayOfWeek;

    if (dayOfWeek === null || dayOfWeek === undefined) {
      throw new ApiError(422, "REPORT_FILTER_INVALID", "Hari tidak valid.");
    }

    return { dayOfWeek, dayOfMonth: null };
  }

  const dayOfMonth =
    dayOfMonthInput !== undefined ? dayOfMonthInput : existing?.dayOfMonth;

  if (dayOfMonth === null || dayOfMonth === undefined) {
    throw new ApiError(422, "REPORT_FILTER_INVALID", "Tanggal harus 1–28.");
  }

  return { dayOfWeek: null, dayOfMonth };
}

async function assertScheduleLimit(actor: ReportActor, excludeId?: string) {
  const activeCount = await prisma.scheduledReport.count({
    where: {
      createdBy: actor.id,
      isActive: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });

  if (activeCount >= MAX_ACTIVE_SCHEDULES) {
    throw new ApiError(
      422,
      "REPORT_SCHEDULE_LIMIT",
      "Maksimal 20 jadwal per akun.",
    );
  }
}

export async function listReportSchedules(
  session: AuthSession,
  query: ReportScheduleListQuery,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.schedule");
  const allowed = allowedTypes(actor);

  if (query.reportType && !allowed.includes(query.reportType)) {
    throw new ApiError(
      403,
      "REPORT_TYPE_FORBIDDEN",
      "Anda tidak memiliki akses ke laporan ini.",
    );
  }

  const schedules = await prisma.scheduledReport.findMany({
    where: {
      reportType: query.reportType
        ? query.reportType
        : { in: allowed },
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(isAdminActor(actor) ? {} : { createdBy: actor.id }),
    },
    include: SCHEDULE_INCLUDE,
    orderBy: { updatedAt: "desc" },
  });

  return schedules.map(serializeSchedule);
}

export async function createReportSchedule(
  session: AuthSession,
  input: ReportScheduleCreateInput,
  requestId?: string | null,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.schedule");
  assertDomainPermission(actor, input.reportType);
  reportTypeDefinition(input.reportType);
  await enforceRateLimit(
    actor,
    "schedule-mutation",
    30,
    60,
    "Terlalu banyak perubahan jadwal laporan. Coba lagi nanti.",
  );

  const filters = validateReportFilters(input.reportType, input.filters, {
    scheduleMode: true,
  });

  if (filters.includeContact === true && input.reportType === "MEMBERS") {
    if (!hasPermission(actor, "members.read")) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Anda tidak memiliki akses ke data kontak laporan ini.",
      );
    }
  }

  const frequency = input.frequency;
  const days = resolveScheduleDays(
    frequency,
    input.dayOfWeek,
    input.dayOfMonth,
  );
  const timeOfDay = input.timeOfDay ?? "06:00";
  parseTimeOfDay(timeOfDay);
  const isActive = input.isActive ?? true;

  if (isActive) {
    await assertScheduleLimit(actor);
  }

  const now = new Date();
  const schedule = await prisma.scheduledReport.create({
    data: {
      name: input.name,
      reportType: input.reportType,
      format: input.format,
      filters: jsonFilters(filters),
      frequency,
      dayOfWeek: days.dayOfWeek,
      dayOfMonth: days.dayOfMonth,
      timeOfDay: timeOfDayToDate(timeOfDay),
      timezone: WIB_TIMEZONE,
      isActive,
      nextRunAt: isActive
        ? computeNextRunAt({
            frequency,
            dayOfWeek: days.dayOfWeek,
            dayOfMonth: days.dayOfMonth,
            timeOfDay,
            now,
          })
        : null,
      createdBy: actor.id,
    },
    include: SCHEDULE_INCLUDE,
  });

  await recordAudit({
    requestId: requestId ?? null,
    actor: auditActor(actor),
    action: "REPORT_SCHEDULE_CREATED",
    module: "reporting",
    entityType: "scheduled_report",
    entityId: schedule.id,
    description: "Membuat jadwal laporan",
    metadata: {
      scheduleId: schedule.id,
      reportType: schedule.reportType,
      format: schedule.format,
      frequency: schedule.frequency,
      nextRunAt: schedule.nextRunAt?.toISOString() ?? null,
      filtersHash: hashFilters(filters),
    },
  });

  return serializeSchedule(schedule);
}

export async function updateReportSchedule(
  session: AuthSession,
  scheduleId: string,
  input: ReportScheduleUpdateInput,
  requestId?: string | null,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.schedule");
  await enforceRateLimit(
    actor,
    "schedule-mutation",
    30,
    60,
    "Terlalu banyak perubahan jadwal laporan. Coba lagi nanti.",
  );

  const schedule = await loadOwnedSchedule(actor, scheduleId);
  assertDomainPermission(actor, schedule.reportType as ReportType);
  reportTypeDefinition(schedule.reportType as ReportType);

  if (schedule.updatedAt.toISOString() !== input.expectedUpdatedAt) {
    throw new ApiError(
      409,
      "REPORT_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }

  const filters =
    input.filters !== undefined
      ? validateReportFilters(
          schedule.reportType as ReportType,
          input.filters,
          { scheduleMode: true },
        )
      : filtersFromJson(schedule.filters);

  const frequency = (input.frequency ?? schedule.frequency) as ReportFrequency;
  const days = resolveScheduleDays(
    frequency,
    input.dayOfWeek,
    input.dayOfMonth,
    {
      dayOfWeek: schedule.dayOfWeek,
      dayOfMonth: schedule.dayOfMonth,
    },
  );
  const timeOfDay = input.timeOfDay ?? formatTimeOfDay(schedule.timeOfDay);
  parseTimeOfDay(timeOfDay);
  const isActive = input.isActive ?? schedule.isActive;

  if (!schedule.isActive && isActive) {
    await assertScheduleLimit(actor, schedule.id);
  }

  const now = new Date();
  const nextRunAt = isActive
    ? computeNextRunAt({
        frequency,
        dayOfWeek: days.dayOfWeek,
        dayOfMonth: days.dayOfMonth,
        timeOfDay,
        now,
      })
    : null;

  const updated = await prisma.scheduledReport.update({
    where: { id: schedule.id },
    data: {
      name: input.name ?? schedule.name,
      format: input.format ?? schedule.format,
      filters: jsonFilters(filters),
      frequency,
      dayOfWeek: days.dayOfWeek,
      dayOfMonth: days.dayOfMonth,
      timeOfDay: timeOfDayToDate(timeOfDay),
      isActive,
      nextRunAt,
      updatedAt: now,
    },
    include: SCHEDULE_INCLUDE,
  });

  const disabled = schedule.isActive && !isActive;

  await recordAudit({
    requestId: requestId ?? null,
    actor: auditActor(actor),
    action: disabled ? "REPORT_SCHEDULE_DISABLED" : "REPORT_SCHEDULE_UPDATED",
    module: "reporting",
    entityType: "scheduled_report",
    entityId: updated.id,
    description: disabled
      ? "Menonaktifkan jadwal laporan"
      : "Mengubah jadwal laporan",
    metadata: {
      scheduleId: updated.id,
      reportType: updated.reportType,
      format: updated.format,
      frequency: updated.frequency,
      nextRunAt: updated.nextRunAt?.toISOString() ?? null,
      filtersHash: hashFilters(filters),
    },
  });

  return serializeSchedule(updated);
}

export async function runReportScheduleNow(
  session: AuthSession,
  scheduleId: string,
  requestId?: string | null,
) {
  const actor = toReportActor(session);
  assertPermission(actor, "reporting.schedule");
  await enforceRateLimit(
    actor,
    "schedule-mutation",
    30,
    60,
    "Terlalu banyak perubahan jadwal laporan. Coba lagi nanti.",
  );

  const schedule = await loadOwnedSchedule(actor, scheduleId);
  assertDomainPermission(actor, schedule.reportType as ReportType);
  reportTypeDefinition(schedule.reportType as ReportType);

  const now = new Date();
  const filters = applySchedulePeriodFilters(
    schedule.reportType as ReportType,
    filtersFromJson(schedule.filters),
    schedule.frequency as ReportFrequency,
    now,
  );

  const run = await prisma.$transaction(async (tx) => {
    await tx.scheduledReport.update({
      where: { id: schedule.id },
      data: { lastRunAt: now },
    });

    return tx.reportRun.create({
      data: {
        scheduleId: schedule.id,
        reportType: schedule.reportType,
        format: schedule.format,
        filters: jsonFilters(filters),
        status: "QUEUED",
        requestedBy: null,
      },
    });
  });

  await recordAudit({
    requestId: requestId ?? null,
    actor: auditActor(actor),
    action: "REPORT_SCHEDULE_RUN",
    module: "reporting",
    entityType: "report_run",
    entityId: run.id,
    description: "Menjalankan jadwal laporan sekarang",
    metadata: {
      scheduleId: schedule.id,
      reportType: run.reportType,
      format: run.format,
      frequency: schedule.frequency,
      filtersHash: hashFilters(filters),
    },
  });

  return {
    runId: run.id,
    status: run.status,
    reportType: run.reportType,
    format: run.format,
    createdAt: run.createdAt.toISOString(),
  };
}

async function loadActorByUserId(userId: string): Promise<ReportActor | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
      scopes: true,
    },
  });

  if (!user) {
    return null;
  }

  const roles = user.roles.map((userRole) => userRole.role.code);
  const permissions = new Set<string>();

  for (const userRole of user.roles) {
    for (const rolePermission of userRole.role.rolePermissions) {
      permissions.add(rolePermission.permission.code);
    }
  }

  if (roles.includes("super_admin")) {
    const allPermissions = await prisma.permission.findMany({
      select: { code: true },
    });

    for (const permission of allPermissions) {
      permissions.add(permission.code);
    }
  }

  return {
    id: user.id,
    fullName: user.fullName,
    roles,
    permissions: [...permissions].sort(),
    scopes: user.scopes.map((scope) => ({
      type: scope.scopeType,
      commissionId: scope.commissionId,
    })),
    status: user.status,
  };
}

async function getChurchName(): Promise<string> {
  const settings = await prisma.websiteSettings.findUnique({
    where: { id: 1 },
    select: { churchName: true },
  });

  return settings?.churchName || DEFAULT_CHURCH_NAME;
}

async function recordRunAudit(
  run: {
    id: string;
    reportType: string;
    format: string;
    scheduleId: string | null;
    requestedBy: string | null;
  },
  actor: ReportActor | null,
  input: {
    action:
      | "REPORT_EXPORT_COMPLETED"
      | "REPORT_EXPORT_FAILED"
      | "REPORT_EXPORTED";
    requestId?: string | null;
    rowCount?: number;
    filtersHash?: string;
    fileSize?: number;
    errorCode?: string;
    outcome?: "SUCCESS" | "FAILURE";
    description: string;
  },
) {
  await recordAuditBestEffort({
    requestId: input.requestId ?? null,
    actor: actor
      ? auditActor(actor)
      : "SYSTEM",
    action: input.action,
    module: "reporting",
    entityType: "report_run",
    entityId: run.id,
    outcome: input.outcome ?? "SUCCESS",
    description: input.description,
    metadata: {
      reportType: run.reportType,
      format: run.format,
      rowCount: input.rowCount ?? null,
      filtersHash: input.filtersHash ?? null,
      fileSize: input.fileSize ?? null,
      scheduleId: run.scheduleId,
      errorCode: input.errorCode ?? null,
    },
  });
}

export async function processReportRun(
  runId: string,
  options: { requestId?: string | null } = {},
): Promise<{ runId: string; status: string }> {
  const startedAt = new Date();
  const claimed = await prisma.reportRun.updateMany({
    where: { id: runId, status: "QUEUED" },
    data: {
      status: "RUNNING",
      startedAt,
      completedAt: null,
      errorCode: null,
      errorMessage: null,
    },
  });

  if (claimed.count !== 1) {
    const current = await prisma.reportRun.findUnique({
      where: { id: runId },
      select: { status: true },
    });
    return { runId, status: current?.status ?? "MISSING" };
  }

  const run = await prisma.reportRun.findUnique({
    where: { id: runId },
    include: { schedule: { select: { createdBy: true } } },
  });

  if (!run) {
    return { runId, status: "MISSING" };
  }

  const startedMs = Date.now();
  const ensureTime = () => {
    if (Date.now() - startedMs > MAX_GENERATION_MS) {
      throw new ApiError(
        422,
        "REPORT_TIMEOUT",
        "Laporan melebihi batas waktu 30 detik.",
      );
    }
  };

  let actor: ReportActor | null = null;
  let uploadedKey: string | null = null;

  try {
    const actorId = run.requestedBy ?? run.schedule?.createdBy ?? null;
    actor = actorId ? await loadActorByUserId(actorId) : null;

    if (!actor) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Pembuat laporan tidak ditemukan.",
      );
    }

    assertDomainPermission(actor, run.reportType as ReportType);
    reportTypeDefinition(run.reportType as ReportType);
    ensureTime();

    const filters = filtersFromJson(run.filters);
    const result = await executeReport(
      run.reportType as ReportType,
      filters,
      actor,
      { take: MAX_EXPORT_ROWS + 1 },
    );

    ensureTime();

    if (result.rows.length > MAX_EXPORT_ROWS) {
      throw new ApiError(
        422,
        "REPORT_TOO_LARGE",
        "Laporan melebihi 50.000 baris.",
      );
    }

    const definition = REPORT_DEFINITIONS[run.reportType as ReportType];
    const churchName = await getChurchName();
    const fileInput: ReportFileInput = {
      title: definition.name,
      churchName,
      generatedAt: new Date(),
      filters,
      columns: result.columns,
      rows: result.rows as ReportRow[],
    };

    let buffer: Buffer;

    if (run.format === "CSV") {
      buffer = buildReportCsv(fileInput);
    } else if (run.format === "XLSX") {
      buffer = await buildReportXlsx(fileInput);
    } else if (run.format === "PDF") {
      buffer = buildReportPdf(fileInput);
    } else {
      throw new ApiError(422, "REPORT_FORMAT_INVALID", "Format laporan tidak valid.");
    }

    ensureTime();

    if (buffer.byteLength > MAX_FILE_BYTES) {
      throw new ApiError(
        422,
        "REPORT_FILE_TOO_LARGE",
        "File laporan melebihi 20 MB.",
      );
    }

    const storageKey = reportStorageKey(run.id, run.createdAt);

    try {
      await uploadPrivateRaw(buffer, storageKey);
    } catch {
      throw new ApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "Penyimpanan laporan sedang tidak tersedia.",
      );
    }

    uploadedKey = storageKey;

    const completedAt = new Date();
    const expiresAt = new Date(
      completedAt.getTime() + FILE_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );

    try {
      const updated = await prisma.reportRun.updateMany({
        where: { id: run.id, status: "RUNNING" },
        data: {
          status: "COMPLETED",
          fileKey: storageKey,
          fileSize: buffer.byteLength,
          rowCount: result.rows.length,
          completedAt,
          expiresAt,
        },
      });

      if (updated.count !== 1) {
        throw new Error("Status laporan berubah saat proses selesai.");
      }
    } catch (error) {
      await deletePrivateRaw(storageKey);
      uploadedKey = null;
      throw error;
    }

    const filterHash = hashFilters(filters);
    await recordRunAudit(run, actor, {
      action: "REPORT_EXPORT_COMPLETED",
      requestId: options.requestId,
      rowCount: result.rows.length,
      filtersHash: filterHash,
      fileSize: buffer.byteLength,
      description: "Export laporan selesai",
    });
    await recordRunAudit(run, actor, {
      action: "REPORT_EXPORTED",
      requestId: options.requestId,
      rowCount: result.rows.length,
      filtersHash: filterHash,
      fileSize: buffer.byteLength,
      description: "Laporan diekspor",
    });

    return { runId: run.id, status: "COMPLETED" };
  } catch (error) {
    if (uploadedKey) {
      await deletePrivateRaw(uploadedKey);
    }

    const apiError = error instanceof ApiError ? error : null;
    const errorCode = apiError?.code ?? "INTERNAL_ERROR";
    const errorMessage = (
      error instanceof Error ? error.message : "Laporan gagal dibuat."
    ).slice(0, 500);

    await prisma.reportRun.updateMany({
      where: { id: run.id, status: "RUNNING" },
      data: {
        status: "FAILED",
        errorCode,
        errorMessage,
        completedAt: new Date(),
        expiresAt: null,
        fileKey: null,
        fileSize: null,
        rowCount: null,
      },
    });

    await recordRunAudit(run, actor, {
      action: "REPORT_EXPORT_FAILED",
      requestId: options.requestId,
      filtersHash: hashFilters(filtersFromJson(run.filters)),
      errorCode,
      outcome: "FAILURE",
      description: "Export laporan gagal",
    });

    return { runId: run.id, status: "FAILED" };
  }
}

export async function runDueScheduledReports(input: {
  now?: Date;
  limit?: number;
} = {}) {
  const now = input.now ?? new Date();
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  const due = await prisma.scheduledReport.findMany({
    where: { isActive: true, nextRunAt: { lte: now } },
    orderBy: { nextRunAt: "asc" },
    take: limit,
  });
  const createdRunIds: string[] = [];

  for (const schedule of due) {
    const frequency = schedule.frequency as ReportFrequency;
    const timeOfDay = formatTimeOfDay(schedule.timeOfDay);
    const nextRunAt = computeNextRunAt({
      frequency,
      dayOfWeek: schedule.dayOfWeek,
      dayOfMonth: schedule.dayOfMonth,
      timeOfDay,
      now,
    });
    const filters = applySchedulePeriodFilters(
      schedule.reportType as ReportType,
      filtersFromJson(schedule.filters),
      frequency,
      now,
    );

    const runId = await prisma.$transaction(async (tx) => {
      const claimed = await tx.scheduledReport.updateMany({
        where: {
          id: schedule.id,
          isActive: true,
          nextRunAt: { lte: now },
        },
        data: { lastRunAt: now, nextRunAt },
      });

      if (claimed.count !== 1) {
        return null;
      }

      const run = await tx.reportRun.create({
        data: {
          scheduleId: schedule.id,
          reportType: schedule.reportType,
          format: schedule.format,
          filters: jsonFilters(filters),
          status: "QUEUED",
          requestedBy: null,
        },
      });

      return run.id;
    });

    if (!runId) {
      continue;
    }

    createdRunIds.push(runId);

    await recordAuditBestEffort({
      actor: "SYSTEM",
      action: "REPORT_SCHEDULE_RUN",
      module: "reporting",
      entityType: "report_run",
      entityId: runId,
      description: "Menjalankan jadwal laporan terjadwal",
      metadata: {
        scheduleId: schedule.id,
        reportType: schedule.reportType,
        format: schedule.format,
        frequency: schedule.frequency,
        filtersHash: hashFilters(filters),
      },
    });
  }

  for (const runId of createdRunIds) {
    await processReportRun(runId);
  }

  return {
    due: due.length,
    created: createdRunIds.length,
    runIds: createdRunIds,
  };
}

export async function processPendingReportRuns(input: {
  now?: Date;
  limit?: number;
} = {}) {
  const now = input.now ?? new Date();
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
  const staleBefore = new Date(now.getTime() - RUNNING_STALE_MS);
  const stale = await prisma.reportRun.findMany({
    where: { status: "RUNNING", startedAt: { lt: staleBefore } },
    select: { id: true, reportType: true, format: true, scheduleId: true, requestedBy: true },
    take: 100,
  });

  for (const run of stale) {
    const updated = await prisma.reportRun.updateMany({
      where: { id: run.id, status: "RUNNING" },
      data: {
        status: "FAILED",
        errorCode: "REPORT_TIMEOUT",
        errorMessage: "Laporan melebihi batas waktu 30 detik.",
        completedAt: now,
      },
    });

    if (updated.count === 1) {
      await recordRunAudit(run, null, {
        action: "REPORT_EXPORT_FAILED",
        errorCode: "REPORT_TIMEOUT",
        outcome: "FAILURE",
        description: "Memulihkan laporan yang macet",
      });
    }
  }

  const queued = await prisma.reportRun.findMany({
    where: { status: "QUEUED" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
    take: limit,
  });
  const processed: Array<{ runId: string; status: string }> = [];

  for (const run of queued) {
    processed.push(await processReportRun(run.id));
  }

  return {
    staleFailed: stale.length,
    processed,
  };
}

export async function purgeExpiredReportFiles(input: {
  now?: Date;
} = {}) {
  const now = input.now ?? new Date();
  const expired = await prisma.reportRun.findMany({
    where: {
      status: "COMPLETED",
      expiresAt: { lte: now },
      fileKey: { not: null },
    },
    select: { id: true, fileKey: true },
    take: 500,
  });
  let filesDeleted = 0;

  for (const run of expired) {
    if (!run.fileKey) {
      continue;
    }

    if (await deletePrivateRaw(run.fileKey)) {
      filesDeleted += 1;
    }
  }

  const runCutoff = new Date(
    now.getTime() - RUN_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );
  const deletedRuns = await prisma.reportRun.deleteMany({
    where: {
      createdAt: { lt: runCutoff },
      status: { in: ["COMPLETED", "FAILED"] },
    },
  });
  const scheduleCutoff = new Date(
    now.getTime() - 365 * 24 * 60 * 60 * 1000,
  );
  const oldInactiveSchedules = await prisma.scheduledReport.findMany({
    where: {
      isActive: false,
      updatedAt: { lt: scheduleCutoff },
      runs: { none: {} },
    },
    select: { id: true },
    take: 500,
  });
  const deletedSchedules =
    oldInactiveSchedules.length === 0
      ? 0
      : (
          await prisma.scheduledReport.deleteMany({
            where: { id: { in: oldInactiveSchedules.map((item) => item.id) } },
          })
        ).count;

  return {
    expiredFiles: expired.length,
    filesDeleted,
    deletedRuns: deletedRuns.count,
    deletedSchedules,
  };
}

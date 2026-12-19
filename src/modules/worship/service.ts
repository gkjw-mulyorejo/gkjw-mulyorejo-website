import ExcelJS from "exceljs";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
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
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAuditBestEffort } from "@/modules/audit-log/service";
import { dispatchNotificationBestEffort } from "@/modules/notifications/dispatch";
import {
  dateOnlyToUtc,
  formatDateOnly,
  todayWibDate,
} from "@/modules/members/normalize";
import {
  formatTimeOnly,
  timeOnlyToUtc,
  toScheduleRevision,
  toWorshipAttendance,
  toWorshipCategory,
  toWorshipPublicSchedule,
  toWorshipScheduleDetail,
  toWorshipScheduleList,
  toWorshipOfficer,
} from "./serializers";
import type {
  WorshipAttendanceCreateInput,
  WorshipAttendanceUpdateInput,
  WorshipCancelInput,
  WorshipCategoryCreateInput,
  WorshipCategoryDeactivateInput,
  WorshipCategoryListQuery,
  WorshipCategoryUpdateInput,
  WorshipCompleteInput,
  WorshipOfficerCreateInput,
  WorshipOfficerDeleteQuery,
  WorshipOfficerUpdateInput,
  WorshipPublicQuery,
  WorshipReportExportQuery,
  WorshipReportQuery,
  WorshipRevisionListQuery,
  WorshipScheduleCreateInput,
  WorshipScheduleListQuery,
  WorshipScheduleUpdateInput,
} from "./schemas";

const PUBLIC_CACHE_TAG = "worship-public";
const MAX_EXPORT_ROWS = 50_000;
const PUBLIC_MAX_RANGE_DAYS = 90;

type OfficerRole =
  | "PENGKHOTBAH"
  | "LITURGI"
  | "DOA"
  | "PEMBACAAN_ALKITAB"
  | "PUJIAN"
  | "MULTIMEDIA"
  | "USHER"
  | "LAINNYA";

const OFFICER_CAPACITY: Record<OfficerRole, number> = {
  PENGKHOTBAH: 1,
  LITURGI: 1,
  DOA: 1,
  PEMBACAAN_ALKITAB: 1,
  PUJIAN: 20,
  MULTIMEDIA: 2,
  USHER: 10,
  LAINNYA: 5,
};

const categoryInclude = {
  _count: {
    select: { schedules: true },
  },
} satisfies Prisma.WorshipCategoryInclude;

const officerMemberSelect = {
  select: {
    id: true,
    memberNumber: true,
    fullName: true,
    status: true,
  },
} as const;

const scheduleListInclude = {
  category: {
    select: { id: true, code: true, name: true },
  },
  _count: {
    select: { officers: true },
  },
  attendanceSummary: {
    select: { id: true },
  },
} satisfies Prisma.WorshipScheduleInclude;

const scheduleDetailInclude = {
  category: {
    select: { id: true, code: true, name: true },
  },
  officers: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      member: officerMemberSelect,
    },
  },
  attendanceSummary: {
    include: {
      recordedByUser: {
        select: { id: true, fullName: true },
      },
    },
  },
  _count: {
    select: { revisions: true },
  },
} satisfies Prisma.WorshipScheduleInclude;

const revisionInclude = {
  actor: {
    select: { id: true, fullName: true },
  },
} satisfies Prisma.ScheduleRevisionInclude;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function hasManagePermission(actor: AuthSession): boolean {
  return actor.user.permissions.includes("worship.manage");
}

async function enforceRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `worship:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan data ibadah. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `worship:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, 100);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan jadwal ibadah. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

export function invalidatePublicCache(): void {
  try {
    revalidateTag(PUBLIC_CACHE_TAG, "max");
  } catch {
    // Cache tag hanya tersedia di konteks request Next.js; mutasi tetap tersimpan.
  }
}

function assertStaleData(expectedUpdatedAt: string | undefined, actual: Date): void {
  if (
    expectedUpdatedAt !== undefined &&
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000
  ) {
    throw new ApiError(
      409,
      "STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function addDays(value: string, days: number): string {
  const date = dateOnlyToUtc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDateOnly(date);
}

function addYears(value: string, years: number): string {
  const date = dateOnlyToUtc(value);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + years);

  if (date.getUTCMonth() !== month) {
    date.setUTCDate(0);
  }

  return formatDateOnly(date);
}

function monthBounds(today: string): { from: string; to: string } {
  const [year, month] = today.split("-").map(Number);
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(year, month, 0));

  return { from, to: formatDateOnly(end) };
}

function minutesFromTime(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function validateScheduleDate(serviceDate: string): void {
  const today = todayWibDate();

  if (serviceDate < "2000-01-01" || serviceDate > addYears(today, 2)) {
    throw new ApiError(
      422,
      "WOR_DATE_OUT_OF_RANGE",
      "Tanggal ibadah di luar rentang yang diizinkan.",
    );
  }
}

function validateScheduleTime(startTime: string, endTime: string): void {
  const start = minutesFromTime(startTime);
  const end = minutesFromTime(endTime);

  if (startTime < "04:00" || startTime > "21:00") {
    throw new ApiError(
      422,
      "WOR_TIME_INVALID",
      "Jam mulai harus antara 04:00 dan 21:00.",
    );
  }

  if (end <= start) {
    throw new ApiError(
      422,
      "WOR_TIME_INVALID",
      "Jam selesai harus setelah jam mulai.",
    );
  }

  const duration = end - start;

  if (duration < 30 || duration > 6 * 60) {
    throw new ApiError(
      422,
      "WOR_DURATION_INVALID",
      "Durasi ibadah harus 30 menit–6 jam.",
    );
  }
}

function assertScheduleMutable(status: string): void {
  if (status === "COMPLETED" || status === "CANCELLED") {
    throw new ApiError(
      409,
      "WOR_SCHEDULE_LOCKED",
      "Jadwal yang sudah selesai atau dibatalkan tidak dapat diubah.",
    );
  }
}

async function findCategoryOrThrow(
  id: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const category = await db.worshipCategory.findUnique({
    where: { id },
    include: categoryInclude,
  });

  if (!category) {
    throw new ApiError(
      404,
      "WOR_CATEGORY_NOT_FOUND",
      "Kategori ibadah tidak ditemukan.",
    );
  }

  return category;
}

async function findScheduleDetailOrThrow(
  id: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const schedule = await db.worshipSchedule.findUnique({
    where: { id },
    include: scheduleDetailInclude,
  });

  if (!schedule) {
    throw new ApiError(
      404,
      "WOR_SCHEDULE_NOT_FOUND",
      "Jadwal ibadah tidak ditemukan.",
    );
  }

  return schedule;
}

async function lockSchedule(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "worship_schedules" WHERE "id" = ${id}::uuid FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new ApiError(
      404,
      "WOR_SCHEDULE_NOT_FOUND",
      "Jadwal ibadah tidak ditemukan.",
    );
  }
}

function scheduleSnapshot(schedule: {
  categoryId: string;
  serviceDate: Date;
  startTime: Date;
  endTime: Date;
  location: string;
  theme: string;
  notes: string | null;
  status: string;
  cancelReason: string | null;
}) {
  return {
    categoryId: schedule.categoryId,
    serviceDate: formatDateOnly(schedule.serviceDate),
    startTime: formatTimeOnly(schedule.startTime),
    endTime: formatTimeOnly(schedule.endTime),
    location: schedule.location,
    theme: schedule.theme,
    notes: schedule.notes,
    status: schedule.status,
    cancelReason: schedule.cancelReason,
  };
}

function officerSnapshot(officers: Array<{
  id: string;
  role: string;
  memberId: string | null;
  externalName: string | null;
  externalOrigin: string | null;
  note: string | null;
  sortOrder: number;
  member: { fullName: string } | null;
}>) {
  return officers.map((officer) => ({
    id: officer.id,
    role: officer.role,
    memberId: officer.memberId,
    memberName: officer.member?.fullName ?? null,
    externalName: officer.externalName,
    externalOrigin: officer.externalOrigin,
    note: officer.note,
    sortOrder: officer.sortOrder,
  }));
}

async function createRevision(
  tx: Prisma.TransactionClient,
  input: {
    scheduleId: string;
    actorId: string;
    changedFields: string[];
    before: unknown;
    after: unknown;
    reason: string;
  },
) {
  const aggregate = await tx.scheduleRevision.aggregate({
    where: { scheduleId: input.scheduleId },
    _max: { revisionNumber: true },
  });
  const revisionNumber = (aggregate._max.revisionNumber ?? 0) + 1;

  return tx.scheduleRevision.create({
    data: {
      scheduleId: input.scheduleId,
      revisionNumber,
      changedFields: input.changedFields,
      before: input.before as Prisma.InputJsonValue,
      after: input.after as Prisma.InputJsonValue,
      reason: input.reason,
      actorId: input.actorId,
    },
  });
}

async function assertOfficerCapacity(
  tx: Prisma.TransactionClient,
  scheduleId: string,
  role: OfficerRole,
  excludeOfficerId?: string,
): Promise<void> {
  const count = await tx.worshipOfficer.count({
    where: {
      scheduleId,
      role,
      ...(excludeOfficerId ? { id: { not: excludeOfficerId } } : {}),
    },
  });

  if (count >= OFFICER_CAPACITY[role]) {
    throw new ApiError(409, "WOR_OFFICER_ROLE_FULL", "Peran ini sudah penuh.");
  }
}

async function assertOfficerMemberUnique(
  tx: Prisma.TransactionClient,
  scheduleId: string,
  memberId: string | null,
  excludeOfficerId?: string,
): Promise<void> {
  if (!memberId) {
    return;
  }

  const duplicate = await tx.worshipOfficer.findFirst({
    where: {
      scheduleId,
      memberId,
      ...(excludeOfficerId ? { id: { not: excludeOfficerId } } : {}),
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new ApiError(
      409,
      "WOR_OFFICER_DUPLICATE_MEMBER",
      "Anggota sudah bertugas pada jadwal ini.",
    );
  }
}

async function resolveOfficerIdentity(
  db: Prisma.TransactionClient | typeof prisma,
  input: {
    memberId?: string | null;
    externalName?: string | null;
    externalOrigin?: string | null;
    externalContact?: string | null;
  },
  existing?: {
    memberId: string | null;
    externalName: string | null;
    externalOrigin: string | null;
    externalContact: string | null;
  },
) {
  const memberId =
    input.memberId !== undefined ? input.memberId : existing?.memberId ?? null;
  const rawExternalName =
    input.externalName !== undefined
      ? input.externalName
      : existing?.externalName ?? null;
  const externalName = rawExternalName?.trim() || null;

  if (memberId && externalName) {
    throw new ApiError(
      422,
      "WOR_OFFICER_IDENTITY_CONFLICT",
      "Pilih anggota atau isi nama eksternal, bukan keduanya.",
    );
  }

  if (!memberId && !externalName) {
    throw new ApiError(
      422,
      "WOR_OFFICER_IDENTITY_REQUIRED",
      "Pilih anggota atau isi nama petugas eksternal.",
    );
  }

  if (memberId) {
    const member = await db.member.findUnique({
      where: { id: memberId },
      select: { status: true },
    });

    if (!member || member.status !== "ACTIVE") {
      throw new ApiError(422, "WOR_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
    }

    return {
      memberId,
      externalName: null,
      externalOrigin: null,
      externalContact: null,
    };
  }

  if (!externalName || externalName.length < 2) {
    throw new ApiError(
      422,
      "WOR_OFFICER_NAME_REQUIRED",
      "Nama petugas wajib diisi.",
    );
  }

  return {
    memberId: null,
    externalName,
    externalOrigin:
      input.externalOrigin !== undefined
        ? input.externalOrigin
        : existing?.externalOrigin ?? null,
    externalContact:
      input.externalContact !== undefined
        ? input.externalContact
        : existing?.externalContact ?? null,
  };
}

async function getOfficerRows(
  tx: Prisma.TransactionClient | typeof prisma,
  scheduleId: string,
) {
  return tx.worshipOfficer.findMany({
    where: { scheduleId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { member: officerMemberSelect },
  });
}

function assertAttendanceCounts(memberCount: number, guestCount: number): void {
  if (memberCount > 10_000 || guestCount > 10_000) {
    throw new ApiError(
      422,
      "WOR_ATTENDANCE_TOO_LARGE",
      "Jumlah kehadiran melebihi batas.",
    );
  }
}

function reportRange(query: WorshipReportQuery): {
  from: string;
  to: string;
} {
  const today = todayWibDate();
  const from = query.from ?? addDays(today, -183);
  const to = query.to ?? today;

  if (from > to) {
    throw new ApiError(422, "VALIDATION_ERROR", "Rentang tanggal tidak valid.");
  }

  if (to > addYears(from, 5)) {
    throw new ApiError(
      422,
      "WOR_REPORT_RANGE_TOO_LONG",
      "Rentang laporan maksimal 5 tahun.",
    );
  }

  return { from, to };
}

function reportKey(
  row: {
    serviceDate: Date;
    category: { name: string };
    location: string;
  },
  groupBy: "MONTH" | "CATEGORY" | "LOCATION",
): string {
  if (groupBy === "CATEGORY") {
    return row.category.name;
  }

  if (groupBy === "LOCATION") {
    return row.location;
  }

  return formatDateOnly(row.serviceDate).slice(0, 7);
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

export async function listCategories(
  actor: AuthSession,
  query: WorshipCategoryListQuery,
) {
  requirePermission(actor, "worship.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.WorshipCategoryWhereInput = {
    isActive: query.isActive,
  };

  const [rows, total] = await Promise.all([
    prisma.worshipCategory.findMany({
      where,
      include: categoryInclude,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.worshipCategory.count({ where }),
  ]);

  return {
    data: rows.map(toWorshipCategory),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createCategory(
  actor: AuthSession,
  input: WorshipCategoryCreateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  try {
    const category = await prisma.worshipCategory.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        defaultDay: input.defaultDay ?? null,
        defaultTime: input.defaultTime
          ? timeOnlyToUtc(input.defaultTime)
          : null,
        sortOrder: input.sortOrder,
      },
      include: categoryInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "WORSHIP_CATEGORY_CREATED",
      module: "worship",
      entityType: "worship_category",
      entityId: category.id,
      description: "Membuat kategori ibadah",
      metadata: {
        categoryId: category.id,
        code: category.code,
        name: category.name,
        sortOrder: category.sortOrder,
      },
      changes: [
        { fieldName: "code", newValue: category.code },
        { fieldName: "name", newValue: category.name },
        { fieldName: "sortOrder", newValue: category.sortOrder },
      ],
    });

    return toWorshipCategory(category);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "WOR_CATEGORY_CODE_DUPLICATE",
        "Kode kategori sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function updateCategory(
  actor: AuthSession,
  id: string,
  input: WorshipCategoryUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findCategoryOrThrow(id);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.code !== undefined && input.code !== existing.code) {
    const usedBySchedules = await prisma.worshipSchedule.count({
      where: { categoryId: id },
    });

    if (usedBySchedules > 0) {
      throw new ApiError(
        422,
        "WOR_CATEGORY_CODE_IMMUTABLE",
        "Kode kategori tidak dapat diubah.",
      );
    }
  }

  if (input.isActive === false && existing.isActive) {
    const futureSchedules = await prisma.worshipSchedule.count({
      where: {
        categoryId: id,
        status: { in: ["DRAFT", "PUBLISHED"] },
        serviceDate: { gte: dateOnlyToUtc(todayWibDate()) },
      },
    });

    if (futureSchedules > 0) {
      throw new ApiError(
        409,
        "WOR_CATEGORY_IN_USE",
        "Kategori masih dipakai jadwal mendatang.",
        { scheduleCount: futureSchedules },
      );
    }
  }

  try {
    const updated = await prisma.worshipCategory.update({
      where: { id },
      data: {
        ...(input.code !== undefined && input.code !== existing.code
          ? { code: input.code }
          : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.defaultDay !== undefined
          ? { defaultDay: input.defaultDay }
          : {}),
        ...(input.defaultTime !== undefined
          ? {
              defaultTime: input.defaultTime
                ? timeOnlyToUtc(input.defaultTime)
                : null,
            }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
      include: categoryInclude,
    });

    const changes = [
      existing.code !== updated.code
        ? { fieldName: "code", oldValue: existing.code, newValue: updated.code }
        : null,
      existing.name !== updated.name
        ? { fieldName: "name", oldValue: existing.name, newValue: updated.name }
        : null,
      existing.description !== updated.description
        ? {
            fieldName: "description",
            oldValue: existing.description,
            newValue: updated.description,
          }
        : null,
      existing.defaultDay !== updated.defaultDay
        ? {
            fieldName: "defaultDay",
            oldValue: existing.defaultDay,
            newValue: updated.defaultDay,
          }
        : null,
      (existing.defaultTime ? formatTimeOnly(existing.defaultTime) : null) !==
      (updated.defaultTime ? formatTimeOnly(updated.defaultTime) : null)
        ? {
            fieldName: "defaultTime",
            oldValue: existing.defaultTime
              ? formatTimeOnly(existing.defaultTime)
              : null,
            newValue: updated.defaultTime
              ? formatTimeOnly(updated.defaultTime)
              : null,
          }
        : null,
      existing.isActive !== updated.isActive
        ? {
            fieldName: "isActive",
            oldValue: existing.isActive,
            newValue: updated.isActive,
          }
        : null,
      existing.sortOrder !== updated.sortOrder
        ? {
            fieldName: "sortOrder",
            oldValue: existing.sortOrder,
            newValue: updated.sortOrder,
          }
        : null,
    ].filter((change): change is NonNullable<typeof change> => change !== null);

    if (changes.length > 0) {
      await recordAuditBestEffort({
        requestId,
        actor: actorContext(actor),
        action:
          existing.isActive && !updated.isActive
            ? "WORSHIP_CATEGORY_DEACTIVATED"
            : "WORSHIP_CATEGORY_UPDATED",
        module: "worship",
        entityType: "worship_category",
        entityId: updated.id,
        description:
          existing.isActive && !updated.isActive
            ? "Menonaktifkan kategori ibadah"
            : "Mengubah kategori ibadah",
        metadata: {
          categoryId: updated.id,
          code: updated.code,
          name: updated.name,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
        changes,
      });
    }

    return toWorshipCategory(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "WOR_CATEGORY_CODE_DUPLICATE",
        "Kode kategori sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function deactivateCategory(
  actor: AuthSession,
  id: string,
  input: WorshipCategoryDeactivateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findCategoryOrThrow(id);

  if (!existing.isActive) {
    return { id: existing.id, isActive: existing.isActive };
  }

  const futureSchedules = await prisma.worshipSchedule.count({
    where: {
      categoryId: id,
      status: { in: ["DRAFT", "PUBLISHED"] },
      serviceDate: { gte: dateOnlyToUtc(todayWibDate()) },
    },
  });

  if (futureSchedules > 0) {
    throw new ApiError(
      409,
      "WOR_CATEGORY_IN_USE",
      "Kategori masih dipakai jadwal mendatang.",
      { scheduleCount: futureSchedules },
    );
  }

  const updated = await prisma.worshipCategory.update({
    where: { id },
    data: { isActive: false },
    select: { id: true, isActive: true },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_CATEGORY_DEACTIVATED",
    module: "worship",
    entityType: "worship_category",
    entityId: id,
    description: "Menonaktifkan kategori ibadah",
    metadata: {
      categoryId: id,
      code: existing.code,
      name: existing.name,
      reason: input.reason,
    },
    changes: [{ fieldName: "isActive", oldValue: true, newValue: false }],
  });

  return updated;
}

export async function listSchedules(
  actor: AuthSession,
  query: WorshipScheduleListQuery,
) {
  requirePermission(actor, "worship.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const today = todayWibDate();
  const defaults = monthBounds(today);
  const from = query.from ?? defaults.from;
  const to = query.to ?? defaults.to;
  const pagination = getPagination(query);

  if (from > to) {
    throw new ApiError(422, "VALIDATION_ERROR", "Rentang tanggal tidak valid.");
  }

  const where: Prisma.WorshipScheduleWhereInput = {
    serviceDate: {
      gte: dateOnlyToUtc(from),
      lte: dateOnlyToUtc(to),
    },
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.hasAttendance === true
      ? { attendanceSummary: { isNot: null } }
      : query.hasAttendance === false
        ? { attendanceSummary: { is: null } }
        : {}),
    ...(query.preacherMemberId
      ? {
          officers: {
            some: {
              role: "PENGKHOTBAH",
              memberId: query.preacherMemberId,
            },
          },
        }
      : {}),
  };
  const primaryOrder =
    query.sort === "createdAt"
      ? { createdAt: query.order }
      : { serviceDate: query.order };

  const [rows, total] = await Promise.all([
    prisma.worshipSchedule.findMany({
      where,
      include: scheduleListInclude,
      orderBy: [primaryOrder, { startTime: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.worshipSchedule.count({ where }),
  ]);

  return {
    data: rows.map(toWorshipScheduleList),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getSchedule(actor: AuthSession, id: string) {
  requirePermission(actor, "worship.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const schedule = await findScheduleDetailOrThrow(id);

  return toWorshipScheduleDetail(schedule, {
    includeContact: hasManagePermission(actor),
  });
}

export async function createSchedule(
  actor: AuthSession,
  input: WorshipScheduleCreateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  validateScheduleDate(input.serviceDate);
  validateScheduleTime(input.startTime, input.endTime);
  const category = await findCategoryOrThrow(input.categoryId);

  if (!category.isActive) {
    throw new ApiError(
      422,
      "WOR_CATEGORY_INACTIVE",
      "Kategori ibadah tidak aktif.",
    );
  }

  const duplicate = await prisma.worshipSchedule.findFirst({
    where: {
      categoryId: input.categoryId,
      serviceDate: dateOnlyToUtc(input.serviceDate),
      startTime: timeOnlyToUtc(input.startTime),
      status: { not: "CANCELLED" },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new ApiError(
      409,
      "WOR_SCHEDULE_DUPLICATE",
      "Jadwal dengan kategori dan waktu yang sama sudah ada.",
    );
  }

  try {
    const created = await prisma.worshipSchedule.create({
      data: {
        categoryId: input.categoryId,
        serviceDate: dateOnlyToUtc(input.serviceDate),
        startTime: timeOnlyToUtc(input.startTime),
        endTime: timeOnlyToUtc(input.endTime),
        location: input.location,
        theme: input.theme,
        notes: input.notes ?? null,
        createdBy: actor.user.id,
      },
      include: scheduleDetailInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "WORSHIP_SCHEDULE_CREATED",
      module: "worship",
      entityType: "worship_schedule",
      entityId: created.id,
      description: "Membuat jadwal ibadah",
      metadata: {
        scheduleId: created.id,
        categoryId: created.categoryId,
        serviceDate: formatDateOnly(created.serviceDate),
        startTime: formatTimeOnly(created.startTime),
        endTime: formatTimeOnly(created.endTime),
        location: created.location,
        theme: created.theme,
      },
    });

    invalidatePublicCache();
    return toWorshipScheduleDetail(created, { includeContact: true });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "WOR_SCHEDULE_DUPLICATE",
        "Jadwal dengan kategori dan waktu yang sama sudah ada.",
      );
    }

    throw error;
  }
}

export async function updateSchedule(
  actor: AuthSession,
  id: string,
  input: WorshipScheduleUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, id);
    const existing = await findScheduleDetailOrThrow(id, tx);
    assertScheduleMutable(existing.status);
    assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

    const categoryId = input.categoryId ?? existing.categoryId;
    const serviceDate = input.serviceDate ?? formatDateOnly(existing.serviceDate);
    const startTime = input.startTime ?? formatTimeOnly(existing.startTime);
    const endTime = input.endTime ?? formatTimeOnly(existing.endTime);

    validateScheduleDate(serviceDate);
    validateScheduleTime(startTime, endTime);

    if (categoryId !== existing.categoryId) {
      const category = await findCategoryOrThrow(categoryId, tx);

      if (!category.isActive) {
        throw new ApiError(
          422,
          "WOR_CATEGORY_INACTIVE",
          "Kategori ibadah tidak aktif.",
        );
      }
    }

    const slotChanged =
      categoryId !== existing.categoryId ||
      serviceDate !== formatDateOnly(existing.serviceDate) ||
      startTime !== formatTimeOnly(existing.startTime);

    if (slotChanged) {
      const duplicate = await tx.worshipSchedule.findFirst({
        where: {
          id: { not: id },
          categoryId,
          serviceDate: dateOnlyToUtc(serviceDate),
          startTime: timeOnlyToUtc(startTime),
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ApiError(
          409,
          "WOR_SCHEDULE_DUPLICATE",
          "Jadwal dengan kategori dan waktu yang sama sudah ada.",
        );
      }
    }

    const updated = await tx.worshipSchedule.update({
      where: { id },
      data: {
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.serviceDate !== undefined
          ? { serviceDate: dateOnlyToUtc(input.serviceDate) }
          : {}),
        ...(input.startTime !== undefined
          ? { startTime: timeOnlyToUtc(input.startTime) }
          : {}),
        ...(input.endTime !== undefined
          ? { endTime: timeOnlyToUtc(input.endTime) }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.theme !== undefined ? { theme: input.theme } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedBy: actor.user.id,
      },
      include: scheduleDetailInclude,
    });

    const changedFields = [
      "categoryId",
      "serviceDate",
      "startTime",
      "endTime",
      "location",
      "theme",
      "notes",
    ].filter((field) => {
      if (field === "categoryId") {
        return existing.categoryId !== updated.categoryId;
      }

      if (field === "serviceDate") {
        return (
          formatDateOnly(existing.serviceDate) !==
          formatDateOnly(updated.serviceDate)
        );
      }

      if (field === "startTime") {
        return (
          formatTimeOnly(existing.startTime) !== formatTimeOnly(updated.startTime)
        );
      }

      if (field === "endTime") {
        return formatTimeOnly(existing.endTime) !== formatTimeOnly(updated.endTime);
      }

      if (field === "notes") {
        return existing.notes !== updated.notes;
      }

      return existing[field as "location" | "theme"] !==
        updated[field as "location" | "theme"];
    });

    if (changedFields.length === 0) {
      throw new ApiError(
        422,
        "WOR_NO_CHANGES",
        "Tidak ada perubahan untuk disimpan.",
      );
    }

    const revisionFields = changedFields.filter((field) => field !== "notes");
    let revision: { id: string; revisionNumber: number } | null = null;

    if (existing.status === "PUBLISHED" && revisionFields.length > 0) {
      if (!input.reason) {
        throw new ApiError(
          422,
          "WOR_REVISION_REASON_REQUIRED",
          "Alasan revisi wajib diisi.",
        );
      }

      const created = await createRevision(tx, {
        scheduleId: id,
        actorId: actor.user.id,
        changedFields: revisionFields,
        before: scheduleSnapshot(existing),
        after: scheduleSnapshot(updated),
        reason: input.reason,
      });
      revision = { id: created.id, revisionNumber: created.revisionNumber };
    }

    return {
      schedule: updated,
      existing,
      changedFields,
      revision,
      notified: revisionFields.some((field) =>
        ["serviceDate", "startTime", "endTime", "location"].includes(field),
      ),
    };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: result.revision
      ? "WORSHIP_SCHEDULE_REVISED"
      : "WORSHIP_SCHEDULE_UPDATED",
    module: "worship",
    entityType: "worship_schedule",
    entityId: id,
    description: result.revision
      ? "Merevisi jadwal ibadah"
      : "Mengubah jadwal ibadah",
    metadata: {
      scheduleId: id,
      categoryId: result.schedule.categoryId,
      serviceDate: formatDateOnly(result.schedule.serviceDate),
      startTime: formatTimeOnly(result.schedule.startTime),
      endTime: formatTimeOnly(result.schedule.endTime),
      changedFields: result.changedFields,
      ...(result.revision
        ? {
            revisionId: result.revision.id,
            revisionNumber: result.revision.revisionNumber,
            reason: input.reason,
          }
        : {}),
    },
  });

  if (result.notified) {
    const entityName =
      result.schedule.theme ?? result.schedule.category.name;

    await dispatchNotificationBestEffort({
      eventType: "WORSHIP_SCHEDULE_UPDATED",
      module: "worship",
      entityType: "worship_schedule",
      entityId: id,
      dedupeKey: `worship_updated:${id}:${new Date().toISOString().slice(0, 13)}`,
      linkUrl: `/cms/worship/schedules/${id}`,
      variables: {
        entityName,
        action: "Jadwal ibadah diperbarui",
        link: `/cms/worship/schedules/${id}`,
      },
    });
  }

  invalidatePublicCache();

  return {
    ...toWorshipScheduleDetail(result.schedule, { includeContact: true }),
    ...(result.revision ? { revision: result.revision } : {}),
    notified: result.notified,
  };
}

export async function publishSchedule(
  actor: AuthSession,
  id: string,
  requestId: string,
) {
  requirePermission(actor, "worship.publish");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const updated = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, id);
    const existing = await findScheduleDetailOrThrow(id, tx);

    if (existing.status !== "DRAFT") {
      throw new ApiError(
        409,
        "WOR_SCHEDULE_LOCKED",
        "Jadwal ini tidak dapat dipublikasikan dari status saat ini.",
      );
    }

    if (!existing.officers.some((officer) => officer.role === "PENGKHOTBAH")) {
      throw new ApiError(
        422,
        "WOR_PREACHER_REQUIRED",
        "Pengkhotbah wajib diisi sebelum jadwal dipublikasikan.",
      );
    }

    return tx.worshipSchedule.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        updatedBy: actor.user.id,
      },
      select: { id: true, status: true, publishedAt: true },
    });
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_SCHEDULE_PUBLISHED",
    module: "worship",
    entityType: "worship_schedule",
    entityId: id,
    description: "Mempublikasikan jadwal ibadah",
    metadata: {
      scheduleId: id,
      statusFrom: "DRAFT",
      statusTo: "PUBLISHED",
    },
  });

  invalidatePublicCache();

  return {
    id: updated.id,
    status: updated.status,
    publishedAt: updated.publishedAt?.toISOString() ?? null,
  };
}

export async function completeSchedule(
  actor: AuthSession,
  id: string,
  input: WorshipCompleteInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const schedule = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, id);
    const existing = await findScheduleDetailOrThrow(id, tx);

    if (existing.status === "CANCELLED") {
      throw new ApiError(
        409,
        "WOR_SCHEDULE_LOCKED",
        "Jadwal yang sudah dibatalkan tidak dapat diubah.",
      );
    }

    if (existing.status === "COMPLETED") {
      return existing;
    }

    return tx.worshipSchedule.update({
      where: { id },
      data: {
        status: "COMPLETED",
        completedAt: input.completedAt
          ? new Date(input.completedAt)
          : new Date(),
        updatedBy: actor.user.id,
      },
      include: scheduleDetailInclude,
    });
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_SCHEDULE_COMPLETED",
    module: "worship",
    entityType: "worship_schedule",
    entityId: id,
    description: "Menandai jadwal ibadah selesai",
    metadata: {
      scheduleId: id,
      serviceDate: formatDateOnly(schedule.serviceDate),
      statusTo: "COMPLETED",
    },
  });

  invalidatePublicCache();
  return toWorshipScheduleDetail(schedule, { includeContact: true });
}

export async function cancelSchedule(
  actor: AuthSession,
  id: string,
  input: WorshipCancelInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const reason = input.reason;

  if (!reason) {
    throw new ApiError(
      422,
      "WOR_CANCEL_REASON_REQUIRED",
      "Alasan pembatalan wajib diisi.",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, id);
    const existing = await findScheduleDetailOrThrow(id, tx);

    if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
      throw new ApiError(
        409,
        "WOR_SCHEDULE_LOCKED",
        "Jadwal yang sudah selesai atau dibatalkan tidak dapat diubah.",
      );
    }

    const updated = await tx.worshipSchedule.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelReason: reason,
        updatedBy: actor.user.id,
      },
      include: scheduleDetailInclude,
    });

    let revision: { id: string; revisionNumber: number } | null = null;

    if (existing.status === "PUBLISHED") {
      const created = await createRevision(tx, {
        scheduleId: id,
        actorId: actor.user.id,
        changedFields: ["status", "cancelReason"],
        before: scheduleSnapshot(existing),
        after: scheduleSnapshot(updated),
        reason,
      });
      revision = { id: created.id, revisionNumber: created.revisionNumber };
    }

    return { schedule: updated, revision };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_SCHEDULE_CANCELLED",
    module: "worship",
    entityType: "worship_schedule",
    entityId: id,
    description: "Membatalkan jadwal ibadah",
    metadata: {
      scheduleId: id,
      serviceDate: formatDateOnly(result.schedule.serviceDate),
      statusTo: "CANCELLED",
      reason,
      ...(result.revision
        ? {
            revisionId: result.revision.id,
            revisionNumber: result.revision.revisionNumber,
          }
        : {}),
    },
  });

  await dispatchNotificationBestEffort({
    eventType: "WORSHIP_SCHEDULE_CANCELLED",
    module: "worship",
    entityType: "worship_schedule",
    entityId: id,
    dedupeKey: `worship_cancelled:${id}`,
    linkUrl: `/cms/worship/schedules/${id}`,
    variables: {
      entityName: result.schedule.theme ?? result.schedule.category.name,
      action: "Jadwal ibadah dibatalkan",
      link: `/cms/worship/schedules/${id}`,
    },
  });

  invalidatePublicCache();

  return {
    ...toWorshipScheduleDetail(result.schedule, { includeContact: true }),
    ...(result.revision ? { revision: result.revision } : {}),
    notified: true,
  };
}

export async function addOfficer(
  actor: AuthSession,
  scheduleId: string,
  input: WorshipOfficerCreateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, scheduleId);
    const schedule = await findScheduleDetailOrThrow(scheduleId, tx);
    assertScheduleMutable(schedule.status);

    const identity = await resolveOfficerIdentity(tx, input);
    await assertOfficerMemberUnique(tx, scheduleId, identity.memberId);
    await assertOfficerCapacity(tx, scheduleId, input.role);

    const before = await getOfficerRows(tx, scheduleId);
    const officer = await tx.worshipOfficer.create({
      data: {
        scheduleId,
        role: input.role,
        memberId: identity.memberId,
        externalName: identity.externalName,
        externalOrigin: identity.externalOrigin,
        externalContact: identity.externalContact,
        note: input.note ?? null,
        sortOrder: input.sortOrder,
        createdBy: actor.user.id,
      },
      include: { member: officerMemberSelect },
    });

    let revision: { id: string; revisionNumber: number } | null = null;

    if (schedule.status === "PUBLISHED") {
      if (!input.reason) {
        throw new ApiError(
          422,
          "WOR_REVISION_REASON_REQUIRED",
          "Alasan revisi wajib diisi.",
        );
      }

      const after = await getOfficerRows(tx, scheduleId);
      const created = await createRevision(tx, {
        scheduleId,
        actorId: actor.user.id,
        changedFields: ["officers"],
        before: officerSnapshot(before),
        after: officerSnapshot(after),
        reason: input.reason,
      });
      revision = { id: created.id, revisionNumber: created.revisionNumber };
    }

    return { officer, revision };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_OFFICER_ADDED",
    module: "worship",
    entityType: "worship_officer",
    entityId: result.officer.id,
    description: "Menambahkan petugas ibadah",
    metadata: {
      scheduleId,
      officerId: result.officer.id,
      officerRole: result.officer.role,
      ...(result.revision
        ? {
            revisionId: result.revision.id,
            revisionNumber: result.revision.revisionNumber,
          }
        : {}),
    },
  });

  invalidatePublicCache();
  return toWorshipOfficer(result.officer, { includeContact: true });
}

export async function updateOfficer(
  actor: AuthSession,
  scheduleId: string,
  officerId: string,
  input: WorshipOfficerUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, scheduleId);
    const schedule = await findScheduleDetailOrThrow(scheduleId, tx);
    assertScheduleMutable(schedule.status);

    const existing = await tx.worshipOfficer.findFirst({
      where: { id: officerId, scheduleId },
      include: { member: officerMemberSelect },
    });

    if (!existing) {
      throw new ApiError(
        404,
        "WOR_OFFICER_NOT_FOUND",
        "Petugas ibadah tidak ditemukan.",
      );
    }

    const role = input.role ?? existing.role;
    const identity = await resolveOfficerIdentity(tx, input, existing);

    await assertOfficerMemberUnique(
      tx,
      scheduleId,
      identity.memberId,
      officerId,
    );

    if (role !== existing.role) {
      await assertOfficerCapacity(tx, scheduleId, role, officerId);
    }

    const changedFields = [
      input.role !== undefined && role !== existing.role ? "role" : null,
      input.memberId !== undefined ||
      input.externalName !== undefined ||
      input.externalOrigin !== undefined ||
      input.externalContact !== undefined
        ? "identity"
        : null,
      input.note !== undefined && input.note !== existing.note ? "note" : null,
      input.sortOrder !== undefined && input.sortOrder !== existing.sortOrder
        ? "sortOrder"
        : null,
    ].filter((field): field is string => field !== null);

    if (changedFields.length === 0) {
      throw new ApiError(
        422,
        "WOR_NO_CHANGES",
        "Tidak ada perubahan untuk disimpan.",
      );
    }

    const before = await getOfficerRows(tx, scheduleId);
    const officer = await tx.worshipOfficer.update({
      where: { id: officerId },
      data: {
        ...(input.role !== undefined ? { role: input.role } : {}),
        memberId: identity.memberId,
        externalName: identity.externalName,
        externalOrigin: identity.externalOrigin,
        externalContact: identity.externalContact,
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      include: { member: officerMemberSelect },
    });

    let revision: { id: string; revisionNumber: number } | null = null;
    const revisionFields = changedFields.filter((field) => field !== "sortOrder");

    if (schedule.status === "PUBLISHED" && revisionFields.length > 0) {
      if (!input.reason) {
        throw new ApiError(
          422,
          "WOR_REVISION_REASON_REQUIRED",
          "Alasan revisi wajib diisi.",
        );
      }

      const after = await getOfficerRows(tx, scheduleId);
      const created = await createRevision(tx, {
        scheduleId,
        actorId: actor.user.id,
        changedFields: ["officers", ...revisionFields],
        before: officerSnapshot(before),
        after: officerSnapshot(after),
        reason: input.reason,
      });
      revision = { id: created.id, revisionNumber: created.revisionNumber };
    }

    return { officer, revision, changedFields };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_OFFICER_UPDATED",
    module: "worship",
    entityType: "worship_officer",
    entityId: officerId,
    description: "Mengubah petugas ibadah",
    metadata: {
      scheduleId,
      officerId,
      officerRole: result.officer.role,
      changedFields: result.changedFields,
      ...(result.revision
        ? {
            revisionId: result.revision.id,
            revisionNumber: result.revision.revisionNumber,
          }
        : {}),
    },
  });

  invalidatePublicCache();
  return toWorshipOfficer(result.officer, { includeContact: true });
}

export async function removeOfficer(
  actor: AuthSession,
  scheduleId: string,
  officerId: string,
  query: WorshipOfficerDeleteQuery,
  requestId: string,
) {
  requirePermission(actor, "worship.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, scheduleId);
    const schedule = await findScheduleDetailOrThrow(scheduleId, tx);
    assertScheduleMutable(schedule.status);

    const existing = await tx.worshipOfficer.findFirst({
      where: { id: officerId, scheduleId },
      include: { member: officerMemberSelect },
    });

    if (!existing) {
      throw new ApiError(
        404,
        "WOR_OFFICER_NOT_FOUND",
        "Petugas ibadah tidak ditemukan.",
      );
    }

    const before = await getOfficerRows(tx, scheduleId);
    await tx.worshipOfficer.delete({ where: { id: officerId } });

    let revision: { id: string; revisionNumber: number } | null = null;

    if (schedule.status === "PUBLISHED") {
      if (!query.reason) {
        throw new ApiError(
          422,
          "WOR_REVISION_REASON_REQUIRED",
          "Alasan revisi wajib diisi.",
        );
      }

      const after = await getOfficerRows(tx, scheduleId);
      const created = await createRevision(tx, {
        scheduleId,
        actorId: actor.user.id,
        changedFields: ["officers"],
        before: officerSnapshot(before),
        after: officerSnapshot(after),
        reason: query.reason,
      });
      revision = { id: created.id, revisionNumber: created.revisionNumber };
    }

    return { existing, revision };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_OFFICER_REMOVED",
    module: "worship",
    entityType: "worship_officer",
    entityId: officerId,
    description: "Menghapus petugas ibadah",
    metadata: {
      scheduleId,
      officerId,
      officerRole: result.existing.role,
      ...(result.revision
        ? {
            revisionId: result.revision.id,
            revisionNumber: result.revision.revisionNumber,
          }
        : {}),
    },
  });

  invalidatePublicCache();
  return { id: officerId };
}

export async function listRevisions(
  actor: AuthSession,
  scheduleId: string,
  query: WorshipRevisionListQuery,
) {
  requirePermission(actor, "worship.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const schedule = await prisma.worshipSchedule.findUnique({
    where: { id: scheduleId },
    select: { id: true },
  });

  if (!schedule) {
    throw new ApiError(
      404,
      "WOR_SCHEDULE_NOT_FOUND",
      "Jadwal ibadah tidak ditemukan.",
    );
  }

  const pagination = getPagination(query);
  const where: Prisma.ScheduleRevisionWhereInput = { scheduleId };

  const [rows, total] = await Promise.all([
    prisma.scheduleRevision.findMany({
      where,
      include: revisionInclude,
      orderBy: { revisionNumber: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.scheduleRevision.count({ where }),
  ]);

  return {
    data: rows.map(toScheduleRevision),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function recordAttendance(
  actor: AuthSession,
  scheduleId: string,
  input: WorshipAttendanceCreateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.attendance.record");
  await enforceRateLimit(actor, "mutate", 60, 60);
  assertAttendanceCounts(input.memberCount, input.guestCount);

  const attendance = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, scheduleId);
    const schedule = await tx.worshipSchedule.findUnique({
      where: { id: scheduleId },
      select: {
        id: true,
        serviceDate: true,
        status: true,
        attendanceSummary: { select: { id: true } },
      },
    });

    if (!schedule) {
      throw new ApiError(
        404,
        "WOR_SCHEDULE_NOT_FOUND",
        "Jadwal ibadah tidak ditemukan.",
      );
    }

    if (schedule.status === "CANCELLED") {
      throw new ApiError(
        422,
        "WOR_ATTENDANCE_CANCELLED",
        "Jadwal dibatalkan, kehadiran tidak dapat dicatat.",
      );
    }

    if (formatDateOnly(schedule.serviceDate) > todayWibDate()) {
      throw new ApiError(
        422,
        "WOR_ATTENDANCE_FUTURE",
        "Kehadiran belum dapat dicatat untuk jadwal mendatang.",
      );
    }

    if (schedule.attendanceSummary) {
      throw new ApiError(
        409,
        "WOR_ATTENDANCE_EXISTS",
        "Rekap kehadiran untuk jadwal ini sudah ada.",
      );
    }

    const created = await tx.worshipAttendanceSummary.create({
      data: {
        scheduleId,
        memberCount: input.memberCount,
        guestCount: input.guestCount,
        notes: input.notes ?? null,
        recordedBy: actor.user.id,
      },
      include: {
        recordedByUser: { select: { id: true, fullName: true } },
      },
    });

    if (schedule.status !== "COMPLETED") {
      await tx.worshipSchedule.update({
        where: { id: scheduleId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          updatedBy: actor.user.id,
        },
      });
    }

    return created;
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_ATTENDANCE_RECORDED",
    module: "worship",
    entityType: "worship_attendance_summary",
    entityId: attendance.id,
    description: "Mencatat rekap kehadiran ibadah",
    metadata: {
      scheduleId,
      attendanceId: attendance.id,
      memberCount: attendance.memberCount,
      guestCount: attendance.guestCount,
      totalCount: attendance.totalCount,
    },
  });

  invalidatePublicCache();

  return {
    scheduleId,
    ...toWorshipAttendance(attendance),
  };
}

export async function updateAttendance(
  actor: AuthSession,
  scheduleId: string,
  input: WorshipAttendanceUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "worship.attendance.record");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockSchedule(tx, scheduleId);
    const schedule = await tx.worshipSchedule.findUnique({
      where: { id: scheduleId },
      select: { id: true, status: true },
    });

    if (!schedule) {
      throw new ApiError(
        404,
        "WOR_SCHEDULE_NOT_FOUND",
        "Jadwal ibadah tidak ditemukan.",
      );
    }

    if (schedule.status === "CANCELLED") {
      throw new ApiError(
        422,
        "WOR_ATTENDANCE_CANCELLED",
        "Jadwal dibatalkan, kehadiran tidak dapat dicatat.",
      );
    }

    const existing = await tx.worshipAttendanceSummary.findUnique({
      where: { scheduleId },
      include: {
        recordedByUser: { select: { id: true, fullName: true } },
      },
    });

    if (!existing) {
      throw new ApiError(
        404,
        "WOR_ATTENDANCE_NOT_FOUND",
        "Rekap kehadiran belum dicatat.",
      );
    }

    assertStaleData(
      input.expectedUpdatedAt,
      existing.updatedAt ?? existing.recordedAt,
    );

    const memberCount = input.memberCount ?? existing.memberCount;
    const guestCount = input.guestCount ?? existing.guestCount;
    assertAttendanceCounts(memberCount, guestCount);

    const sevenDays = 7 * 24 * 60 * 60 * 1000;

    if (
      Date.now() - existing.recordedAt.getTime() > sevenDays &&
      !input.reason
    ) {
      throw new ApiError(
        422,
        "VALIDATION_ERROR",
        "Alasan wajib diisi untuk perubahan setelah 7 hari.",
      );
    }

    const updated = await tx.worshipAttendanceSummary.update({
      where: { scheduleId },
      data: {
        memberCount,
        guestCount,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.reason ? { lastChangeReason: input.reason } : {}),
        updatedBy: actor.user.id,
        updatedAt: new Date(),
      },
      include: {
        recordedByUser: { select: { id: true, fullName: true } },
      },
    });

    return { existing, updated };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "WORSHIP_ATTENDANCE_UPDATED",
    module: "worship",
    entityType: "worship_attendance_summary",
    entityId: result.updated.id,
    description: "Mengubah rekap kehadiran ibadah",
    metadata: {
      scheduleId,
      attendanceId: result.updated.id,
      memberCount: result.updated.memberCount,
      guestCount: result.updated.guestCount,
      totalCount: result.updated.totalCount,
      ...(input.reason ? { reason: input.reason } : {}),
    },
    changes: [
      {
        fieldName: "memberCount",
        oldValue: result.existing.memberCount,
        newValue: result.updated.memberCount,
      },
      {
        fieldName: "guestCount",
        oldValue: result.existing.guestCount,
        newValue: result.updated.guestCount,
      },
      {
        fieldName: "totalCount",
        oldValue: result.existing.totalCount,
        newValue: result.updated.totalCount,
      },
    ],
  });

  return {
    scheduleId,
    ...toWorshipAttendance(result.updated),
  };
}

export async function getWorshipReport(
  actor: AuthSession,
  query: WorshipReportQuery,
) {
  requirePermission(actor, "worship.read");
  await enforceRateLimit(actor, "read", 300, 60);
  const range = reportRange(query);

  const rows = await prisma.worshipSchedule.findMany({
    where: {
      serviceDate: {
        gte: dateOnlyToUtc(range.from),
        lte: dateOnlyToUtc(range.to),
      },
      status: { in: ["PUBLISHED", "COMPLETED", "CANCELLED"] },
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    },
    include: {
      category: { select: { name: true } },
      attendanceSummary: { select: { totalCount: true } },
    },
    orderBy: [{ serviceDate: "asc" }, { startTime: "asc" }],
  });

  const activeRows = rows.filter((row) => row.status !== "CANCELLED");
  const totalAttendance = activeRows.reduce(
    (total, row) => total + (row.attendanceSummary?.totalCount ?? 0),
    0,
  );
  const completedWithoutAttendance = activeRows.filter(
    (row) => row.attendanceSummary === null,
  ).length;
  const scheduleCount = activeRows.length;

  const groups = new Map<
    string,
    { scheduleCount: number; totalAttendance: number }
  >();

  for (const row of activeRows) {
    const key = reportKey(row, query.groupBy);
    const current = groups.get(key) ?? {
      scheduleCount: 0,
      totalAttendance: 0,
    };
    current.scheduleCount += 1;
    current.totalAttendance += row.attendanceSummary?.totalCount ?? 0;
    groups.set(key, current);
  }

  return {
    summary: {
      scheduleCount,
      cancelledCount: rows.length - activeRows.length,
      completedWithoutAttendance,
      totalAttendance,
      averageAttendance: scheduleCount
        ? roundOne(totalAttendance / scheduleCount)
        : 0,
    },
    groups: Array.from(groups.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => ({
        key,
        scheduleCount: value.scheduleCount,
        totalAttendance: value.totalAttendance,
        averageAttendance: value.scheduleCount
          ? roundOne(value.totalAttendance / value.scheduleCount)
          : 0,
      })),
  };
}

function safeSpreadsheetCell(value: string | null | undefined): string {
  const text = value ?? "";

  if (/^[=@\t\r]/.test(text)) {
    return `'${text}`;
  }

  return text;
}

function csvCell(value: string | null | undefined): string {
  return `"${safeSpreadsheetCell(value).replace(/"/g, '""')}"`;
}

const reportHeaders = [
  "Tanggal",
  "Kategori",
  "Tema",
  "Lokasi",
  "Jumlah Anggota",
  "Jumlah Tamu",
  "Total",
  "Status",
];

function reportValues(row: {
  serviceDate: Date;
  category: { name: string };
  theme: string;
  location: string;
  attendanceSummary: { memberCount: number; guestCount: number; totalCount: number } | null;
  status: string;
}): string[] {
  return [
    formatDateOnly(row.serviceDate),
    row.category.name,
    row.theme,
    row.location,
    String(row.attendanceSummary?.memberCount ?? 0),
    String(row.attendanceSummary?.guestCount ?? 0),
    String(row.attendanceSummary?.totalCount ?? 0),
    row.status,
  ];
}

function buildReportCsv(
  rows: Array<Parameters<typeof reportValues>[0]>,
): Buffer {
  const lines = [
    reportHeaders.map(csvCell).join(","),
    ...rows.map((row) => reportValues(row).map(csvCell).join(",")),
  ];

  return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
}

async function buildReportXlsx(
  rows: Array<Parameters<typeof reportValues>[0]>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Laporan Ibadah");

  sheet.columns = reportHeaders.map((header) => ({
    header,
    key: header,
    width: Math.max(14, Math.min(38, header.length + 10)),
  }));

  for (const row of rows) {
    const values = reportValues(row).map(safeSpreadsheetCell);
    sheet.addRow(
      Object.fromEntries(
        reportHeaders.map((header, index) => [header, values[index]]),
      ),
    );
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function reportFilename(format: "CSV" | "XLSX"): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15);

  return `worship-report-${stamp}.${format.toLowerCase()}`;
}

export async function exportWorshipReport(
  actor: AuthSession,
  query: WorshipReportExportQuery,
  requestId: string,
) {
  requirePermission(actor, "worship.read");
  requirePermission(actor, "reporting.export");
  await enforceRateLimit(actor, "export", 10, 60 * 60);

  if (query.format === "PDF") {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Format PDF belum tersedia. Gunakan CSV atau XLSX.",
    );
  }

  const range = reportRange(query);
  const rows = await prisma.worshipSchedule.findMany({
    where: {
      serviceDate: {
        gte: dateOnlyToUtc(range.from),
        lte: dateOnlyToUtc(range.to),
      },
      status: { in: ["PUBLISHED", "COMPLETED", "CANCELLED"] },
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    },
    include: {
      category: { select: { name: true } },
      attendanceSummary: {
        select: { memberCount: true, guestCount: true, totalCount: true },
      },
    },
    orderBy: [{ serviceDate: "asc" }, { startTime: "asc" }],
    take: MAX_EXPORT_ROWS + 1,
  });

  if (rows.length > MAX_EXPORT_ROWS) {
    throw new ApiError(
      422,
      "REPORT_TOO_LARGE",
      "Data terlalu besar. Persempit rentang tanggal.",
    );
  }

  const format = query.format;
  const buffer =
    format === "CSV"
      ? buildReportCsv(rows)
      : await buildReportXlsx(rows);

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "REPORT_EXPORTED",
    module: "worship",
    entityType: "worship_schedule",
    description: "Export laporan ibadah",
    metadata: {
      reportFrom: range.from,
      reportTo: range.to,
      rowCount: rows.length,
      format,
    },
  });

  return {
    buffer,
    filename: reportFilename(format),
    contentType:
      format === "CSV"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}

async function loadPublicWorshipSchedules(input: {
  from: string;
  to: string;
  categoryCode: string | undefined;
  limit: number;
}) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  return prisma.worshipSchedule.findMany({
    where: {
      status: "PUBLISHED",
      serviceDate: {
        gte: dateOnlyToUtc(input.from),
        lte: dateOnlyToUtc(input.to),
      },
      ...(input.categoryCode
        ? { category: { code: input.categoryCode } }
        : {}),
    },
    include: {
      category: { select: { name: true } },
      officers: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          member: { select: { fullName: true } },
        },
      },
    },
    orderBy: [{ serviceDate: "asc" }, { startTime: "asc" }],
    take: input.limit,
  });
}

export async function readPublicWorshipSchedules(query: WorshipPublicQuery) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const today = todayWibDate();
  const from = query.from && query.from > today ? query.from : today;
  const to = query.to ?? addDays(from, 30);

  if (to < from) {
    throw new ApiError(422, "VALIDATION_ERROR", "Rentang tanggal tidak valid.");
  }

  if (to > addDays(from, PUBLIC_MAX_RANGE_DAYS)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Rentang jadwal publik maksimal 90 hari.",
    );
  }

  const schedules = await loadPublicWorshipSchedules({
    from,
    to,
    categoryCode: query.categoryCode,
    limit: query.limit,
  });

  return schedules.map(toWorshipPublicSchedule);
}

export async function getPublicWorshipSchedules(
  query: WorshipPublicQuery,
  ip: string | null,
) {
  await enforcePublicRateLimit(ip);
  return readPublicWorshipSchedules(query);
}

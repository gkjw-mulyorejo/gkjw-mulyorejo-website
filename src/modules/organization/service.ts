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
import { dateOnlyToUtc, formatDateOnly } from "@/modules/members/normalize";
import {
  toOrganizationAssignment,
  toOrganizationPeriod,
  toOrganizationPosition,
  toPastorAssignment,
} from "./serializers";
import type {
  AssignmentCreateInput,
  AssignmentEndInput,
  AssignmentListQuery,
  PastorCreateInput,
  PastorEndInput,
  PastorListQuery,
  PastorUpdateInput,
  PeriodActivateInput,
  PeriodCreateInput,
  PeriodListQuery,
  PeriodPublishInput,
  PeriodUpdateInput,
  PositionCreateInput,
  PositionDeactivateInput,
  PositionListQuery,
  PositionUpdateInput,
} from "./schemas";

const PUBLIC_CACHE_TAG = "organization-public";

const positionInclude = {
  _count: {
    select: {
      assignments: {
        where: { isActive: true },
      },
    },
  },
} satisfies Prisma.OrganizationPositionInclude;

const periodInclude = {
  _count: {
    select: { assignments: true },
  },
} satisfies Prisma.OrganizationPeriodInclude;

const assignmentInclude = {
  period: {
    select: {
      id: true,
      name: true,
      startDate: true,
      endDate: true,
    },
  },
  position: {
    select: {
      id: true,
      code: true,
      name: true,
      level: true,
      maxHolders: true,
    },
  },
  member: {
    select: {
      id: true,
      memberNumber: true,
      fullName: true,
      status: true,
    },
  },
} satisfies Prisma.OrganizationAssignmentInclude;

const pastorInclude = {
  member: {
    select: {
      id: true,
      memberNumber: true,
      fullName: true,
      status: true,
    },
  },
} satisfies Prisma.PastorAssignmentInclude;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

async function enforceRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `organization:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan data organisasi. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `organization:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, 100);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan struktur organisasi. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function invalidatePublicCache(): void {
  try {
    revalidateTag(PUBLIC_CACHE_TAG, "max");
  } catch {
    // Cache tag hanya tersedia di konteks request Next.js; mutasi tetap tersimpan.
  }
}

function assertStaleData(expectedUpdatedAt: string, actual: Date): void {
  if (Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000) {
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

async function lockOrganizationPeriods(
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.$queryRaw<Array<{ locked: number }>>(
    Prisma.sql`
      SELECT 1 AS "locked"
      FROM (
        SELECT pg_advisory_xact_lock(hashtext('organization_periods_overlap'))
      ) AS "lock"
    `,
  );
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

function validatePeriodRange(startDate: string, endDate: string): void {
  if (startDate < "2000-01-01") {
    throw new ApiError(422, "VALIDATION_ERROR", "Tanggal mulai tidak valid.", [
      {
        field: "startDate",
        code: "DATE_INVALID",
        message: "Tanggal mulai tidak valid.",
      },
    ]);
  }

  if (endDate <= startDate) {
    throw new ApiError(
      422,
      "ORG_PERIOD_DATE_INVALID",
      "Tanggal akhir harus setelah tanggal mulai.",
    );
  }

  if (endDate > addYears(startDate, 10)) {
    throw new ApiError(
      422,
      "ORG_PERIOD_TOO_LONG",
      "Rentang periode maksimal 10 tahun.",
    );
  }
}

async function findPeriodOrThrow(id: string) {
  const period = await prisma.organizationPeriod.findUnique({
    where: { id },
    include: periodInclude,
  });

  if (!period) {
    throw new ApiError(404, "ORG_PERIOD_NOT_FOUND", "Periode tidak ditemukan.");
  }

  return period;
}

async function findPositionOrThrow(id: string) {
  const position = await prisma.organizationPosition.findUnique({
    where: { id },
    include: positionInclude,
  });

  if (!position) {
    throw new ApiError(404, "ORG_POSITION_NOT_FOUND", "Posisi tidak ditemukan.");
  }

  return position;
}

async function findAssignmentOrThrow(id: string) {
  const assignment = await prisma.organizationAssignment.findUnique({
    where: { id },
    include: assignmentInclude,
  });

  if (!assignment) {
    throw new ApiError(
      404,
      "ORG_ASSIGNMENT_NOT_FOUND",
      "Penugasan tidak ditemukan.",
    );
  }

  return assignment;
}

async function findPastorOrThrow(id: string) {
  const pastor = await prisma.pastorAssignment.findUnique({
    where: { id },
    include: pastorInclude,
  });

  if (!pastor) {
    throw new ApiError(
      404,
      "ORG_PASTOR_NOT_FOUND",
      "Penugasan pendeta tidak ditemukan.",
    );
  }

  return pastor;
}

function assertAssignmentDates(
  period: { startDate: Date; endDate: Date },
  startDate: string,
  endDate: string | null | undefined,
): void {
  const periodStart = formatDateOnly(period.startDate);
  const periodEnd = formatDateOnly(period.endDate);

  if (startDate < periodStart || startDate > periodEnd) {
    throw new ApiError(
      422,
      "ORG_ASSIGNMENT_OUTSIDE_PERIOD",
      "Tanggal penugasan harus di dalam periode.",
    );
  }

  if (endDate && endDate < startDate) {
    throw new ApiError(
      422,
      "ORG_ASSIGNMENT_DATE_INVALID",
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
    );
  }

  if (endDate && endDate > periodEnd) {
    throw new ApiError(
      422,
      "ORG_ASSIGNMENT_OUTSIDE_PERIOD",
      "Tanggal penugasan harus di dalam periode.",
    );
  }
}

function validatePastorDates(
  startDate: string,
  endDate: string | null | undefined,
): void {
  if (startDate < "2000-01-01") {
    throw new ApiError(422, "VALIDATION_ERROR", "Tanggal mulai tidak valid.", [
      {
        field: "startDate",
        code: "DATE_INVALID",
        message: "Tanggal mulai tidak valid.",
      },
    ]);
  }

  if (endDate && endDate < startDate) {
    throw new ApiError(
      422,
      "ORG_PASTOR_DATE_INVALID",
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
    );
  }
}

async function assertMemberActive(memberId: string | null | undefined) {
  if (!memberId) {
    return null;
  }

  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: { id: true, fullName: true, status: true },
  });

  if (!member) {
    throw new ApiError(404, "ORG_MEMBER_NOT_FOUND", "Data anggota tidak ditemukan.");
  }

  if (member.status !== "ACTIVE") {
    throw new ApiError(422, "ORG_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
  }

  return member;
}

function assignmentConflictError(
  current: {
    id: string;
    position: { name: string };
    period: { name: string };
  },
): ApiError {
  return new ApiError(
    409,
    "ORG_ASSIGNMENT_CONFLICT",
    "Anggota sudah menjabat posisi struktural lain.",
    [
      {
        field: "memberId",
        code: "CURRENT_POSITION",
        message: `${current.position.name} pada ${current.period.name}.`,
      },
    ],
  );
}

function assignmentDuplicateError(): ApiError {
  return new ApiError(
    409,
    "ORG_ASSIGNMENT_DUPLICATE",
    "Anggota sudah ditugaskan pada posisi ini.",
  );
}

async function assertNoActiveJemaat(
  type: "PENDETA_JEMAAT" | "PENDETA_PEMBANTU" | "PENDETA_TAMU",
  isActive: boolean,
  excludeId?: string,
): Promise<void> {
  if (type !== "PENDETA_JEMAAT" || !isActive) {
    return;
  }

  const existing = await prisma.pastorAssignment.findFirst({
    where: {
      type: "PENDETA_JEMAAT",
      isActive: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(
      409,
      "ORG_PASTOR_ACTIVE_EXISTS",
      "Sudah ada pendeta jemaat aktif.",
    );
  }
}

export async function listPositions(actor: AuthSession, query: PositionListQuery) {
  requirePermission(actor, "organization.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.OrganizationPositionWhereInput = {
    isActive: query.isActive,
    ...(query.level ? { level: query.level } : {}),
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: "insensitive" } },
            { name: { contains: query.search, mode: "insensitive" } },
            { description: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.OrganizationPositionOrderByWithRelationInput =
    query.sort === "name"
      ? { name: query.order }
      : query.sort === "code"
        ? { code: query.order }
        : { sortOrder: query.order };

  const [rows, total] = await Promise.all([
    prisma.organizationPosition.findMany({
      where,
      include: positionInclude,
      orderBy: [orderBy, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.organizationPosition.count({ where }),
  ]);

  return {
    data: rows.map(toOrganizationPosition),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createPosition(
  actor: AuthSession,
  input: PositionCreateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  try {
    const position = await prisma.organizationPosition.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        level: input.level,
        maxHolders: input.maxHolders,
        isPublic: input.isPublic,
        sortOrder: input.sortOrder,
      },
      include: positionInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "ORG_POSITION_CREATED",
      module: "organization",
      entityType: "organization_position",
      entityId: position.id,
      description: "Membuat posisi organisasi",
      metadata: {
        positionId: position.id,
        code: position.code,
        name: position.name,
        level: position.level,
        maxHolders: position.maxHolders,
        isActive: position.isActive,
        isPublic: position.isPublic,
      },
      changes: [
        { fieldName: "code", newValue: position.code },
        { fieldName: "name", newValue: position.name },
        { fieldName: "maxHolders", newValue: position.maxHolders },
        { fieldName: "isPublic", newValue: position.isPublic },
      ],
    });

    return toOrganizationPosition(position);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_POSITION_CODE_DUPLICATE",
        "Kode posisi sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function updatePosition(
  actor: AuthSession,
  id: string,
  input: PositionUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPositionOrThrow(id);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const [allAssignments, activeHolders] = await Promise.all([
    prisma.organizationAssignment.count({ where: { positionId: id } }),
    prisma.organizationAssignment.count({
      where: { positionId: id, isActive: true },
    }),
  ]);

  if (input.code !== undefined && input.code !== existing.code && allAssignments > 0) {
    throw new ApiError(
      422,
      "ORG_POSITION_CODE_IMMUTABLE",
      "Kode posisi tidak dapat diubah setelah ada penugasan.",
    );
  }

  if (
    input.maxHolders !== undefined &&
    input.maxHolders < activeHolders
  ) {
    throw new ApiError(
      422,
      "ORG_POSITION_CAPACITY_BELOW_USAGE",
      "Kapasitas lebih kecil dari jumlah pemegang aktif.",
    );
  }

  if (input.isActive === false && activeHolders > 0) {
    throw new ApiError(
      409,
      "ORG_POSITION_IN_USE",
      "Posisi masih dipakai pada penugasan aktif.",
      { activeHolderCount: activeHolders },
    );
  }

  try {
    const updated = await prisma.organizationPosition.update({
      where: { id },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.maxHolders !== undefined
          ? { maxHolders: input.maxHolders }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      include: positionInclude,
    });

    const changedFields = [
      "code",
      "name",
      "description",
      "level",
      "maxHolders",
      "isActive",
      "isPublic",
      "sortOrder",
    ] as const;
    const changes = changedFields.flatMap((field) =>
      existing[field] !== updated[field]
        ? [
            {
              fieldName: field,
              oldValue: existing[field],
              newValue: updated[field],
            },
          ]
        : [],
    );

    if (changes.length > 0) {
      await recordAuditBestEffort({
        requestId,
        actor: actorContext(actor),
        action: "ORG_POSITION_UPDATED",
        module: "organization",
        entityType: "organization_position",
        entityId: updated.id,
        description: "Mengubah posisi organisasi",
        metadata: {
          positionId: updated.id,
          code: updated.code,
          name: updated.name,
          maxHolders: updated.maxHolders,
          isActive: updated.isActive,
          isPublic: updated.isPublic,
        },
        changes,
      });
    }

    return toOrganizationPosition(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_POSITION_CODE_DUPLICATE",
        "Kode posisi sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function deactivatePosition(
  actor: AuthSession,
  id: string,
  input: PositionDeactivateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPositionOrThrow(id);

  if (!existing.isActive) {
    return toOrganizationPosition(existing);
  }

  if (existing._count.assignments > 0) {
    throw new ApiError(
      409,
      "ORG_POSITION_IN_USE",
      "Posisi masih dipakai pada penugasan aktif.",
      { activeHolderCount: existing._count.assignments },
    );
  }

  const updated = await prisma.organizationPosition.update({
    where: { id },
    data: { isActive: false },
    include: positionInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "ORG_POSITION_UPDATED",
    module: "organization",
    entityType: "organization_position",
    entityId: updated.id,
    description: "Menonaktifkan posisi organisasi",
    metadata: {
      positionId: updated.id,
      code: updated.code,
      name: updated.name,
      isActive: updated.isActive,
      reason: input.reason,
    },
    changes: [{ fieldName: "isActive", oldValue: true, newValue: false }],
  });

  return toOrganizationPosition(updated);
}

export async function listPeriods(actor: AuthSession, query: PeriodListQuery) {
  requirePermission(actor, "organization.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const yearStart = query.year ? new Date(Date.UTC(query.year, 0, 1)) : undefined;
  const yearEnd = query.year ? new Date(Date.UTC(query.year, 11, 31)) : undefined;
  const where: Prisma.OrganizationPeriodWhereInput = {
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.isPublished !== undefined
      ? { isPublished: query.isPublished }
      : {}),
    ...(yearStart && yearEnd
      ? {
          startDate: { lte: yearEnd },
          endDate: { gte: yearStart },
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.organizationPeriod.findMany({
      where,
      include: periodInclude,
      orderBy: [{ startDate: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.organizationPeriod.count({ where }),
  ]);

  return {
    data: rows.map(toOrganizationPeriod),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createPeriod(
  actor: AuthSession,
  input: PeriodCreateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);
  validatePeriodRange(input.startDate, input.endDate);

  const startDate = dateOnlyToUtc(input.startDate);
  const endDate = dateOnlyToUtc(input.endDate);

  try {
    const period = await prisma.$transaction(async (tx) => {
      await lockOrganizationPeriods(tx);

      const overlap = await tx.organizationPeriod.findFirst({
        where: {
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { id: true },
      });

      if (overlap) {
        throw new ApiError(
          409,
          "ORG_PERIOD_OVERLAP",
          "Periode tumpang tindih dengan periode lain.",
        );
      }

      return tx.organizationPeriod.create({
        data: {
          name: input.name,
          startDate,
          endDate,
          createdBy: actor.user.id,
        },
        include: periodInclude,
      });
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "ORG_PERIOD_CREATED",
      module: "organization",
      entityType: "organization_period",
      entityId: period.id,
      description: "Membuat periode organisasi",
      metadata: {
        periodId: period.id,
        name: period.name,
        startDate: input.startDate,
        endDate: input.endDate,
      },
      changes: [
        { fieldName: "name", newValue: period.name },
        { fieldName: "startDate", newValue: input.startDate },
        { fieldName: "endDate", newValue: input.endDate },
      ],
    });

    return toOrganizationPeriod(period);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_PERIOD_NAME_DUPLICATE",
        "Nama periode sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function updatePeriod(
  actor: AuthSession,
  id: string,
  input: PeriodUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPeriodOrThrow(id);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const startDate = input.startDate ?? formatDateOnly(existing.startDate);
  const endDate = input.endDate ?? formatDateOnly(existing.endDate);
  validatePeriodRange(startDate, endDate);

  const start = dateOnlyToUtc(startDate);
  const end = dateOnlyToUtc(endDate);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await lockOrganizationPeriods(tx);

      const overlap = await tx.organizationPeriod.findFirst({
        where: {
          id: { not: id },
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { id: true },
      });

      if (overlap) {
        throw new ApiError(
          409,
          "ORG_PERIOD_OVERLAP",
          "Periode tumpang tindih dengan periode lain.",
        );
      }

      const outOfRange = await tx.organizationAssignment.count({
        where: {
          periodId: id,
          OR: [
            { startDate: { lt: start } },
            { startDate: { gt: end } },
            { endDate: { gt: end } },
          ],
        },
      });

      if (outOfRange > 0) {
        throw new ApiError(
          422,
          "ORG_PERIOD_ASSIGNMENT_OUT_OF_RANGE",
          "Ada penugasan di luar rentang periode baru.",
        );
      }

      return tx.organizationPeriod.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.startDate !== undefined ? { startDate: start } : {}),
          ...(input.endDate !== undefined ? { endDate: end } : {}),
          updatedBy: actor.user.id,
        },
        include: periodInclude,
      });
    });

    const changedFields = ["name", "startDate", "endDate"] as const;
    const changes = changedFields.flatMap((field) => {
      const oldValue =
        field === "startDate" || field === "endDate"
          ? formatDateOnly(existing[field])
          : existing[field];
      const newValue =
        field === "startDate" || field === "endDate"
          ? formatDateOnly(updated[field])
          : updated[field];

      return oldValue !== newValue
        ? [{ fieldName: field, oldValue, newValue }]
        : [];
    });

    if (changes.length > 0) {
      await recordAuditBestEffort({
        requestId,
        actor: actorContext(actor),
        action: "ORG_PERIOD_UPDATED",
        module: "organization",
        entityType: "organization_period",
        entityId: updated.id,
        description: "Mengubah periode organisasi",
        metadata: {
          periodId: updated.id,
          name: updated.name,
          startDate: formatDateOnly(updated.startDate),
          endDate: formatDateOnly(updated.endDate),
        },
        changes,
      });
    }

    return toOrganizationPeriod(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_PERIOD_NAME_DUPLICATE",
        "Nama periode sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function activatePeriod(
  actor: AuthSession,
  id: string,
  input: PeriodActivateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockOrganizationPeriods(tx);

    const target = await tx.organizationPeriod.findUnique({
      where: { id },
      select: { id: true, name: true, isActive: true, isPublished: true },
    });

    if (!target) {
      throw new ApiError(404, "ORG_PERIOD_NOT_FOUND", "Periode tidak ditemukan.");
    }

    if (target.isActive) {
      return {
        period: target,
        previousActivePeriodId: null,
        previousWasPublished: false,
        changed: false,
      };
    }

    const current = await tx.organizationPeriod.findFirst({
      where: { isActive: true, id: { not: id } },
      select: { id: true, name: true, isPublished: true },
    });

    if (current && !input.deactivateCurrent) {
      throw new ApiError(
        409,
        "ORG_PERIOD_ACTIVE_EXISTS",
        "Sudah ada periode aktif. Nonaktifkan periode tersebut terlebih dahulu.",
      );
    }

    if (current) {
      await tx.organizationPeriod.update({
        where: { id: current.id },
        data: {
          isActive: false,
          isPublished: false,
          publishedAt: null,
          updatedBy: actor.user.id,
        },
      });
    }

    const activated = await tx.organizationPeriod.update({
      where: { id },
      data: { isActive: true, updatedBy: actor.user.id },
      select: { id: true, name: true, isActive: true, isPublished: true },
    });

    return {
      period: activated,
      previousActivePeriodId: current?.id ?? null,
      previousWasPublished: current?.isPublished ?? false,
      changed: true,
    };
  });

  if (result.previousActivePeriodId) {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "ORG_PERIOD_DEACTIVATED",
      module: "organization",
      entityType: "organization_period",
      entityId: result.previousActivePeriodId,
      description: "Menonaktifkan periode organisasi sebelumnya",
      metadata: {
        periodId: result.previousActivePeriodId,
        previousActivePeriodId: result.previousActivePeriodId,
      },
    });
  }

  if (result.previousWasPublished) {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "ORG_PERIOD_UNPUBLISHED",
      module: "organization",
      entityType: "organization_period",
      entityId: result.previousActivePeriodId ?? id,
      description: "Membatalkan publikasi periode yang tidak lagi aktif",
      metadata: {
        periodId: result.previousActivePeriodId,
      },
    });
  }

  if (result.changed) {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "ORG_PERIOD_ACTIVATED",
      module: "organization",
      entityType: "organization_period",
      entityId: result.period.id,
      description: "Mengaktifkan periode organisasi",
      metadata: {
        periodId: result.period.id,
        name: result.period.name,
        previousActivePeriodId: result.previousActivePeriodId,
      },
      changes: [{ fieldName: "isActive", oldValue: false, newValue: true }],
    });

    invalidatePublicCache();
  }

  return {
    id: result.period.id,
    isActive: true,
    previousActivePeriodId: result.previousActivePeriodId,
  };
}

export async function publishPeriod(
  actor: AuthSession,
  id: string,
  input: PeriodPublishInput,
  requestId: string,
) {
  requirePermission(actor, "organization.publish");
  await enforceRateLimit(actor, "mutate", 60, 60);

  if (!input.confirmStructureReviewed) {
    throw new ApiError(
      422,
      "ORG_PERIOD_REVIEW_REQUIRED",
      "Centang konfirmasi sebelum memublikasikan.",
    );
  }

  const period = await prisma.organizationPeriod.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          assignments: {
            where: { isActive: true },
          },
        },
      },
    },
  });

  if (!period) {
    throw new ApiError(404, "ORG_PERIOD_NOT_FOUND", "Periode tidak ditemukan.");
  }

  if (!period.isActive) {
    throw new ApiError(
      422,
      "ORG_PERIOD_NOT_ACTIVE",
      "Hanya periode aktif yang dapat dipublikasikan.",
    );
  }

  if (period._count.assignments === 0) {
    throw new ApiError(
      422,
      "ORG_PERIOD_EMPTY",
      "Periode belum memiliki penugasan.",
    );
  }

  if (period.isPublished) {
    return {
      id: period.id,
      isPublished: true,
      publishedAt: period.publishedAt?.toISOString() ?? null,
    };
  }

  const publishedAt = new Date();
  const updated = await prisma.organizationPeriod.update({
    where: { id },
    data: {
      isPublished: true,
      publishedAt,
      updatedBy: actor.user.id,
    },
    select: { id: true, isPublished: true, publishedAt: true },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "ORG_PERIOD_PUBLISHED",
    module: "organization",
    entityType: "organization_period",
    entityId: updated.id,
    description: "Memublikasikan struktur organisasi",
    metadata: { periodId: updated.id, name: period.name },
    changes: [{ fieldName: "isPublished", oldValue: false, newValue: true }],
  });

  invalidatePublicCache();

  return {
    id: updated.id,
    isPublished: updated.isPublished,
    publishedAt: updated.publishedAt?.toISOString() ?? null,
  };
}

export async function unpublishPeriod(
  actor: AuthSession,
  id: string,
  requestId: string,
) {
  requirePermission(actor, "organization.publish");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const period = await prisma.organizationPeriod.findUnique({
    where: { id },
    select: { id: true, name: true, isPublished: true },
  });

  if (!period) {
    throw new ApiError(404, "ORG_PERIOD_NOT_FOUND", "Periode tidak ditemukan.");
  }

  if (!period.isPublished) {
    return { id: period.id, isPublished: false, publishedAt: null };
  }

  const updated = await prisma.organizationPeriod.update({
    where: { id },
    data: {
      isPublished: false,
      publishedAt: null,
      updatedBy: actor.user.id,
    },
    select: { id: true, isPublished: true, publishedAt: true },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "ORG_PERIOD_UNPUBLISHED",
    module: "organization",
    entityType: "organization_period",
    entityId: updated.id,
    description: "Membatalkan publikasi struktur organisasi",
    metadata: { periodId: updated.id, name: period.name },
    changes: [{ fieldName: "isPublished", oldValue: true, newValue: false }],
  });

  invalidatePublicCache();

  return {
    id: updated.id,
    isPublished: updated.isPublished,
    publishedAt: null,
  };
}

export async function listAssignments(
  actor: AuthSession,
  query: AssignmentListQuery,
) {
  requirePermission(actor, "organization.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  let periodId = query.periodId;

  if (!periodId) {
    const active = await prisma.organizationPeriod.findFirst({
      where: { isActive: true },
      select: { id: true },
    });

    if (!active) {
      return {
        data: [],
        meta: paginationMeta(pagination.page, pagination.limit, 0),
      };
    }

    periodId = active.id;
  }

  const where: Prisma.OrganizationAssignmentWhereInput = {
    periodId,
    ...(query.positionId ? { positionId: query.positionId } : {}),
    ...(query.memberId ? { memberId: query.memberId } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.organizationAssignment.findMany({
      where,
      include: assignmentInclude,
      orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.organizationAssignment.count({ where }),
  ]);

  return {
    data: rows.map(toOrganizationAssignment),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createAssignment(
  actor: AuthSession,
  input: AssignmentCreateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const created = await prisma.$transaction(async (tx) => {
    const period = await tx.organizationPeriod.findUnique({
      where: { id: input.periodId },
      select: { id: true, name: true, startDate: true, endDate: true },
    });

    if (!period) {
      throw new ApiError(404, "ORG_PERIOD_NOT_FOUND", "Periode tidak ditemukan.");
    }

    const locked = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`
        SELECT "id"
        FROM "organization_positions"
        WHERE "id" = ${input.positionId}::uuid
        FOR UPDATE
      `,
    );

    if (locked.length === 0) {
      throw new ApiError(404, "ORG_POSITION_NOT_FOUND", "Posisi tidak ditemukan.");
    }

    const position = await tx.organizationPosition.findUnique({
      where: { id: input.positionId },
      select: {
        id: true,
        code: true,
        name: true,
        maxHolders: true,
        isActive: true,
      },
    });

    if (!position) {
      throw new ApiError(404, "ORG_POSITION_NOT_FOUND", "Posisi tidak ditemukan.");
    }

    if (!position.isActive) {
      throw new ApiError(422, "ORG_POSITION_INACTIVE", "Posisi tidak aktif.");
    }

    const member = await tx.member.findUnique({
      where: { id: input.memberId },
      select: { id: true, fullName: true, status: true },
    });

    if (!member) {
      throw new ApiError(
        404,
        "ORG_MEMBER_NOT_FOUND",
        "Data anggota tidak ditemukan.",
      );
    }

    if (member.status !== "ACTIVE") {
      throw new ApiError(422, "ORG_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
    }

    assertAssignmentDates(period, input.startDate, input.endDate);

    const duplicate = await tx.organizationAssignment.findFirst({
      where: {
        periodId: input.periodId,
        positionId: input.positionId,
        memberId: input.memberId,
        isActive: true,
      },
      select: { id: true },
    });

    if (duplicate) {
      throw assignmentDuplicateError();
    }

    const current = await tx.organizationAssignment.findFirst({
      where: { memberId: input.memberId, isActive: true },
      select: {
        id: true,
        position: { select: { name: true } },
        period: { select: { name: true } },
      },
    });

    if (current) {
      throw assignmentConflictError(current);
    }

    const holderCount = await tx.organizationAssignment.count({
      where: { positionId: input.positionId, isActive: true },
    });

    if (holderCount >= position.maxHolders) {
      throw new ApiError(409, "ORG_POSITION_FULL", "Posisi ini sudah penuh.");
    }

    return tx.organizationAssignment.create({
      data: {
        periodId: input.periodId,
        positionId: input.positionId,
        memberId: input.memberId,
        startDate: dateOnlyToUtc(input.startDate),
        endDate: input.endDate ? dateOnlyToUtc(input.endDate) : null,
        decreeNumber: input.decreeNumber ?? null,
        notes: input.notes ?? null,
        createdBy: actor.user.id,
      },
      include: assignmentInclude,
    });
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "ORG_ASSIGNMENT_CREATED",
    module: "organization",
    entityType: "organization_assignment",
    entityId: created.id,
    description: "Membuat penugasan struktural",
    metadata: {
      assignmentId: created.id,
      periodId: created.periodId,
      positionId: created.positionId,
      positionCode: created.position.code,
      positionName: created.position.name,
      memberId: created.memberId,
      startDate: formatDateOnly(created.startDate),
    },
    changes: [
      { fieldName: "positionId", newValue: created.positionId },
      { fieldName: "memberId", newValue: created.memberId },
      { fieldName: "startDate", newValue: formatDateOnly(created.startDate) },
    ],
  });

  invalidatePublicCache();

  return toOrganizationAssignment(created);
}

export async function endAssignment(
  actor: AuthSession,
  id: string,
  input: AssignmentEndInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findAssignmentOrThrow(id);

  if (!existing.isActive) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Penugasan sudah tidak aktif.",
      [
        {
          field: "id",
          code: "ALREADY_INACTIVE",
          message: "Penugasan sudah tidak aktif.",
        },
      ],
    );
  }

  const startDate = formatDateOnly(existing.startDate);
  const periodEnd = formatDateOnly(existing.period.endDate);

  if (input.endDate < startDate) {
    throw new ApiError(
      422,
      "ORG_ASSIGNMENT_DATE_INVALID",
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
    );
  }

  if (input.endDate > periodEnd) {
    throw new ApiError(
      422,
      "ORG_ASSIGNMENT_OUTSIDE_PERIOD",
      "Tanggal penugasan harus di dalam periode.",
    );
  }

  const updated = await prisma.organizationAssignment.update({
    where: { id },
    data: {
      endDate: dateOnlyToUtc(input.endDate),
      isActive: false,
      endedReason: input.reason,
      endedBy: actor.user.id,
    },
    include: assignmentInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "ORG_ASSIGNMENT_ENDED",
    module: "organization",
    entityType: "organization_assignment",
    entityId: updated.id,
    description: "Mengakhiri penugasan struktural",
    metadata: {
      assignmentId: updated.id,
      periodId: updated.periodId,
      positionId: updated.positionId,
      memberId: updated.memberId,
      startDate,
      endDate: input.endDate,
      reason: input.reason,
    },
    changes: [
      { fieldName: "isActive", oldValue: true, newValue: false },
      { fieldName: "endDate", newValue: input.endDate },
    ],
  });

  invalidatePublicCache();

  return toOrganizationAssignment(updated);
}

export async function listPastors(actor: AuthSession, query: PastorListQuery) {
  requirePermission(actor, "organization.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.PastorAssignmentWhereInput = {
    isActive: query.isActive,
    ...(query.type ? { type: query.type } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.pastorAssignment.findMany({
      where,
      include: pastorInclude,
      orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.pastorAssignment.count({ where }),
  ]);

  return {
    data: rows.map(toPastorAssignment),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createPastor(
  actor: AuthSession,
  input: PastorCreateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  validatePastorDates(input.startDate, input.endDate);
  await assertMemberActive(input.memberId);

  const isActive = !input.endDate;
  await assertNoActiveJemaat(input.type, isActive);

  try {
    const pastor = await prisma.pastorAssignment.create({
      data: {
        pastorName: input.pastorName,
        pastorMemberId: input.memberId ?? null,
        type: input.type,
        startDate: dateOnlyToUtc(input.startDate),
        endDate: input.endDate ? dateOnlyToUtc(input.endDate) : null,
        isActive,
        decreeNumber: input.decreeNumber ?? null,
        notes: input.notes ?? null,
        createdBy: actor.user.id,
      },
      include: pastorInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "PASTOR_ASSIGNMENT_CREATED",
      module: "organization",
      entityType: "pastor_assignment",
      entityId: pastor.id,
      description: "Membuat penugasan pendeta",
      metadata: {
        pastorAssignmentId: pastor.id,
        memberId: pastor.pastorMemberId,
        name: pastor.pastorName,
        type: pastor.type,
        startDate: formatDateOnly(pastor.startDate),
        isActive: pastor.isActive,
      },
      changes: [
        { fieldName: "pastorName", newValue: pastor.pastorName },
        { fieldName: "type", newValue: pastor.type },
        { fieldName: "startDate", newValue: formatDateOnly(pastor.startDate) },
      ],
    });

    invalidatePublicCache();

    return toPastorAssignment(pastor);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_PASTOR_ACTIVE_EXISTS",
        "Sudah ada pendeta jemaat aktif.",
      );
    }

    throw error;
  }
}

export async function updatePastor(
  actor: AuthSession,
  id: string,
  input: PastorUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPastorOrThrow(id);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  const startDate = input.startDate ?? formatDateOnly(existing.startDate);
  const endDate =
    input.endDate !== undefined
      ? input.endDate
      : existing.endDate
        ? formatDateOnly(existing.endDate)
        : null;
  const type = input.type ?? existing.type;
  validatePastorDates(startDate, endDate);

  if (input.memberId !== undefined) {
    await assertMemberActive(input.memberId);
  }

  const isActive = endDate === null;
  await assertNoActiveJemaat(type, isActive, id);

  try {
    const updated = await prisma.pastorAssignment.update({
      where: { id },
      data: {
        ...(input.pastorName !== undefined
          ? { pastorName: input.pastorName }
          : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.memberId !== undefined
          ? { pastorMemberId: input.memberId }
          : {}),
        ...(input.startDate !== undefined
          ? { startDate: dateOnlyToUtc(startDate) }
          : {}),
        ...(input.endDate !== undefined
          ? { endDate: endDate ? dateOnlyToUtc(endDate) : null }
          : {}),
        ...(input.decreeNumber !== undefined
          ? { decreeNumber: input.decreeNumber }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        isActive,
      },
      include: pastorInclude,
    });

    const changes: Array<{
      fieldName: string;
      oldValue?: unknown;
      newValue?: unknown;
    }> = [];

    if (existing.pastorName !== updated.pastorName) {
      changes.push({
        fieldName: "pastorName",
        oldValue: existing.pastorName,
        newValue: updated.pastorName,
      });
    }

    if (existing.type !== updated.type) {
      changes.push({
        fieldName: "type",
        oldValue: existing.type,
        newValue: updated.type,
      });
    }

    if (existing.pastorMemberId !== updated.pastorMemberId) {
      changes.push({
        fieldName: "pastorMemberId",
        oldValue: existing.pastorMemberId,
        newValue: updated.pastorMemberId,
      });
    }

    if (formatDateOnly(existing.startDate) !== formatDateOnly(updated.startDate)) {
      changes.push({
        fieldName: "startDate",
        oldValue: formatDateOnly(existing.startDate),
        newValue: formatDateOnly(updated.startDate),
      });
    }

    if (
      (existing.endDate ? formatDateOnly(existing.endDate) : null) !==
      (updated.endDate ? formatDateOnly(updated.endDate) : null)
    ) {
      changes.push({
        fieldName: "endDate",
        oldValue: existing.endDate ? formatDateOnly(existing.endDate) : null,
        newValue: updated.endDate ? formatDateOnly(updated.endDate) : null,
      });
    }

    if (changes.length > 0) {
      await recordAuditBestEffort({
        requestId,
        actor: actorContext(actor),
        action: "PASTOR_ASSIGNMENT_UPDATED",
        module: "organization",
        entityType: "pastor_assignment",
        entityId: updated.id,
        description: "Mengubah penugasan pendeta",
        metadata: {
          pastorAssignmentId: updated.id,
          memberId: updated.pastorMemberId,
          name: updated.pastorName,
          type: updated.type,
          isActive: updated.isActive,
        },
        changes,
      });
    }

    invalidatePublicCache();

    return toPastorAssignment(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ORG_PASTOR_ACTIVE_EXISTS",
        "Sudah ada pendeta jemaat aktif.",
      );
    }

    throw error;
  }
}

export async function endPastor(
  actor: AuthSession,
  id: string,
  input: PastorEndInput,
  requestId: string,
) {
  requirePermission(actor, "organization.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPastorOrThrow(id);

  if (!existing.isActive) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Penugasan pendeta sudah tidak aktif.",
      [
        {
          field: "id",
          code: "ALREADY_INACTIVE",
          message: "Penugasan pendeta sudah tidak aktif.",
        },
      ],
    );
  }

  if (input.endDate < formatDateOnly(existing.startDate)) {
    throw new ApiError(
      422,
      "ORG_PASTOR_DATE_INVALID",
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
    );
  }

  const updated = await prisma.pastorAssignment.update({
    where: { id },
    data: {
      endDate: dateOnlyToUtc(input.endDate),
      isActive: false,
      endedReason: input.reason,
    },
    include: pastorInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "PASTOR_ASSIGNMENT_ENDED",
    module: "organization",
    entityType: "pastor_assignment",
    entityId: updated.id,
    description: "Mengakhiri penugasan pendeta",
    metadata: {
      pastorAssignmentId: updated.id,
      memberId: updated.pastorMemberId,
      name: updated.pastorName,
      type: updated.type,
      startDate: formatDateOnly(updated.startDate),
      endDate: input.endDate,
      reason: input.reason,
    },
    changes: [
      { fieldName: "isActive", oldValue: true, newValue: false },
      { fieldName: "endDate", newValue: input.endDate },
    ],
  });

  invalidatePublicCache();

  return toPastorAssignment(updated);
}

export async function readPublicOrganization() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const period = await prisma.organizationPeriod.findFirst({
    where: { isActive: true, isPublished: true },
    include: {
      assignments: {
        where: {
          isActive: true,
          position: { isPublic: true },
          member: { status: "ACTIVE" },
        },
        include: {
          position: {
            select: { name: true, sortOrder: true },
          },
          member: {
            select: { fullName: true, photoUrl: true },
          },
        },
      },
    },
  });

  if (!period) {
    return null;
  }

  const positions = new Map<
    string,
    {
      name: string;
      sortOrder: number;
      holders: Array<{ fullName: string; photoUrl: string | null }>;
    }
  >();

  for (const assignment of period.assignments) {
    const key = assignment.positionId;
    const existing = positions.get(key) ?? {
      name: assignment.position.name,
      sortOrder: assignment.position.sortOrder,
      holders: [],
    };

    existing.holders.push({
      fullName: assignment.member.fullName,
      photoUrl: assignment.member.photoUrl,
    });
    positions.set(key, existing);
  }

  const pastors = await prisma.pastorAssignment.findMany({
    where: { isActive: true },
    orderBy: { startDate: "asc" },
    select: { pastorName: true, type: true },
  });

  return {
    period: {
      name: period.name,
      startDate: formatDateOnly(period.startDate),
      endDate: formatDateOnly(period.endDate),
    },
    positions: [...positions.values()]
      .sort((left, right) =>
        left.sortOrder === right.sortOrder
          ? left.name.localeCompare(right.name)
          : left.sortOrder - right.sortOrder,
      )
      .map((position) => ({
        name: position.name,
        sortOrder: position.sortOrder,
        holders: position.holders.sort((left, right) =>
          left.fullName.localeCompare(right.fullName),
        ),
      })),
    pastors,
  };
}

export async function getPublicOrganization(ip: string | null) {
  await enforcePublicRateLimit(ip);
  return readPublicOrganization();
}

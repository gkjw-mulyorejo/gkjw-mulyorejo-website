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
import {
  dateOnlyToUtc,
  formatDateOnly,
  isFutureDate,
  todayWibDate,
} from "@/modules/members/normalize";
import {
  toMinistryAssignment,
  toMinistryCategory,
  toMinistryList,
  toMinistryMembership,
  toMinistryPeriod,
  toMinistryPosition,
  toPublicMinistry,
} from "./serializers";
import type {
  MinistryAssignmentCreateInput,
  MinistryAssignmentEndInput,
  MinistryCategoryCreateInput,
  MinistryCategoryListQuery,
  MinistryCategoryUpdateInput,
  MinistryCreateInput,
  MinistryDetailQuery,
  MinistryListQuery,
  MinistryMemberCreateInput,
  MinistryMemberRemoveInput,
  MinistryPeriodActivateInput,
  MinistryPeriodCreateInput,
  MinistryPositionCreateInput,
  MinistryPositionUpdateInput,
  MinistryStatusChangeInput,
  MinistryUpdateInput,
} from "./schemas";

const PUBLIC_CACHE_TAG = "ministries-public";

const categoryInclude = {
  _count: {
    select: { ministries: true },
  },
} satisfies Prisma.MinistryCategoryInclude;

const ministryListInclude = {
  category: {
    select: { id: true, code: true, name: true },
  },
  periods: {
    where: { isActive: true },
    orderBy: { startDate: "desc" as const },
    take: 1,
    select: { id: true, name: true },
  },
  _count: {
    select: {
      memberships: {
        where: { leftAt: null },
      },
    },
  },
} satisfies Prisma.MinistryInclude;

const ministryDetailInclude = {
  category: {
    select: { id: true, code: true, name: true },
  },
  periods: {
    orderBy: { startDate: "desc" as const },
    include: {
      _count: {
        select: { memberships: true },
      },
    },
  },
  positions: {
    orderBy: [{ sortOrder: "asc" as const }, { name: "asc" as const }],
    include: {
      _count: {
        select: {
          assignments: {
            where: { isActive: true },
          },
        },
      },
    },
  },
} satisfies Prisma.MinistryInclude;

const membershipInclude = {
  member: {
    select: {
      id: true,
      memberNumber: true,
      fullName: true,
      status: true,
    },
  },
  period: {
    select: { id: true, name: true },
  },
  assignments: {
    where: { isActive: true },
    select: {
      id: true,
      isActive: true,
      position: {
        select: { id: true, code: true, name: true },
      },
    },
  },
} satisfies Prisma.MinistryMembershipInclude;

const assignmentInclude = {
  membership: {
    select: {
      id: true,
      member: {
        select: {
          id: true,
          memberNumber: true,
          fullName: true,
          status: true,
        },
      },
    },
  },
  position: {
    select: { id: true, code: true, name: true },
  },
} satisfies Prisma.MinistryAssignmentInclude;

export type MinistryClosure = {
  ministryId: string;
  ministryCode: string;
  ministryName: string;
  membershipId: string;
  memberId: string;
  leftAt: string;
  reason: string;
  assignments: Array<{
    id: string;
    positionId: string;
    positionName: string;
  }>;
};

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
  const key = `ministries:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan data komisi. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `ministries:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, 100);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan data komisi. Coba lagi nanti.",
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

function addYears(value: string, years: number): string {
  const date = dateOnlyToUtc(value);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + years);

  if (date.getUTCMonth() !== month) {
    date.setUTCDate(0);
  }

  return formatDateOnly(date);
}

function validatePeriodRange(
  startDate: string,
  endDate: string,
  establishedDate?: string | null,
): void {
  if (endDate <= startDate) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Tanggal akhir harus setelah tanggal mulai.",
      [
        {
          field: "endDate",
          code: "DATE_RANGE_INVALID",
          message: "Tanggal akhir harus setelah tanggal mulai.",
        },
      ],
    );
  }

  if (endDate > addYears(startDate, 10)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Rentang periode maksimal 10 tahun.",
      [
        {
          field: "endDate",
          code: "RANGE_TOO_LONG",
          message: "Rentang periode maksimal 10 tahun.",
        },
      ],
    );
  }

  if (establishedDate && startDate < establishedDate) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Tanggal mulai tidak boleh sebelum tanggal berdirinya komisi.",
      [
        {
          field: "startDate",
          code: "BEFORE_ESTABLISHED",
          message: "Tanggal mulai tidak boleh sebelum tanggal berdirinya komisi.",
        },
      ],
    );
  }
}

async function findCategoryOrThrow(id: string) {
  const category = await prisma.ministryCategory.findUnique({
    where: { id },
    include: categoryInclude,
  });

  if (!category) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data kategori tidak ditemukan.");
  }

  return category;
}

async function findMinistryOrThrow(id: string) {
  const ministry = await prisma.ministry.findUnique({
    where: { id },
    include: ministryDetailInclude,
  });

  if (!ministry) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data komisi tidak ditemukan.");
  }

  return ministry;
}

async function findMinistrySummaryOrThrow(id: string) {
  const ministry = await prisma.ministry.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      establishedDate: true,
    },
  });

  if (!ministry) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data komisi tidak ditemukan.");
  }

  return ministry;
}

async function findPositionOrThrow(ministryId: string, id: string) {
  const position = await prisma.ministryPosition.findFirst({
    where: { id, ministryId },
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

  if (!position) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data jabatan tidak ditemukan.");
  }

  return position;
}

async function findMembershipOrThrow(ministryId: string, id: string) {
  const membership = await prisma.ministryMembership.findFirst({
    where: { id, ministryId },
    include: membershipInclude,
  });

  if (!membership) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data keanggotaan tidak ditemukan.");
  }

  return membership;
}

async function findAssignmentOrThrow(ministryId: string, id: string) {
  const assignment = await prisma.ministryAssignment.findFirst({
    where: { id, ministryId },
    include: assignmentInclude,
  });

  if (!assignment) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data penugasan tidak ditemukan.");
  }

  return assignment;
}

export async function listCategories(
  actor: AuthSession,
  query: MinistryCategoryListQuery,
) {
  requirePermission(actor, "ministries.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.MinistryCategoryWhereInput = {
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.ministryCategory.findMany({
      where,
      include: categoryInclude,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.ministryCategory.count({ where }),
  ]);

  return {
    data: rows.map(toMinistryCategory),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createCategory(
  actor: AuthSession,
  input: MinistryCategoryCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  try {
    const category = await prisma.ministryCategory.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        sortOrder: input.sortOrder,
      },
      include: categoryInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_CATEGORY_CREATED",
      module: "ministries",
      entityType: "ministry_category",
      entityId: category.id,
      description: "Membuat kategori komisi",
      metadata: {
        categoryId: category.id,
        code: category.code,
        name: category.name,
        isActive: category.isActive,
        sortOrder: category.sortOrder,
      },
      changes: [
        { fieldName: "code", newValue: category.code },
        { fieldName: "name", newValue: category.name },
        { fieldName: "sortOrder", newValue: category.sortOrder },
      ],
    });

    return toMinistryCategory(category);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "MIN_CATEGORY_CODE_DUPLICATE",
        "Kode kategori sudah dipakai.",
      );
    }

    throw error;
  }
}

export async function updateCategory(
  actor: AuthSession,
  id: string,
  input: MinistryCategoryUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  if (input.code !== undefined) {
    throw new ApiError(
      422,
      "MIN_CATEGORY_CODE_IMMUTABLE",
      "Kode kategori tidak dapat diubah.",
    );
  }

  const existing = await findCategoryOrThrow(id);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.isActive === false && existing.isActive) {
    const activeMinistries = await prisma.ministry.count({
      where: { categoryId: id, status: "ACTIVE" },
    });

    if (activeMinistries > 0) {
      throw new ApiError(
        409,
        "MIN_CATEGORY_IN_USE",
        "Kategori masih dipakai komisi aktif.",
        { activeMinistryCount: activeMinistries },
      );
    }
  }

  const updated = await prisma.ministryCategory.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
    include: categoryInclude,
  });

  const changedFields = ["name", "description", "isActive", "sortOrder"] as const;
  const changes = changedFields.flatMap((field) =>
    existing[field] !== updated[field]
      ? [{ fieldName: field, oldValue: existing[field], newValue: updated[field] }]
      : [],
  );

  if (changes.length > 0) {
    const deactivated = existing.isActive && !updated.isActive;
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: deactivated
        ? "MINISTRY_CATEGORY_DEACTIVATED"
        : "MINISTRY_CATEGORY_UPDATED",
      module: "ministries",
      entityType: "ministry_category",
      entityId: updated.id,
      description: deactivated
        ? "Menonaktifkan kategori komisi"
        : "Mengubah kategori komisi",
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

  return toMinistryCategory(updated);
}

export async function listMinistries(
  actor: AuthSession,
  query: MinistryListQuery,
) {
  requirePermission(actor, "ministries.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.MinistryWhereInput = {
    status: query.status,
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.isPublic !== undefined ? { isPublic: query.isPublic } : {}),
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: "insensitive" } },
            { name: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.MinistryOrderByWithRelationInput =
    query.sort === "code"
      ? { code: query.order }
      : query.sort === "sortOrder"
        ? { sortOrder: query.order }
        : query.sort === "createdAt"
          ? { createdAt: query.order }
          : { name: query.order };

  const [rows, total] = await Promise.all([
    prisma.ministry.findMany({
      where,
      include: ministryListInclude,
      orderBy: [orderBy, { name: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.ministry.count({ where }),
  ]);

  return {
    data: rows.map(toMinistryList),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function createMinistry(
  actor: AuthSession,
  input: MinistryCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  if (input.establishedDate && isFutureDate(input.establishedDate)) {
    throw new ApiError(
      422,
      "MIN_ESTABLISHED_DATE_FUTURE",
      "Tanggal berdiri tidak boleh melebihi hari ini.",
    );
  }

  const category = await prisma.ministryCategory.findUnique({
    where: { id: input.categoryId },
    select: { id: true, isActive: true },
  });

  if (!category) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data kategori tidak ditemukan.");
  }

  if (!category.isActive) {
    throw new ApiError(
      422,
      "MIN_CATEGORY_INACTIVE",
      "Kategori komisi tidak aktif.",
    );
  }

  try {
    const ministry = await prisma.ministry.create({
      data: {
        code: input.code,
        name: input.name,
        categoryId: input.categoryId,
        description: input.description ?? null,
        establishedDate: input.establishedDate
          ? dateOnlyToUtc(input.establishedDate)
          : null,
        isPublic: input.isPublic,
        sortOrder: input.sortOrder,
        createdBy: actor.user.id,
      },
      include: ministryListInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_CREATED",
      module: "ministries",
      entityType: "ministry",
      entityId: ministry.id,
      description: "Membuat komisi",
      metadata: {
        ministryId: ministry.id,
        code: ministry.code,
        name: ministry.name,
        categoryId: input.categoryId,
        isPublic: ministry.isPublic,
        sortOrder: ministry.sortOrder,
      },
      changes: [
        { fieldName: "code", newValue: ministry.code },
        { fieldName: "name", newValue: ministry.name },
        { fieldName: "categoryId", newValue: input.categoryId },
        { fieldName: "isPublic", newValue: ministry.isPublic },
      ],
    });

    invalidatePublicCache();
    return toMinistryList(ministry);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(409, "MIN_CODE_DUPLICATE", "Kode komisi sudah dipakai.");
    }

    throw error;
  }
}

export async function getMinistry(
  actor: AuthSession,
  id: string,
  query: MinistryDetailQuery,
) {
  requirePermission(actor, "ministries.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const ministry = await findMinistryOrThrow(id);
  const selectedPeriod = query.periodId
    ? ministry.periods.find((period) => period.id === query.periodId)
    : ministry.periods.find((period) => period.isActive);

  if (query.periodId && !selectedPeriod) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data periode tidak ditemukan.");
  }

  const [memberships, holderCounts] = await Promise.all([
    selectedPeriod
      ? prisma.ministryMembership.findMany({
          where: {
            ministryId: id,
            periodId: selectedPeriod.id,
            leftAt: null,
          },
          include: membershipInclude,
          orderBy: [{ joinedAt: "asc" }],
        })
      : Promise.resolve([]),
    selectedPeriod
      ? prisma.ministryAssignment.groupBy({
          by: ["positionId"],
          where: {
            ministryId: id,
            isActive: true,
            membership: { periodId: selectedPeriod.id },
          },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);

  const holderCountByPosition = new Map(
    holderCounts.map((row) => [row.positionId, row._count._all]),
  );

  return {
    id: ministry.id,
    code: ministry.code,
    name: ministry.name,
    description: ministry.description,
    establishedDate: ministry.establishedDate
      ? formatDateOnly(ministry.establishedDate)
      : null,
    status: ministry.status,
    isPublic: ministry.isPublic,
    sortOrder: ministry.sortOrder,
    category: ministry.category,
    activePeriod: selectedPeriod
      ? {
          id: selectedPeriod.id,
          name: selectedPeriod.name,
          startDate: formatDateOnly(selectedPeriod.startDate),
          endDate: formatDateOnly(selectedPeriod.endDate),
          isActive: selectedPeriod.isActive,
        }
      : null,
    periods: ministry.periods.map(toMinistryPeriod),
    positions: ministry.positions.map((position) =>
      toMinistryPosition({
        ...position,
        _count: {
          assignments: holderCountByPosition.get(position.id) ?? 0,
        },
      }),
    ),
    members: memberships.map(toMinistryMembership),
    createdAt: ministry.createdAt.toISOString(),
    updatedAt: ministry.updatedAt.toISOString(),
  };
}

export async function updateMinistry(
  actor: AuthSession,
  id: string,
  input: MinistryUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await prisma.ministry.findUnique({
    where: { id },
    include: {
      _count: { select: { memberships: true } },
    },
  });

  if (!existing) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data komisi tidak ditemukan.");
  }

  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (input.code !== undefined && input.code !== existing.code && existing._count.memberships > 0) {
    throw new ApiError(
      422,
      "MIN_CODE_IMMUTABLE",
      "Kode komisi tidak dapat diubah setelah ada anggota.",
    );
  }

  if (input.establishedDate && isFutureDate(input.establishedDate)) {
    throw new ApiError(
      422,
      "MIN_ESTABLISHED_DATE_FUTURE",
      "Tanggal berdiri tidak boleh melebihi hari ini.",
    );
  }

  if (input.categoryId !== undefined && input.categoryId !== existing.categoryId) {
    const category = await prisma.ministryCategory.findUnique({
      where: { id: input.categoryId },
      select: { isActive: true },
    });

    if (!category) {
      throw new ApiError(404, "MIN_NOT_FOUND", "Data kategori tidak ditemukan.");
    }

    if (!category.isActive) {
      throw new ApiError(
        422,
        "MIN_CATEGORY_INACTIVE",
        "Kategori komisi tidak aktif.",
      );
    }
  }

  try {
    const updated = await prisma.ministry.update({
      where: { id },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.establishedDate !== undefined
          ? {
              establishedDate: input.establishedDate
                ? dateOnlyToUtc(input.establishedDate)
                : null,
            }
          : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        updatedBy: actor.user.id,
      },
      include: ministryListInclude,
    });

    const changedFields = [
      "code",
      "name",
      "categoryId",
      "description",
      "establishedDate",
      "isPublic",
      "sortOrder",
    ] as const;
    const changes = changedFields.flatMap((field) => {
      const oldValue =
        field === "establishedDate" && existing[field]
          ? formatDateOnly(existing[field])
          : existing[field];
      const newValue =
        field === "establishedDate" && updated[field]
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
        action: "MINISTRY_UPDATED",
        module: "ministries",
        entityType: "ministry",
        entityId: updated.id,
        description: "Mengubah komisi",
        metadata: {
          ministryId: updated.id,
          code: updated.code,
          name: updated.name,
          categoryId: updated.categoryId,
          isPublic: updated.isPublic,
          sortOrder: updated.sortOrder,
        },
        changes,
      });

      invalidatePublicCache();
    }

    return toMinistryList(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(409, "MIN_CODE_DUPLICATE", "Kode komisi sudah dipakai.");
    }

    throw error;
  }
}

export async function deactivateMinistry(
  actor: AuthSession,
  id: string,
  input: MinistryStatusChangeInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await prisma.ministry.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      updatedAt: true,
      _count: {
        select: {
          memberships: {
            where: { leftAt: null },
          },
        },
      },
      periods: {
        where: { isActive: true },
        select: { id: true },
      },
    },
  });

  if (!existing) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data komisi tidak ditemukan.");
  }

  if (existing.status === "INACTIVE") {
    return { id: existing.id, status: existing.status };
  }

  if (existing._count.memberships > 0) {
    throw new ApiError(
      409,
      "MIN_HAS_ACTIVE_MEMBERS",
      "Komisi masih memiliki anggota aktif.",
      { activeMemberCount: existing._count.memberships },
    );
  }

  if (existing.periods.length > 0) {
    throw new ApiError(
      409,
      "MIN_HAS_ACTIVE_PERIOD",
      "Komisi masih memiliki periode aktif.",
    );
  }

  const updated = await prisma.ministry.update({
    where: { id },
    data: { status: "INACTIVE", updatedBy: actor.user.id },
    select: { id: true, status: true },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "MINISTRY_DEACTIVATED",
    module: "ministries",
    entityType: "ministry",
    entityId: id,
    description: "Menonaktifkan komisi",
    metadata: {
      ministryId: id,
      code: existing.code,
      name: existing.name,
      statusFrom: "ACTIVE",
      statusTo: "INACTIVE",
      reason: input.reason,
    },
    changes: [{ fieldName: "status", oldValue: "ACTIVE", newValue: "INACTIVE" }],
  });

  invalidatePublicCache();
  return updated;
}

export async function activateMinistry(
  actor: AuthSession,
  id: string,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await prisma.ministry.findUnique({
    where: { id },
    select: { id: true, code: true, name: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data komisi tidak ditemukan.");
  }

  if (existing.status === "ACTIVE") {
    return { id: existing.id, status: existing.status };
  }

  const updated = await prisma.ministry.update({
    where: { id },
    data: { status: "ACTIVE", updatedBy: actor.user.id },
    select: { id: true, status: true },
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "MINISTRY_UPDATED",
    module: "ministries",
    entityType: "ministry",
    entityId: id,
    description: "Mengaktifkan komisi",
    metadata: {
      ministryId: id,
      code: existing.code,
      name: existing.name,
      statusFrom: "INACTIVE",
      statusTo: "ACTIVE",
    },
    changes: [{ fieldName: "status", oldValue: "INACTIVE", newValue: "ACTIVE" }],
  });

  invalidatePublicCache();
  return updated;
}

export async function listPeriods(actor: AuthSession, ministryId: string) {
  requirePermission(actor, "ministries.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);
  const periods = await prisma.ministryPeriod.findMany({
    where: { ministryId: ministry.id },
    orderBy: [{ startDate: "desc" }],
    include: {
      _count: {
        select: { memberships: true },
      },
    },
  });

  return periods.map(toMinistryPeriod);
}

export async function createPeriod(
  actor: AuthSession,
  ministryId: string,
  input: MinistryPeriodCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);

  if (ministry.status !== "ACTIVE") {
    throw new ApiError(422, "MIN_MINISTRY_INACTIVE", "Komisi tidak aktif.");
  }

  const establishedDate = ministry.establishedDate
    ? formatDateOnly(ministry.establishedDate)
    : null;
  validatePeriodRange(input.startDate, input.endDate, establishedDate);

  const startDate = dateOnlyToUtc(input.startDate);
  const endDate = dateOnlyToUtc(input.endDate);

  try {
    const period = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "ministries" WHERE "id" = ${ministryId}::uuid FOR UPDATE
      `;

      const overlap = await tx.ministryPeriod.findFirst({
        where: {
          ministryId,
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { id: true },
      });

      if (overlap) {
        throw new ApiError(
          409,
          "MIN_PERIOD_OVERLAP",
          "Periode tumpang tindih dengan periode lain di komisi ini.",
        );
      }

      return tx.ministryPeriod.create({
        data: {
          ministryId,
          name: input.name,
          startDate,
          endDate,
        },
        include: {
          _count: {
            select: { memberships: true },
          },
        },
      });
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_PERIOD_CREATED",
      module: "ministries",
      entityType: "ministry_period",
      entityId: period.id,
      description: "Membuat periode komisi",
      metadata: {
        ministryId,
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

    return toMinistryPeriod(period);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        422,
        "VALIDATION_ERROR",
        "Nama periode sudah dipakai di komisi ini.",
        [
          {
            field: "name",
            code: "DUPLICATE_PERIOD_NAME",
            message: "Nama periode sudah dipakai di komisi ini.",
          },
        ],
      );
    }

    throw error;
  }
}

export async function activatePeriod(
  actor: AuthSession,
  ministryId: string,
  periodId: string,
  input: MinistryPeriodActivateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "ministries" WHERE "id" = ${ministryId}::uuid FOR UPDATE
    `;

    const target = await tx.ministryPeriod.findFirst({
      where: { id: periodId, ministryId },
      select: { id: true, name: true, isActive: true },
    });

    if (!target) {
      throw new ApiError(404, "MIN_NOT_FOUND", "Data periode tidak ditemukan.");
    }

    if (target.isActive) {
      return {
        period: target,
        previousPeriodId: null,
        changed: false,
      };
    }

    const current = await tx.ministryPeriod.findFirst({
      where: { ministryId, isActive: true, id: { not: periodId } },
      select: { id: true, name: true },
    });

    if (current && !input.deactivateCurrent) {
      throw new ApiError(
        409,
        "MIN_PERIOD_ACTIVE_EXISTS",
        "Sudah ada periode aktif. Nonaktifkan periode tersebut terlebih dahulu.",
      );
    }

    if (current) {
      await tx.ministryPeriod.update({
        where: { id: current.id },
        data: { isActive: false },
      });
    }

    const activated = await tx.ministryPeriod.update({
      where: { id: periodId },
      data: { isActive: true },
      select: { id: true, name: true, isActive: true },
    });

    return {
      period: activated,
      previousPeriodId: current?.id ?? null,
      changed: true,
    };
  });

  if (result.changed) {
    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_PERIOD_ACTIVATED",
      module: "ministries",
      entityType: "ministry_period",
      entityId: periodId,
      description: "Mengaktifkan periode komisi",
      metadata: {
        ministryId,
        periodId,
        name: result.period.name,
        previousActivePeriodId: result.previousPeriodId,
      },
      changes: [{ fieldName: "isActive", oldValue: false, newValue: true }],
    });

    invalidatePublicCache();
  }

  return {
    id: result.period.id,
    isActive: true,
    previousPeriodId: result.previousPeriodId,
  };
}

export async function listPositions(actor: AuthSession, ministryId: string) {
  requirePermission(actor, "ministries.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);
  const positions = await prisma.ministryPosition.findMany({
    where: { ministryId: ministry.id },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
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

  return positions.map(toMinistryPosition);
}

export async function createPosition(
  actor: AuthSession,
  ministryId: string,
  input: MinistryPositionCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);

  if (ministry.status !== "ACTIVE") {
    throw new ApiError(422, "MIN_MINISTRY_INACTIVE", "Komisi tidak aktif.");
  }

  try {
    const position = await prisma.ministryPosition.create({
      data: {
        ministryId,
        code: input.code,
        name: input.name,
        maxHolders: input.maxHolders,
        sortOrder: input.sortOrder,
      },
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

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_POSITION_CREATED",
      module: "ministries",
      entityType: "ministry_position",
      entityId: position.id,
      description: "Membuat jabatan komisi",
      metadata: {
        ministryId,
        positionId: position.id,
        code: position.code,
        name: position.name,
        maxHolders: position.maxHolders,
        isActive: position.isActive,
        sortOrder: position.sortOrder,
      },
      changes: [
        { fieldName: "code", newValue: position.code },
        { fieldName: "name", newValue: position.name },
        { fieldName: "maxHolders", newValue: position.maxHolders },
      ],
    });

    return toMinistryPosition(position);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "VALIDATION_ERROR",
        "Kode jabatan sudah dipakai di komisi ini.",
        [
          {
            field: "code",
            code: "DUPLICATE_POSITION_CODE",
            message: "Kode jabatan sudah dipakai di komisi ini.",
          },
        ],
      );
    }

    throw error;
  }
}

export async function updatePosition(
  actor: AuthSession,
  ministryId: string,
  positionId: string,
  input: MinistryPositionUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const existing = await findPositionOrThrow(ministryId, positionId);
  assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

  if (
    input.maxHolders !== undefined &&
    input.maxHolders < existing._count.assignments
  ) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Jumlah pemegang aktif melebihi kapasitas baru.",
      [
        {
          field: "maxHolders",
          code: "CAPACITY_BELOW_USAGE",
          message: "Jumlah pemegang aktif melebihi kapasitas baru.",
        },
      ],
    );
  }

  if (input.isActive === false && existing._count.assignments > 0) {
    throw new ApiError(
      409,
      "MIN_POSITION_IN_USE",
      "Jabatan masih dipakai.",
      { activeHolderCount: existing._count.assignments },
    );
  }

  try {
    const updated = await prisma.ministryPosition.update({
      where: { id: positionId },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.maxHolders !== undefined
          ? { maxHolders: input.maxHolders }
          : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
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

    const changedFields = [
      "code",
      "name",
      "maxHolders",
      "sortOrder",
      "isActive",
    ] as const;
    const changes = changedFields.flatMap((field) =>
      existing[field] !== updated[field]
        ? [{ fieldName: field, oldValue: existing[field], newValue: updated[field] }]
        : [],
    );

    if (changes.length > 0) {
      await recordAuditBestEffort({
        requestId,
        actor: actorContext(actor),
        action: "MINISTRY_POSITION_UPDATED",
        module: "ministries",
        entityType: "ministry_position",
        entityId: updated.id,
        description: "Mengubah jabatan komisi",
        metadata: {
          ministryId,
          positionId: updated.id,
          code: updated.code,
          name: updated.name,
          maxHolders: updated.maxHolders,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
        changes,
      });
    }

    return toMinistryPosition(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "VALIDATION_ERROR",
        "Kode jabatan sudah dipakai di komisi ini.",
        [
          {
            field: "code",
            code: "DUPLICATE_POSITION_CODE",
            message: "Kode jabatan sudah dipakai di komisi ini.",
          },
        ],
      );
    }

    throw error;
  }
}

export async function addMember(
  actor: AuthSession,
  ministryId: string,
  input: MinistryMemberCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.member.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);

  if (ministry.status !== "ACTIVE") {
    throw new ApiError(422, "MIN_MINISTRY_INACTIVE", "Komisi tidak aktif.");
  }

  const period = await prisma.ministryPeriod.findFirst({
    where: { id: input.periodId, ministryId },
    select: { id: true, name: true, startDate: true, endDate: true, isActive: true },
  });

  if (!period) {
    throw new ApiError(404, "MIN_NOT_FOUND", "Data periode tidak ditemukan.");
  }

  if (!period.isActive) {
    throw new ApiError(422, "MIN_PERIOD_INACTIVE", "Periode tidak aktif.");
  }

  const member = await prisma.member.findUnique({
    where: { id: input.memberId },
    select: { id: true, memberNumber: true, fullName: true, status: true },
  });

  if (!member || member.status !== "ACTIVE") {
    throw new ApiError(422, "MIN_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
  }

  const periodStart = formatDateOnly(period.startDate);
  const periodEnd = formatDateOnly(period.endDate);
  const today = todayWibDate();

  if (
    input.joinedAt < periodStart ||
    input.joinedAt > periodEnd ||
    input.joinedAt > today
  ) {
    throw new ApiError(
      422,
      "MIN_JOIN_OUTSIDE_PERIOD",
      "Tanggal bergabung harus di dalam periode.",
    );
  }

  const existing = await prisma.ministryMembership.findFirst({
    where: { ministryId, memberId: input.memberId, leftAt: null },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(
      409,
      "MIN_MEMBER_ALREADY_JOINED",
      "Anggota ini sudah menjadi anggota komisi.",
    );
  }

  try {
    const membership = await prisma.ministryMembership.create({
      data: {
        ministryId,
        memberId: input.memberId,
        periodId: input.periodId,
        joinedAt: dateOnlyToUtc(input.joinedAt),
        notes: input.notes ?? null,
        createdBy: actor.user.id,
      },
      include: membershipInclude,
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_MEMBER_ADDED",
      module: "ministries",
      entityType: "ministry_membership",
      entityId: membership.id,
      description: "Menambahkan anggota komisi",
      metadata: {
        ministryId,
        membershipId: membership.id,
        memberId: member.id,
        periodId: input.periodId,
        joinedAt: input.joinedAt,
      },
      changes: [
        { fieldName: "memberId", newValue: member.id },
        { fieldName: "periodId", newValue: input.periodId },
        { fieldName: "joinedAt", newValue: input.joinedAt },
      ],
    });

    invalidatePublicCache();
    return toMinistryMembership(membership);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "MIN_MEMBER_ALREADY_JOINED",
        "Anggota ini sudah menjadi anggota komisi.",
      );
    }

    throw error;
  }
}

export async function removeMember(
  actor: AuthSession,
  ministryId: string,
  membershipId: string,
  input: MinistryMemberRemoveInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.member.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const membership = await findMembershipOrThrow(ministryId, membershipId);

  if (membership.leftAt) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Anggota ini sudah keluar dari komisi.",
      [
        {
          field: "leftAt",
          code: "ALREADY_LEFT",
          message: "Anggota ini sudah keluar dari komisi.",
        },
      ],
    );
  }

  if (membership.assignments.length > 0) {
    throw new ApiError(
      409,
      "MIN_MEMBER_HAS_ACTIVE_POSITION",
      "Anggota masih memegang jabatan aktif di komisi ini.",
    );
  }

  if (input.leftAt < formatDateOnly(membership.joinedAt)) {
    throw new ApiError(
      422,
      "MIN_LEAVE_BEFORE_JOIN",
      "Tanggal keluar tidak boleh sebelum tanggal bergabung.",
    );
  }

  if (input.leftAt > todayWibDate()) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Tanggal keluar tidak boleh melebihi hari ini.",
      [
        {
          field: "leftAt",
          code: "DATE_FUTURE",
          message: "Tanggal keluar tidak boleh melebihi hari ini.",
        },
      ],
    );
  }

  const updated = await prisma.ministryMembership.update({
    where: { id: membershipId },
    data: {
      leftAt: dateOnlyToUtc(input.leftAt),
      reason: input.reason,
    },
    include: membershipInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "MINISTRY_MEMBER_REMOVED",
    module: "ministries",
    entityType: "ministry_membership",
    entityId: membershipId,
    description: "Mengeluarkan anggota komisi",
    metadata: {
      ministryId,
      membershipId,
      memberId: membership.memberId,
      periodId: membership.periodId,
      reason: input.reason,
    },
    changes: [
      { fieldName: "leftAt", newValue: input.leftAt },
      { fieldName: "reason", newValue: input.reason },
    ],
  });

  invalidatePublicCache();
  return toMinistryMembership(updated);
}

export async function createAssignment(
  actor: AuthSession,
  ministryId: string,
  input: MinistryAssignmentCreateInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const ministry = await findMinistrySummaryOrThrow(ministryId);

  if (ministry.status !== "ACTIVE") {
    throw new ApiError(422, "MIN_MINISTRY_INACTIVE", "Komisi tidak aktif.");
  }

  const membership = await prisma.ministryMembership.findFirst({
    where: { id: input.membershipId, ministryId },
    include: {
      member: {
        select: { id: true, status: true },
      },
      period: {
        select: {
          id: true,
          startDate: true,
          endDate: true,
          isActive: true,
        },
      },
    },
  });

  if (!membership || membership.leftAt) {
    throw new ApiError(
      422,
      "MIN_ASSIGNMENT_NOT_MEMBER",
      "Anggota bukan anggota aktif komisi pada periode ini.",
    );
  }

  if (membership.member.status !== "ACTIVE") {
    throw new ApiError(
      422,
      "MIN_ASSIGNMENT_NOT_MEMBER",
      "Anggota bukan anggota aktif komisi pada periode ini.",
    );
  }

  if (!membership.period.isActive) {
    throw new ApiError(422, "MIN_PERIOD_INACTIVE", "Periode tidak aktif.");
  }

  const position = await prisma.ministryPosition.findFirst({
    where: { id: input.positionId, ministryId },
    select: { id: true, name: true, maxHolders: true, isActive: true },
  });

  if (!position || !position.isActive) {
    throw new ApiError(
      422,
      "MIN_POSITION_MISMATCH",
      "Jabatan tidak sesuai dengan komisi.",
    );
  }

  const periodStart = formatDateOnly(membership.period.startDate);
  const periodEnd = formatDateOnly(membership.period.endDate);
  const joinedAt = formatDateOnly(membership.joinedAt);

  if (
    input.startDate < periodStart ||
    input.startDate > periodEnd ||
    input.startDate > todayWibDate() ||
    input.startDate < joinedAt
  ) {
    throw new ApiError(
      422,
      "MIN_ASSIGNMENT_OUTSIDE_PERIOD",
      "Tanggal mulai harus di dalam periode.",
    );
  }

  const conflicting = await prisma.ministryAssignment.findFirst({
    where: { membershipId: input.membershipId, isActive: true },
    select: { id: true },
  });

  if (conflicting) {
    throw new ApiError(
      409,
      "MIN_ASSIGNMENT_CONFLICT",
      "Anggota sudah memegang jabatan lain di komisi ini.",
    );
  }

  try {
    const assignment = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "ministry_positions"
        WHERE "id" = ${input.positionId}::uuid
        FOR UPDATE
      `;

      const activeHolders = await tx.ministryAssignment.count({
        where: {
          positionId: input.positionId,
          isActive: true,
          membership: { periodId: membership.periodId },
        },
      });

      if (activeHolders >= position.maxHolders) {
        throw new ApiError(409, "MIN_POSITION_FULL", "Jabatan ini sudah penuh.");
      }

      return tx.ministryAssignment.create({
        data: {
          ministryId,
          membershipId: input.membershipId,
          positionId: input.positionId,
          startDate: dateOnlyToUtc(input.startDate),
          createdBy: actor.user.id,
        },
        include: assignmentInclude,
      });
    });

    await recordAuditBestEffort({
      requestId,
      actor: actorContext(actor),
      action: "MINISTRY_ASSIGNMENT_CREATED",
      module: "ministries",
      entityType: "ministry_assignment",
      entityId: assignment.id,
      description: "Menetapkan jabatan komisi",
      metadata: {
        ministryId,
        assignmentId: assignment.id,
        membershipId: input.membershipId,
        positionId: input.positionId,
        memberId: membership.member.id,
        startDate: input.startDate,
      },
      changes: [
        { fieldName: "membershipId", newValue: input.membershipId },
        { fieldName: "positionId", newValue: input.positionId },
        { fieldName: "startDate", newValue: input.startDate },
      ],
    });

    invalidatePublicCache();
    return toMinistryAssignment(assignment);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "MIN_ASSIGNMENT_CONFLICT",
        "Anggota sudah memegang jabatan lain di komisi ini.",
      );
    }

    throw error;
  }
}

export async function endAssignment(
  actor: AuthSession,
  ministryId: string,
  assignmentId: string,
  input: MinistryAssignmentEndInput,
  requestId: string,
) {
  requirePermission(actor, "ministries.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const assignment = await findAssignmentOrThrow(ministryId, assignmentId);

  if (!assignment.isActive) {
    return toMinistryAssignment(assignment);
  }

  if (input.endDate < formatDateOnly(assignment.startDate)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
      [
        {
          field: "endDate",
          code: "DATE_RANGE_INVALID",
          message: "Tanggal berakhir tidak boleh sebelum tanggal mulai.",
        },
      ],
    );
  }

  const membership = await prisma.ministryMembership.findUnique({
    where: { id: assignment.membershipId },
    include: {
      period: {
        select: { endDate: true },
      },
    },
  });

  if (membership && input.endDate > formatDateOnly(membership.period.endDate)) {
    throw new ApiError(
      422,
      "MIN_ASSIGNMENT_OUTSIDE_PERIOD",
      "Tanggal berakhir harus di dalam periode.",
    );
  }

  const updated = await prisma.ministryAssignment.update({
    where: { id: assignmentId },
    data: {
      endDate: dateOnlyToUtc(input.endDate),
      isActive: false,
      reason: input.reason,
    },
    include: assignmentInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "MINISTRY_ASSIGNMENT_ENDED",
    module: "ministries",
    entityType: "ministry_assignment",
    entityId: assignmentId,
    description: "Mengakhiri jabatan komisi",
    metadata: {
      ministryId,
      assignmentId,
      membershipId: updated.membershipId,
      positionId: updated.positionId,
      memberId: updated.membership.member.id,
      reason: input.reason,
      endDate: input.endDate,
    },
    changes: [
      { fieldName: "isActive", oldValue: true, newValue: false },
      { fieldName: "endDate", newValue: input.endDate },
    ],
  });

  invalidatePublicCache();
  return toMinistryAssignment(updated);
}

export async function readPublicMinistries() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const ministries = await prisma.ministry.findMany({
    where: { status: "ACTIVE", isPublic: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      category: { select: { name: true } },
      _count: {
        select: {
          memberships: { where: { leftAt: null } },
        },
      },
      assignments: {
        where: {
          isActive: true,
          membership: {
            leftAt: null,
            member: { status: "ACTIVE" },
            period: { isActive: true },
          },
          position: { isActive: true },
        },
        include: {
          position: {
            select: { name: true, sortOrder: true },
          },
          membership: {
            select: {
              member: { select: { fullName: true } },
            },
          },
        },
      },
    },
  });

  return ministries.map((ministry) => {
    const leaders = ministry.assignments
      .sort((left, right) =>
        left.position.sortOrder === right.position.sortOrder
          ? left.position.name.localeCompare(right.position.name)
          : left.position.sortOrder - right.position.sortOrder,
      )
      .map((assignment) => ({
        position: assignment.position.name,
        fullName: assignment.membership.member.fullName,
      }));

    return toPublicMinistry({
      id: ministry.id,
      code: ministry.code,
      name: ministry.name,
      description: ministry.description,
      categoryName: ministry.category.name,
      activeMemberCount: ministry._count.memberships,
      leaders,
    });
  });
}

export async function getPublicMinistries(ip: string | null) {
  await enforcePublicRateLimit(ip);
  return readPublicMinistries();
}

export async function getActiveMinistry(id: string) {
  return prisma.ministry.findFirst({
    where: { id, status: "ACTIVE" },
    select: { id: true, code: true, name: true },
  });
}

export async function closeMemberMemberships(
  tx: Prisma.TransactionClient,
  input: {
    memberId: string;
    effectiveDate: string;
    reason: string;
    actorId: string;
  },
): Promise<MinistryClosure[]> {
  const memberships = await tx.ministryMembership.findMany({
    where: { memberId: input.memberId, leftAt: null },
    include: {
      ministry: {
        select: { code: true, name: true },
      },
      assignments: {
        where: { isActive: true },
        include: {
          position: { select: { name: true } },
        },
      },
    },
  });

  if (memberships.length === 0) {
    return [];
  }

  const reason = input.reason.trim().slice(0, 200);

  if (reason.length < 10) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Alasan penutupan keanggotaan komisi minimal 10 karakter.",
    );
  }

  const leftAt = dateOnlyToUtc(input.effectiveDate);

  for (const membership of memberships) {
    for (const assignment of membership.assignments) {
      await tx.ministryAssignment.update({
        where: { id: assignment.id },
        data: {
          endDate: leftAt,
          isActive: false,
          reason,
        },
      });
    }

    await tx.ministryMembership.update({
      where: { id: membership.id },
      data: {
        leftAt,
        reason,
      },
    });
  }

  return memberships.map((membership) => ({
    ministryId: membership.ministryId,
    ministryCode: membership.ministry.code,
    ministryName: membership.ministry.name,
    membershipId: membership.id,
    memberId: membership.memberId,
    leftAt: input.effectiveDate,
    reason,
    assignments: membership.assignments.map((assignment) => ({
      id: assignment.id,
      positionId: assignment.positionId,
      positionName: assignment.position.name,
    })),
  }));
}

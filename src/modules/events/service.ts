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
import { notifyEventParticipants } from "./notifications";
import {
  dateOnlyToUtc,
  formatDateOnly,
  todayWibDate,
} from "@/modules/members/normalize";
import {
  formatTimeOnly,
  timeOnlyToUtc,
  toEventDetail,
  toEventList,
  toEventParticipant,
  toEventRegistration,
  toEventSchedule,
  toPublicEventDetail,
  toPublicEventList,
} from "./serializers";
import type {
  EventCancelInput,
  EventCreateInput,
  EventListQuery,
  EventParticipantCreateInput,
  EventParticipantListQuery,
  EventParticipantStatus,
  EventParticipantStatusUpdateInput,
  EventPublicListQuery,
  EventPublicRegistrationInput,
  EventRegistrationCloseInput,
  EventRegistrationUpdateInput,
  EventScheduleCreateInput,
  EventScheduleUpdateInput,
  EventUpdateInput,
} from "./schemas";

const PUBLIC_CACHE_TAG = "events-public";
const ACTIVE_PARTICIPANT_STATUSES: EventParticipantStatus[] = [
  "REGISTERED",
  "CONFIRMED",
  "ATTENDED",
  "NO_SHOW",
];
const ACTIVE_STATUS_SET = new Set<EventParticipantStatus>(
  ACTIVE_PARTICIPANT_STATUSES,
);
const PUBLIC_CONTACT = { name: "Sekretariat Jemaat", phone: null as string | null };

const eventAuthorSelect = {
  select: { id: true, fullName: true },
} as const;

const scheduleOrderBy: Prisma.EventScheduleOrderByWithRelationInput[] = [
  { scheduleDate: "asc" },
  { startTime: "asc" },
  { sortOrder: "asc" },
];

const eventListInclude = {
  schedules: { select: { id: true } },
  registration: true,
  participants: { select: { status: true } },
} satisfies Prisma.EventInclude;

const eventDetailInclude = {
  schedules: { orderBy: scheduleOrderBy },
  registration: true,
  createdByUser: eventAuthorSelect,
  updatedByUser: eventAuthorSelect,
} satisfies Prisma.EventInclude;

const participantInclude = {
  member: {
    select: {
      id: true,
      fullName: true,
      memberNumber: true,
      status: true,
    },
  },
} satisfies Prisma.EventParticipantInclude;

const WIB_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  hourCycle: "h23",
});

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
  const key = `events:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan data kegiatan. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicReadRateLimit(ip: string | null): Promise<void> {
  const key = `events:public:read:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, 60);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan kegiatan. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

async function enforcePublicRegistrationRateLimit(
  ip: string | null,
  eventId: string,
): Promise<void> {
  const ipKey = `events:public:register:ip:${hashValue(ip ?? "unknown")}`;
  const eventKey = `events:public:register:event:${hashValue(eventId)}`;
  const [ipState, eventState] = await Promise.all([
    getRateLimit(ipKey, 5),
    getRateLimit(eventKey, 30),
  ]);

  const limitedState = !ipState.allowed
    ? ipState
    : !eventState.allowed
      ? eventState
      : null;

  if (limitedState) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak percobaan pendaftaran. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(limitedState),
    );
  }

  await Promise.all([
    recordRateLimitFailure(ipKey, 3_600),
    recordRateLimitFailure(eventKey, 3_600),
  ]);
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

function addYears(value: string, years: number): string {
  const date = dateOnlyToUtc(value);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + years);

  if (date.getUTCMonth() !== month) {
    date.setUTCDate(0);
  }

  return formatDateOnly(date);
}

function monthRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, monthNumber, 0));

  return {
    from: `${month}-01`,
    to: formatDateOnly(end),
  };
}

function nowWibParts(): { date: string; time: string } {
  const parts = Object.fromEntries(
    WIB_DATE_TIME_FORMATTER.formatToParts(new Date())
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  const hour = parts.hour === "24" ? "00" : parts.hour;

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
  };
}

function minutesFromTime(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function validateScheduleDate(scheduleDate: string): void {
  const today = todayWibDate();

  if (scheduleDate < "2000-01-01" || scheduleDate > addYears(today, 3)) {
    throw new ApiError(
      422,
      "EVT_SCHEDULE_TIME_INVALID",
      "Tanggal jadwal di luar rentang yang diizinkan.",
    );
  }
}

function validateScheduleTime(startTime: string, endTime: string): void {
  const start = minutesFromTime(startTime);
  const end = minutesFromTime(endTime);

  if (startTime < "04:00" || startTime > "23:00") {
    throw new ApiError(
      422,
      "EVT_SCHEDULE_TIME_INVALID",
      "Jam mulai tidak valid.",
    );
  }

  if (end <= start) {
    throw new ApiError(
      422,
      "EVT_SCHEDULE_TIME_INVALID",
      "Jam selesai harus setelah jam mulai.",
    );
  }

  if (end - start > 12 * 60) {
    throw new ApiError(
      422,
      "EVT_SCHEDULE_TIME_INVALID",
      "Durasi jadwal maksimal 12 jam.",
    );
  }
}

function assertEventMutable(status: string): void {
  if (status === "COMPLETED" || status === "CANCELLED") {
    throw new ApiError(
      409,
      "EVT_EVENT_LOCKED",
      "Event yang sudah selesai atau dibatalkan tidak dapat diubah.",
    );
  }
}

function slugify(value: string): string {
  const normalized = value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 155);

  return normalized.length >= 3 ? normalized : "kegiatan";
}

async function resolveUniqueSlug(
  db: Prisma.TransactionClient | typeof prisma,
  requested: string | undefined,
  title: string,
  excludeId?: string,
): Promise<string> {
  const base = slugify(requested ?? title);
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = await db.event.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }

    const suffixText = `-${suffix}`;
    candidate = `${base.slice(0, 160 - suffixText.length)}${suffixText}`;
    suffix += 1;
  }
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidPhone(value: string): boolean {
  return /^\+?\d{8,20}$/.test(value);
}

function normalizeEmail(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase() ?? "";
  return trimmed || null;
}

function normalizePhone(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

function assertEmail(value: string | null): void {
  if (value && !isValidEmail(value)) {
    throw new ApiError(422, "EVT_EMAIL_INVALID", "Format email tidak valid.");
  }
}

function assertPhone(value: string | null): void {
  if (value && !isValidPhone(value)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Nomor telepon harus 8–20 digit, boleh diawali +.",
    );
  }
}

async function lockEvent(
  tx: Prisma.TransactionClient,
  eventId: string,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "events" WHERE "id" = ${eventId}::uuid FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
  }
}

async function lockRegistration(
  tx: Prisma.TransactionClient,
  eventId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT "id" FROM "event_registrations"
    WHERE "event_id" = ${eventId}::uuid
    FOR UPDATE
  `;
}

async function findEventDetailOrThrow(
  id: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const event = await db.event.findUnique({
    where: { id },
    include: eventDetailInclude,
  });

  if (!event) {
    throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
  }

  return event;
}

async function participantSummary(
  eventId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const rows = await db.eventParticipant.groupBy({
    by: ["status"],
    where: { eventId },
    _count: { _all: true },
  });

  const summary = {
    total: 0,
    active: 0,
    registered: 0,
    confirmed: 0,
    cancelled: 0,
    attended: 0,
    noShow: 0,
  };

  for (const row of rows) {
    const count = row._count._all;
    summary.total += count;

    if (row.status === "REGISTERED") {
      summary.registered = count;
    } else if (row.status === "CONFIRMED") {
      summary.confirmed = count;
    } else if (row.status === "CANCELLED") {
      summary.cancelled = count;
    } else if (row.status === "ATTENDED") {
      summary.attended = count;
    } else if (row.status === "NO_SHOW") {
      summary.noShow = count;
    }

    if (ACTIVE_STATUS_SET.has(row.status)) {
      summary.active += count;
    }
  }

  return summary;
}

function activeCountFromStatuses(
  participants: Array<{ status: EventParticipantStatus }>,
): number {
  return participants.filter((participant) =>
    ACTIVE_STATUS_SET.has(participant.status),
  ).length;
}

function effectiveRegistrationStatus(
  registration: {
    isOpen: boolean;
    opensAt: Date;
    closesAt: Date;
    quota: number | null;
  } | null,
  activeParticipantCount: number,
  now: Date = new Date(),
): "SCHEDULED" | "OPEN" | "FULL" | "CLOSED" {
  if (!registration || !registration.isOpen) {
    return "CLOSED";
  }

  if (now < registration.opensAt) {
    return "SCHEDULED";
  }

  if (now >= registration.closesAt) {
    return "CLOSED";
  }

  if (
    registration.quota !== null &&
    activeParticipantCount >= registration.quota
  ) {
    return "FULL";
  }

  return "OPEN";
}

async function buildEventDetail(eventId: string) {
  const event = await findEventDetailOrThrow(eventId);
  const summary = await participantSummary(eventId);

  return toEventDetail(event, {
    activeParticipantCount: summary.active,
    effectiveStatus: effectiveRegistrationStatus(
      event.registration,
      summary.active,
    ),
    participantSummary: summary,
  });
}

function eventStartParts(event: {
  schedules: Array<{ scheduleDate: Date; startTime: Date }>;
}): { date: string; time: string } | null {
  const first = event.schedules[0];

  if (!first) {
    return null;
  }

  return {
    date: formatDateOnly(first.scheduleDate),
    time: formatTimeOnly(first.startTime),
  };
}

function assertEventStartReached(event: {
  schedules: Array<{ scheduleDate: Date; startTime: Date }>;
}): void {
  const start = eventStartParts(event);
  const today = todayWibDate();

  if (!start || start.date > today) {
    throw new ApiError(
      422,
      "EVT_EVENT_NOT_STARTED",
      "Kehadiran dapat dicatat setelah tanggal event dimulai.",
    );
  }
}

function assertEventNotStarted(event: {
  schedules: Array<{ scheduleDate: Date; startTime: Date }>;
}): void {
  const start = eventStartParts(event);

  if (!start) {
    return;
  }

  const now = nowWibParts();

  if (now.date > start.date || (now.date === start.date && now.time >= start.time)) {
    throw new ApiError(
      422,
      "EVT_EVENT_ALREADY_STARTED",
      "Event sudah dimulai.",
    );
  }
}

async function assertNoScheduleOverlap(
  tx: Prisma.TransactionClient,
  eventId: string,
  scheduleDate: string,
  startTime: string,
  endTime: string,
  excludeScheduleId?: string,
): Promise<void> {
  const overlapping = await tx.eventSchedule.findFirst({
    where: {
      eventId,
      scheduleDate: dateOnlyToUtc(scheduleDate),
      ...(excludeScheduleId ? { id: { not: excludeScheduleId } } : {}),
      startTime: { lt: timeOnlyToUtc(endTime) },
      endTime: { gt: timeOnlyToUtc(startTime) },
    },
    select: { id: true },
  });

  if (overlapping) {
    throw new ApiError(
      409,
      "EVT_SCHEDULE_OVERLAP",
      "Jadwal event beririsan dengan jadwal lain.",
    );
  }
}

async function refreshEventScheduleRange(
  tx: Prisma.TransactionClient,
  eventId: string,
): Promise<void> {
  const aggregate = await tx.eventSchedule.aggregate({
    where: { eventId },
    _min: { scheduleDate: true },
    _max: { scheduleDate: true },
  });

  await tx.event.update({
    where: { id: eventId },
    data: {
      firstScheduleDate: aggregate._min.scheduleDate,
      lastScheduleDate: aggregate._max.scheduleDate,
      updatedAt: new Date(),
    },
  });
}

function assertRegistrationPeriod(
  opensAt: Date,
  closesAt: Date,
  schedules: Array<{ scheduleDate: Date; endTime: Date }>,
): void {
  if (
    Number.isNaN(opensAt.getTime()) ||
    Number.isNaN(closesAt.getTime()) ||
    closesAt <= opensAt
  ) {
    throw new ApiError(
      422,
      "EVT_REGISTRATION_PERIOD_INVALID",
      "Waktu tutup harus setelah waktu buka.",
    );
  }

  const lastSchedule = schedules[schedules.length - 1];

  if (!lastSchedule) {
    throw new ApiError(
      422,
      "EVT_REGISTRATION_AFTER_SCHEDULE",
      "Tambahkan jadwal sebelum mengatur pendaftaran.",
    );
  }

  const latestScheduleEnd = new Date(
    `${formatDateOnly(lastSchedule.scheduleDate)}T${formatTimeOnly(lastSchedule.endTime)}:00+07:00`,
  );

  if (closesAt > latestScheduleEnd) {
    throw new ApiError(
      422,
      "EVT_REGISTRATION_AFTER_SCHEDULE",
      "Pendaftaran harus ditutup sebelum jadwal terakhir.",
    );
  }
}

function assertQuotaValue(quota: number | null | undefined): void {
  if (quota !== null && quota !== undefined && (quota < 1 || quota > 10_000)) {
    throw new ApiError(422, "EVT_QUOTA_INVALID", "Kuota harus 1–10.000.");
  }
}

async function assertQuotaAvailable(
  tx: Prisma.TransactionClient,
  eventId: string,
  quota: number | null,
): Promise<void> {
  if (quota === null) {
    return;
  }

  const active = await tx.eventParticipant.count({
    where: {
      eventId,
      status: { in: ACTIVE_PARTICIPANT_STATUSES },
    },
  });

  if (active >= quota) {
    throw new ApiError(409, "EVT_QUOTA_FULL", "Kuota pendaftaran sudah penuh.");
  }
}

function notifyableParticipantWhere(
  eventId: string,
): Prisma.EventParticipantWhereInput {
  return {
    eventId,
    status: { in: ACTIVE_PARTICIPANT_STATUSES },
    externalEmail: { not: null },
  };
}

async function countNotifyableParticipants(eventId: string): Promise<number> {
  return prisma.eventParticipant.count({
    where: notifyableParticipantWhere(eventId),
  });
}

function assertParticipantTransition(
  from: EventParticipantStatus,
  to: EventParticipantStatus,
): void {
  const allowed: Record<EventParticipantStatus, EventParticipantStatus[]> = {
    REGISTERED: ["CONFIRMED", "CANCELLED", "ATTENDED", "NO_SHOW"],
    CONFIRMED: ["CANCELLED", "ATTENDED", "NO_SHOW"],
    CANCELLED: [],
    ATTENDED: [],
    NO_SHOW: ["ATTENDED"],
  };

  if (!allowed[from].includes(to)) {
    throw new ApiError(
      409,
      "EVT_STATUS_TRANSITION_INVALID",
      "Perubahan status peserta tidak diizinkan.",
    );
  }
}

function assertValidReason(reason: string | undefined, message: string): string {
  if (!reason || reason.trim().length < 10 || reason.trim().length > 200) {
    throw new ApiError(422, "VALIDATION_ERROR", message);
  }

  return reason.trim();
}

async function resolveParticipantIdentity(
  db: Prisma.TransactionClient,
  input: EventParticipantCreateInput,
): Promise<{
  memberId: string | null;
  displayName: string;
  externalEmail: string | null;
  externalPhone: string | null;
  externalOrigin: string | null;
  notes: string | null;
}> {
  const memberId = input.memberId ?? null;
  const externalName = input.externalName?.trim() || null;
  const hasMember = Boolean(memberId);
  const hasExternal = Boolean(externalName);

  if (hasMember && hasExternal) {
    throw new ApiError(
      422,
      "EVT_PARTICIPANT_IDENTITY_CONFLICT",
      "Pilih anggota atau isi nama peserta, bukan keduanya.",
    );
  }

  if (!hasMember && !hasExternal) {
    throw new ApiError(
      422,
      "EVT_PARTICIPANT_IDENTITY_REQUIRED",
      "Pilih anggota atau isi nama peserta.",
    );
  }

  if (memberId) {
    const member = await db.member.findUnique({
      where: { id: memberId },
      select: { id: true, fullName: true, status: true },
    });

    if (!member) {
      throw new ApiError(422, "MEMBER_NOT_FOUND", "Anggota tidak ditemukan.");
    }

    if (member.status !== "ACTIVE") {
      throw new ApiError(422, "EVT_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
    }

    return {
      memberId: member.id,
      displayName: member.fullName,
      externalEmail: normalizeEmail(input.externalEmail),
      externalPhone: normalizePhone(input.externalPhone),
      externalOrigin: input.externalOrigin?.trim() || null,
      notes: input.notes ?? null,
    };
  }

  return {
    memberId: null,
    displayName: externalName as string,
    externalEmail: normalizeEmail(input.externalEmail),
    externalPhone: normalizePhone(input.externalPhone),
    externalOrigin: input.externalOrigin?.trim() || null,
    notes: input.notes ?? null,
  };
}

async function findParticipantOrThrow(
  tx: Prisma.TransactionClient,
  eventId: string,
  participantId: string,
) {
  const participant = await tx.eventParticipant.findFirst({
    where: { id: participantId, eventId },
    include: participantInclude,
  });

  if (!participant) {
    throw new ApiError(
      404,
      "EVT_PARTICIPANT_NOT_FOUND",
      "Peserta event tidak ditemukan.",
    );
  }

  return participant;
}

export async function listEvents(actor: AuthSession, query: EventListQuery) {
  requirePermission(actor, "events.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const pagination = getPagination(query);
  const where: Prisma.EventWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.from ? { lastScheduleDate: { gte: dateOnlyToUtc(query.from) } } : {}),
    ...(query.to ? { firstScheduleDate: { lte: dateOnlyToUtc(query.to) } } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: "insensitive" } },
            { slug: { contains: query.search, mode: "insensitive" } },
            { description: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.EventOrderByWithRelationInput[] =
    query.sort === "title"
      ? [{ title: query.order }]
      : query.sort === "createdAt"
        ? [{ createdAt: query.order }]
        : [{ firstScheduleDate: query.order }, { createdAt: "desc" }];

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      include: eventListInclude,
      orderBy,
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.event.count({ where }),
  ]);

  return {
    data: rows.map((event) => {
      const active = activeCountFromStatuses(event.participants);

      return toEventList(event, {
        activeParticipantCount: active,
        effectiveStatus: effectiveRegistrationStatus(event.registration, active),
      });
    }),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function getEvent(actor: AuthSession, id: string) {
  requirePermission(actor, "events.read");
  await enforceRateLimit(actor, "read", 300, 60);

  return buildEventDetail(id);
}

export async function createEvent(
  actor: AuthSession,
  input: EventCreateInput,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const slug = await resolveUniqueSlug(prisma, input.slug, input.title);

  const created = await prisma.event.create({
    data: {
      title: input.title,
      slug,
      category: input.category,
      description: input.description ?? null,
      coverImageUrl: input.coverImageUrl ?? null,
      isPublic: input.isPublic,
      createdBy: actor.user.id,
    },
    include: eventDetailInclude,
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_CREATED",
    module: "events",
    entityType: "event",
    entityId: created.id,
    description: "Membuat event",
    metadata: {
      eventId: created.id,
      eventTitle: created.title,
      eventSlug: created.slug,
      eventCategory: created.category,
      isPublic: created.isPublic,
    },
  });

  invalidatePublicCache();

  return toEventDetail(created, {
    activeParticipantCount: 0,
    effectiveStatus: "CLOSED",
    participantSummary: {
      total: 0,
      active: 0,
      registered: 0,
      confirmed: 0,
      cancelled: 0,
      attended: 0,
      noShow: 0,
    },
  });
}

export async function updateEvent(
  actor: AuthSession,
  id: string,
  input: EventUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, id);
    const existing = await findEventDetailOrThrow(id, tx);
    assertEventMutable(existing.status);
    assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

    const title = input.title ?? existing.title;
    const slug =
      input.slug !== undefined
        ? await resolveUniqueSlug(tx, input.slug, title, id)
        : existing.slug;

    const updated = await tx.event.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.coverImageUrl !== undefined
          ? { coverImageUrl: input.coverImageUrl }
          : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        updatedBy: actor.user.id,
        updatedAt: new Date(),
      },
      include: eventDetailInclude,
    });

    const changedFields = (
      [
        "title",
        "slug",
        "category",
        "description",
        "coverImageUrl",
        "isPublic",
      ] as const
    ).filter((field) => existing[field] !== updated[field]);

    if (changedFields.length === 0) {
      throw new ApiError(
        422,
        "EVT_NO_CHANGES",
        "Tidak ada perubahan untuk disimpan.",
      );
    }

    return { updated, changedFields };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_UPDATED",
    module: "events",
    entityType: "event",
    entityId: id,
    description: "Mengubah event",
    metadata: {
      eventId: id,
      eventTitle: result.updated.title,
      eventSlug: result.updated.slug,
      changedFields: result.changedFields,
    },
  });

  if (result.updated.status === "PUBLISHED") {
    await dispatchNotificationBestEffort({
      eventType: "EVENT_SCHEDULE_UPDATED",
      module: "events",
      entityType: "event",
      entityId: id,
      dedupeKey: `event_updated:${id}:${new Date().toISOString().slice(0, 13)}`,
      linkUrl: `/cms/events/${id}`,
      variables: {
        entityName: result.updated.title,
        action: "Periksa perubahan event",
        link: `/cms/events/${id}`,
      },
    });
  }

  invalidatePublicCache();

  return buildEventDetail(id);
}

export async function publishEvent(
  actor: AuthSession,
  id: string,
  input: { expectedUpdatedAt?: string },
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  await prisma.$transaction(async (tx) => {
    await lockEvent(tx, id);
    const existing = await findEventDetailOrThrow(id, tx);

    if (existing.status !== "DRAFT") {
      throw new ApiError(
        409,
        "EVT_EVENT_LOCKED",
        "Event ini tidak dapat dipublikasikan dari status saat ini.",
      );
    }

    assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

    if (!existing.description || existing.description.trim().length === 0) {
      throw new ApiError(
        422,
        "EVT_DESCRIPTION_REQUIRED",
        "Deskripsi wajib diisi sebelum publikasi.",
      );
    }

    if (existing.schedules.length === 0) {
      throw new ApiError(
        422,
        "EVT_SCHEDULE_REQUIRED",
        "Event harus memiliki minimal satu jadwal.",
      );
    }

    await tx.event.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        updatedBy: actor.user.id,
        updatedAt: new Date(),
      },
    });
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_PUBLISHED",
    module: "events",
    entityType: "event",
    entityId: id,
    description: "Mempublikasikan event",
    metadata: { eventId: id, statusFrom: "DRAFT", statusTo: "PUBLISHED" },
  });

  invalidatePublicCache();

  const detail = await buildEventDetail(id);

  await dispatchNotificationBestEffort({
    eventType: "EVENT_PUBLISHED",
    module: "events",
    entityType: "event",
    entityId: id,
    dedupeKey: `event_published:${id}`,
    linkUrl: `/cms/events/${id}`,
    variables: {
      entityName: detail.title,
      action: "Event dipublikasikan",
      link: `/cms/events/${id}`,
    },
  });

  return detail;
}

export async function completeEvent(
  actor: AuthSession,
  id: string,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  await prisma.$transaction(async (tx) => {
    await lockEvent(tx, id);
    const existing = await findEventDetailOrThrow(id, tx);

    if (existing.status !== "PUBLISHED") {
      throw new ApiError(
        409,
        "EVT_EVENT_LOCKED",
        "Event hanya dapat diselesaikan dari status terbit.",
      );
    }

    await tx.event.update({
      where: { id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        updatedBy: actor.user.id,
        updatedAt: new Date(),
      },
    });
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_COMPLETED",
    module: "events",
    entityType: "event",
    entityId: id,
    description: "Menandai event selesai",
    metadata: { eventId: id, statusFrom: "PUBLISHED", statusTo: "COMPLETED" },
  });

  invalidatePublicCache();

  return buildEventDetail(id);
}

export async function cancelEvent(
  actor: AuthSession,
  id: string,
  input: EventCancelInput,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  if (!input.reason) {
    throw new ApiError(
      422,
      "EVT_CANCEL_REASON_REQUIRED",
      "Alasan pembatalan wajib diisi.",
    );
  }

  if (input.reason.length < 10 || input.reason.length > 200) {
    throw new ApiError(
      422,
      "EVT_CANCEL_REASON_REQUIRED",
      "Alasan pembatalan wajib diisi, 10–200 karakter.",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, id);
    const existing = await findEventDetailOrThrow(id, tx);
    assertEventMutable(existing.status);
    assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

    const now = new Date();
    const notificationsQueued = await tx.eventParticipant.count({
      where: notifyableParticipantWhere(id),
    });

    const cancelled = await tx.eventParticipant.updateMany({
      where: { eventId: id, status: { not: "CANCELLED" } },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelReason: "EVENT_CANCELLED",
        updatedAt: now,
      },
    });

    if (existing.registration) {
      await tx.eventRegistration.update({
        where: { eventId: id },
        data: {
          isOpen: false,
          closedAt: now,
          updatedBy: actor.user.id,
          updatedAt: now,
        },
      });
    }

    await tx.event.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelReason: input.reason,
        updatedBy: actor.user.id,
        updatedAt: now,
      },
    });

    return {
      eventTitle: existing.title,
      eventSlug: existing.slug,
      cancelledParticipants: cancelled.count,
      notificationsQueued,
    };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_CANCELLED",
    module: "events",
    entityType: "event",
    entityId: id,
    description: "Membatalkan event",
    metadata: {
      eventId: id,
      reason: input.reason,
      statusTo: "CANCELLED",
      cancelledParticipants: result.cancelledParticipants,
      notificationsQueued: result.notificationsQueued,
    },
  });

  await dispatchNotificationBestEffort({
    eventType: "EVENT_CANCELLED",
    module: "events",
    entityType: "event",
    entityId: id,
    dedupeKey: `event_cancelled:${id}`,
    linkUrl: `/cms/events/${id}`,
    variables: {
      entityName: result.eventTitle,
      action: "Event dibatalkan",
      link: `/cms/events/${id}`,
    },
  });

  const participantNotifications = await notifyEventParticipants({
    event: {
      id,
      title: result.eventTitle,
      slug: result.eventSlug,
    },
    eventType: "EVENT_PARTICIPANT_CANCELLED",
    action: `Alasan pembatalan: ${input.reason}`,
    dedupeKeyPrefix: "event_participant_cancelled",
    where: {
      status: "CANCELLED",
      cancelReason: "EVENT_CANCELLED",
    },
  });

  invalidatePublicCache();

  return {
    id,
    status: "CANCELLED",
    cancelledParticipants: result.cancelledParticipants,
    notificationsQueued: participantNotifications.queued,
  };
}

export async function addEventSchedule(
  actor: AuthSession,
  eventId: string,
  input: EventScheduleCreateInput,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  validateScheduleDate(input.scheduleDate);
  validateScheduleTime(input.startTime, input.endTime);

  const created = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    assertEventMutable(event.status);
    await assertNoScheduleOverlap(
      tx,
      eventId,
      input.scheduleDate,
      input.startTime,
      input.endTime,
    );

    const schedule = await tx.eventSchedule.create({
      data: {
        eventId,
        title: input.title ?? null,
        scheduleDate: dateOnlyToUtc(input.scheduleDate),
        startTime: timeOnlyToUtc(input.startTime),
        endTime: timeOnlyToUtc(input.endTime),
        location: input.location,
        notes: input.notes ?? null,
        sortOrder: input.sortOrder ?? event.schedules.length,
      },
    });

    await refreshEventScheduleRange(tx, eventId);
    return schedule;
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_SCHEDULE_CREATED",
    module: "events",
    entityType: "event_schedule",
    entityId: created.id,
    description: "Menambahkan jadwal event",
    metadata: {
      eventId,
      scheduleId: created.id,
      title: created.title,
      serviceDate: formatDateOnly(created.scheduleDate),
      startTime: formatTimeOnly(created.startTime),
      endTime: formatTimeOnly(created.endTime),
      location: created.location,
    },
  });

  invalidatePublicCache();

  return toEventSchedule(created);
}

export async function updateEventSchedule(
  actor: AuthSession,
  eventId: string,
  scheduleId: string,
  input: EventScheduleUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    assertEventMutable(event.status);

    const existing = event.schedules.find(
      (schedule) => schedule.id === scheduleId,
    );

    if (!existing) {
      throw new ApiError(
        404,
        "EVT_SCHEDULE_NOT_FOUND",
        "Jadwal event tidak ditemukan.",
      );
    }

    assertStaleData(input.expectedUpdatedAt, existing.updatedAt);

    const scheduleDate =
      input.scheduleDate ?? formatDateOnly(existing.scheduleDate);
    const startTime = input.startTime ?? formatTimeOnly(existing.startTime);
    const endTime = input.endTime ?? formatTimeOnly(existing.endTime);

    validateScheduleDate(scheduleDate);
    validateScheduleTime(startTime, endTime);

    await assertNoScheduleOverlap(
      tx,
      eventId,
      scheduleDate,
      startTime,
      endTime,
      scheduleId,
    );

    const updated = await tx.eventSchedule.update({
      where: { id: scheduleId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.scheduleDate !== undefined
          ? { scheduleDate: dateOnlyToUtc(input.scheduleDate) }
          : {}),
        ...(input.startTime !== undefined
          ? { startTime: timeOnlyToUtc(input.startTime) }
          : {}),
        ...(input.endTime !== undefined
          ? { endTime: timeOnlyToUtc(input.endTime) }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        updatedAt: new Date(),
      },
    });

    const changedFields = (
      [
        "title",
        "scheduleDate",
        "startTime",
        "endTime",
        "location",
        "notes",
        "sortOrder",
      ] as const
    ).filter((field) => {
      if (field === "scheduleDate") {
        return (
          formatDateOnly(existing.scheduleDate) !==
          formatDateOnly(updated.scheduleDate)
        );
      }

      if (field === "startTime") {
        return (
          formatTimeOnly(existing.startTime) !==
          formatTimeOnly(updated.startTime)
        );
      }

      if (field === "endTime") {
        return (
          formatTimeOnly(existing.endTime) !== formatTimeOnly(updated.endTime)
        );
      }

      return existing[field] !== updated[field];
    });

    if (changedFields.length === 0) {
      throw new ApiError(
        422,
        "EVT_NO_CHANGES",
        "Tidak ada perubahan untuk disimpan.",
      );
    }

    await refreshEventScheduleRange(tx, eventId);

    return {
      updated,
      changedFields,
      eventTitle: event.title,
      eventSlug: event.slug,
      notifyChanged:
        event.status === "PUBLISHED" &&
        changedFields.some((field) =>
          ["scheduleDate", "startTime", "endTime", "location"].includes(field),
        ),
    };
  });

  let notificationsQueued = result.notifyChanged
    ? await countNotifyableParticipants(eventId)
    : 0;

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_SCHEDULE_UPDATED",
    module: "events",
    entityType: "event_schedule",
    entityId: scheduleId,
    description: "Mengubah jadwal event",
    metadata: {
      eventId,
      scheduleId,
      changedFields: result.changedFields,
      notificationsQueued,
    },
  });

  if (result.notifyChanged) {
    const scheduleSummary = `${formatDateOnly(result.updated.scheduleDate)} ${formatTimeOnly(result.updated.startTime)}–${formatTimeOnly(result.updated.endTime)}${result.updated.location ? ` di ${result.updated.location}` : ""}`;

    await dispatchNotificationBestEffort({
      eventType: "EVENT_SCHEDULE_UPDATED",
      module: "events",
      entityType: "event",
      entityId: eventId,
      dedupeKey: `event_updated:${eventId}:${new Date().toISOString().slice(0, 13)}`,
      linkUrl: `/cms/events/${eventId}`,
      variables: {
        entityName: result.eventTitle,
        action: "Jadwal event berubah",
        link: `/cms/events/${eventId}`,
      },
    });

    const participantNotifications = await notifyEventParticipants({
      event: {
        id: eventId,
        title: result.eventTitle,
        slug: result.eventSlug,
      },
      eventType: "EVENT_PARTICIPANT_SCHEDULE_CHANGED",
      action: `Jadwal baru: ${scheduleSummary}.`,
      dedupeKeyPrefix: "event_participant_schedule_changed",
      dedupeKeySuffix: new Date().toISOString().slice(0, 13),
      where: { status: { in: ["REGISTERED", "CONFIRMED"] } },
    });

    notificationsQueued = participantNotifications.queued;
  }

  invalidatePublicCache();

  return {
    ...toEventSchedule(result.updated),
    notificationsQueued,
  };
}

export async function deleteEventSchedule(
  actor: AuthSession,
  eventId: string,
  scheduleId: string,
  requestId: string,
) {
  requirePermission(actor, "events.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    assertEventMutable(event.status);

    const existing = event.schedules.find(
      (schedule) => schedule.id === scheduleId,
    );

    if (!existing) {
      throw new ApiError(
        404,
        "EVT_SCHEDULE_NOT_FOUND",
        "Jadwal event tidak ditemukan.",
      );
    }

    if (event.status === "PUBLISHED" && event.schedules.length <= 1) {
      throw new ApiError(
        422,
        "EVT_LAST_SCHEDULE",
        "Jadwal terakhir tidak dapat dihapus dari event yang dipublikasikan.",
      );
    }

    await tx.eventSchedule.delete({ where: { id: scheduleId } });
    await refreshEventScheduleRange(tx, eventId);
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_SCHEDULE_DELETED",
    module: "events",
    entityType: "event_schedule",
    entityId: scheduleId,
    description: "Menghapus jadwal event",
    metadata: { eventId, scheduleId },
  });

  invalidatePublicCache();

  return { id: scheduleId, eventId, deleted: true };
}

export async function configureEventRegistration(
  actor: AuthSession,
  eventId: string,
  input: EventRegistrationUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "events.registration.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  assertQuotaValue(input.quota);

  const opensAt = new Date(input.opensAt);
  const closesAt = new Date(input.closesAt);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    assertEventMutable(event.status);
    assertStaleData(input.expectedUpdatedAt, event.updatedAt);
    assertRegistrationPeriod(opensAt, closesAt, event.schedules);

    const summary = await participantSummary(eventId, tx);

    if (input.quota !== null && input.quota !== undefined && input.quota < summary.active) {
      throw new ApiError(
        409,
        "EVT_QUOTA_BELOW_REGISTERED",
        "Kuota tidak boleh lebih kecil dari jumlah peserta aktif.",
      );
    }

    const existing = event.registration;
    const registration = existing
      ? await tx.eventRegistration.update({
          where: { eventId },
          data: {
            opensAt,
            closesAt,
            quota: input.quota ?? null,
            updatedBy: actor.user.id,
            updatedAt: new Date(),
          },
        })
      : await tx.eventRegistration.create({
          data: {
            eventId,
            opensAt,
            closesAt,
            quota: input.quota ?? null,
            updatedBy: actor.user.id,
          },
        });

    await tx.event.update({
      where: { id: eventId },
      data: { updatedAt: new Date() },
    });

    const onlyQuotaChanged =
      existing !== null &&
      existing.opensAt.getTime() === opensAt.getTime() &&
      existing.closesAt.getTime() === closesAt.getTime() &&
      existing.quota !== registration.quota;

    return {
      registration,
      activeParticipantCount: summary.active,
      onlyQuotaChanged,
    };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: result.onlyQuotaChanged
      ? "EVENT_QUOTA_UPDATED"
      : "EVENT_REGISTRATION_CONFIGURED",
    module: "events",
    entityType: "event_registration",
    entityId: result.registration.id,
    description: "Mengatur pendaftaran event",
    metadata: {
      eventId,
      registrationId: result.registration.id,
      opensAt: result.registration.opensAt.toISOString(),
      closesAt: result.registration.closesAt.toISOString(),
      quota: result.registration.quota,
      activeParticipantCount: result.activeParticipantCount,
    },
  });

  invalidatePublicCache();

  return toEventRegistration(result.registration, {
    activeParticipantCount: result.activeParticipantCount,
    effectiveStatus: effectiveRegistrationStatus(
      result.registration,
      result.activeParticipantCount,
    ),
  });
}

export async function openEventRegistration(
  actor: AuthSession,
  eventId: string,
  input: { expectedUpdatedAt?: string },
  requestId: string,
) {
  requirePermission(actor, "events.registration.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    await lockRegistration(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);

    if (event.status === "DRAFT") {
      throw new ApiError(
        422,
        "EVT_EVENT_NOT_PUBLISHED",
        "Event belum dipublikasikan.",
      );
    }

    if (event.status === "COMPLETED" || event.status === "CANCELLED") {
      throw new ApiError(
        409,
        "EVT_EVENT_LOCKED",
        "Event yang sudah selesai atau dibatalkan tidak dapat diubah.",
      );
    }

    assertStaleData(input.expectedUpdatedAt, event.updatedAt);

    if (!event.registration) {
      throw new ApiError(
        422,
        "EVT_REGISTRATION_NOT_CONFIGURED",
        "Konfigurasi pendaftaran belum dibuat.",
      );
    }

    const now = new Date();

    if (event.registration.closesAt <= now) {
      throw new ApiError(
        422,
        "EVT_REGISTRATION_PERIOD_INVALID",
        "Periode pendaftaran sudah berakhir.",
      );
    }

    const summary = await participantSummary(eventId, tx);
    const registration = await tx.eventRegistration.update({
      where: { eventId },
      data: {
        isOpen: true,
        openedAt: event.registration.openedAt ?? now,
        closedAt: null,
        updatedBy: actor.user.id,
        updatedAt: now,
      },
    });

    await tx.event.update({
      where: { id: eventId },
      data: { updatedAt: now },
    });

    return { registration, activeParticipantCount: summary.active };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_REGISTRATION_OPENED",
    module: "events",
    entityType: "event_registration",
    entityId: result.registration.id,
    description: "Membuka pendaftaran event",
    metadata: {
      eventId,
      registrationId: result.registration.id,
      opensAt: result.registration.opensAt.toISOString(),
      closesAt: result.registration.closesAt.toISOString(),
    },
  });

  invalidatePublicCache();

  return toEventRegistration(result.registration, {
    activeParticipantCount: result.activeParticipantCount,
    effectiveStatus: effectiveRegistrationStatus(
      result.registration,
      result.activeParticipantCount,
    ),
  });
}

export async function closeEventRegistration(
  actor: AuthSession,
  eventId: string,
  input: EventRegistrationCloseInput,
  requestId: string,
) {
  requirePermission(actor, "events.registration.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    await lockRegistration(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);

    if (event.status === "COMPLETED" || event.status === "CANCELLED") {
      throw new ApiError(
        409,
        "EVT_EVENT_LOCKED",
        "Event yang sudah selesai atau dibatalkan tidak dapat diubah.",
      );
    }

    assertStaleData(input.expectedUpdatedAt, event.updatedAt);

    if (!event.registration) {
      throw new ApiError(
        422,
        "EVT_REGISTRATION_NOT_CONFIGURED",
        "Konfigurasi pendaftaran belum dibuat.",
      );
    }

    const now = new Date();
    const summary = await participantSummary(eventId, tx);
    const registration = await tx.eventRegistration.update({
      where: { eventId },
      data: {
        isOpen: false,
        closedAt: now,
        updatedBy: actor.user.id,
        updatedAt: now,
      },
    });

    await tx.event.update({
      where: { id: eventId },
      data: { updatedAt: now },
    });

    return { registration, activeParticipantCount: summary.active };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_REGISTRATION_CLOSED",
    module: "events",
    entityType: "event_registration",
    entityId: result.registration.id,
    description: "Menutup pendaftaran event",
    metadata: {
      eventId,
      registrationId: result.registration.id,
      reason: input.reason ?? null,
    },
  });

  invalidatePublicCache();

  return toEventRegistration(result.registration, {
    activeParticipantCount: result.activeParticipantCount,
    effectiveStatus: effectiveRegistrationStatus(
      result.registration,
      result.activeParticipantCount,
    ),
  });
}

export async function listEventParticipants(
  actor: AuthSession,
  eventId: string,
  query: EventParticipantListQuery,
) {
  requirePermission(actor, "events.read");
  await enforceRateLimit(actor, "read", 300, 60);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true },
  });

  if (!event) {
    throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
  }

  const pagination = getPagination(query);
  const where: Prisma.EventParticipantWhereInput = {
    eventId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { displayName: { contains: query.search, mode: "insensitive" } },
            { externalEmail: { contains: query.search, mode: "insensitive" } },
            {
              member: {
                fullName: { contains: query.search, mode: "insensitive" },
              },
            },
            {
              member: {
                memberNumber: {
                  contains: query.search,
                  mode: "insensitive",
                },
              },
            },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.eventParticipant.findMany({
      where,
      include: participantInclude,
      orderBy: [{ registeredAt: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.eventParticipant.count({ where }),
  ]);

  const includeConfidential =
    actor.user.permissions.includes("events.participant.manage");

  return {
    data: rows.map((participant) =>
      toEventParticipant(participant, { includeConfidential }),
    ),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

export async function addEventParticipant(
  actor: AuthSession,
  eventId: string,
  input: EventParticipantCreateInput,
  requestId: string,
) {
  requirePermission(actor, "events.participant.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  assertEmail(normalizeEmail(input.externalEmail));
  assertPhone(normalizePhone(input.externalPhone));

  const created = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    await lockRegistration(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    assertEventMutable(event.status);

    const identity = await resolveParticipantIdentity(tx, input);

    if (identity.memberId) {
      const duplicate = await tx.eventParticipant.findFirst({
        where: {
          eventId,
          memberId: identity.memberId,
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ApiError(
          409,
          "EVT_PARTICIPANT_DUPLICATE",
          "Peserta sudah terdaftar pada event ini.",
        );
      }
    }

    await assertQuotaAvailable(tx, eventId, event.registration?.quota ?? null);

    const now = new Date();
    const status = input.status ?? "REGISTERED";
    const participant = await tx.eventParticipant.create({
      data: {
        eventId,
        memberId: identity.memberId,
        displayName: identity.displayName,
        externalEmail: identity.externalEmail,
        externalPhone: identity.externalPhone,
        externalOrigin: identity.externalOrigin,
        status,
        confirmedAt: status === "CONFIRMED" ? now : null,
        notes: identity.notes,
        createdBy: actor.user.id,
      },
      include: participantInclude,
    });

    await tx.event.update({
      where: { id: eventId },
      data: { updatedAt: now },
    });

    return {
      participant,
      eventTitle: event.title,
      eventSlug: event.slug,
      eventStatus: event.status,
    };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action: "EVENT_PARTICIPANT_ADDED",
    module: "events",
    entityType: "event_participant",
    entityId: created.participant.id,
    description: "Menambahkan peserta event",
    metadata: {
      eventId,
      participantId: created.participant.id,
      participantStatus: created.participant.status,
    },
  });

  if (
    created.eventStatus === "PUBLISHED" &&
    (created.participant.status === "REGISTERED" ||
      created.participant.status === "CONFIRMED")
  ) {
    await notifyEventParticipants({
      event: {
        id: eventId,
        title: created.eventTitle,
        slug: created.eventSlug,
      },
      eventType:
        created.participant.status === "CONFIRMED"
          ? "EVENT_PARTICIPANT_CONFIRMED"
          : "EVENT_REGISTRATION_CONFIRMED",
      action: "Peserta terdaftar pada kegiatan.",
      dedupeKeyPrefix:
        created.participant.status === "CONFIRMED"
          ? "event_participant_confirmed"
          : "event_registration_confirmed",
      participantIds: [created.participant.id],
    });
  }

  invalidatePublicCache();

  return toEventParticipant(created.participant, { includeConfidential: true });
}

export async function updateEventParticipantStatus(
  actor: AuthSession,
  eventId: string,
  participantId: string,
  input: EventParticipantStatusUpdateInput,
  requestId: string,
) {
  requirePermission(actor, "events.participant.manage");
  await enforceRateLimit(actor, "mutate", 60, 60);

  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const event = await findEventDetailOrThrow(eventId, tx);
    const participant = await findParticipantOrThrow(
      tx,
      eventId,
      participantId,
    );

    assertStaleData(input.expectedUpdatedAt, participant.updatedAt);

    if (participant.status === "CANCELLED") {
      throw new ApiError(
        409,
        "EVT_PARTICIPANT_ALREADY_CANCELLED",
        "Peserta sudah dibatalkan.",
      );
    }

    assertParticipantTransition(participant.status, input.status);

    const now = new Date();
    let reason: string | null = null;

    if (input.status === "CANCELLED") {
      reason = assertValidReason(
        input.reason,
        "Alasan pembatalan wajib diisi, 10–200 karakter.",
      );
      assertEventNotStarted(event);
    }

    if (input.status === "ATTENDED") {
      assertEventStartReached(event);

      if (participant.status === "NO_SHOW") {
        if (!actor.user.roles.includes("admin_gereja")) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "Koreksi peserta tidak hadir hanya dapat dilakukan admin gereja.",
          );
        }

        reason = assertValidReason(
          input.reason,
          "Alasan koreksi wajib diisi, 10–200 karakter.",
        );
      }
    }

    if (input.status === "NO_SHOW") {
      assertEventStartReached(event);
    }

    const updated = await tx.eventParticipant.update({
      where: { id: participantId },
      data: {
        status: input.status,
        ...(input.status === "CONFIRMED"
          ? { confirmedAt: participant.confirmedAt ?? now }
          : {}),
        ...(input.status === "CANCELLED"
          ? {
              cancelledAt: now,
              cancelReason: reason,
            }
          : {}),
        updatedAt: now,
      },
      include: participantInclude,
    });

    await tx.event.update({
      where: { id: eventId },
      data: { updatedAt: now },
    });

    return {
      updated,
      fromStatus: participant.status,
      reason,
      eventTitle: event.title,
      eventSlug: event.slug,
      eventStatus: event.status,
    };
  });

  await recordAuditBestEffort({
    requestId,
    actor: actorContext(actor),
    action:
      input.status === "CANCELLED"
        ? "EVENT_PARTICIPANT_CANCELLED"
        : "EVENT_PARTICIPANT_STATUS_CHANGED",
    module: "events",
    entityType: "event_participant",
    entityId: participantId,
    description:
      input.status === "CANCELLED"
        ? "Membatalkan peserta event"
        : "Mengubah status peserta event",
    metadata: {
      eventId,
      participantId,
      statusFrom: result.fromStatus,
      statusTo: input.status,
      ...(result.reason ? { reason: result.reason } : {}),
    },
  });

  if (result.eventStatus === "PUBLISHED" && input.status === "CONFIRMED") {
    await notifyEventParticipants({
      event: {
        id: eventId,
        title: result.eventTitle,
        slug: result.eventSlug,
      },
      eventType: "EVENT_PARTICIPANT_CONFIRMED",
      action: "Status peserta dikonfirmasi.",
      dedupeKeyPrefix: "event_participant_confirmed",
      participantIds: [participantId],
    });
  }

  invalidatePublicCache();

  return toEventParticipant(result.updated, {
    includeConfidential: true,
  });
}

async function loadPublicEventList(input: {
  category: string | undefined;
  today: string;
  monthFrom: string | null;
  monthTo: string | null;
  page: number;
  limit: number;
}) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const where: Prisma.EventWhereInput = {
    status: "PUBLISHED",
    isPublic: true,
    lastScheduleDate: { gte: dateOnlyToUtc(input.today) },
    ...(input.category ? { category: input.category as never } : {}),
    ...(input.monthFrom && input.monthTo
      ? {
          firstScheduleDate: { lte: dateOnlyToUtc(input.monthTo) },
          lastScheduleDate: { gte: dateOnlyToUtc(input.monthFrom) },
        }
      : {}),
  };
  const pagination = getPagination(input);

  const [rows, total] = await Promise.all([
    prisma.event.findMany({
      where,
      include: eventListInclude,
      orderBy: [{ firstScheduleDate: "asc" }, { createdAt: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.event.count({ where }),
  ]);

  return { rows, total };
}

export async function readPublicEvents(query: EventPublicListQuery) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const today = todayWibDate();
  const range = query.month ? monthRange(query.month) : null;
  const result = await loadPublicEventList({
    category: query.category,
    today,
    monthFrom: range?.from ?? null,
    monthTo: range?.to ?? null,
    page: query.page,
    limit: query.limit,
  });

  return {
    data: result.rows.map((event) => {
      const active = activeCountFromStatuses(event.participants);

      return toPublicEventList(event, {
        activeParticipantCount: active,
        effectiveStatus: effectiveRegistrationStatus(event.registration, active),
      });
    }),
    meta: paginationMeta(query.page, query.limit, result.total),
  };
}

export async function getPublicEvents(
  query: EventPublicListQuery,
  ip: string | null,
) {
  await enforcePublicReadRateLimit(ip);
  return readPublicEvents(query);
}

async function loadPublicEventDetail(slug: string, today: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  return prisma.event.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
      isPublic: true,
      lastScheduleDate: { gte: dateOnlyToUtc(today) },
    },
    include: {
      ...eventDetailInclude,
      participants: { select: { status: true } },
    },
  });
}

export async function readPublicEvent(slug: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3_600 });
  cacheTag(PUBLIC_CACHE_TAG);

  const event = await loadPublicEventDetail(slug, todayWibDate());

  if (!event) {
    return null;
  }

  const active = activeCountFromStatuses(event.participants);

  return toPublicEventDetail(event, {
    activeParticipantCount: active,
    effectiveStatus: effectiveRegistrationStatus(event.registration, active),
    contact: PUBLIC_CONTACT,
  });
}

export async function getPublicEvent(slug: string, ip: string | null) {
  await enforcePublicReadRateLimit(ip);

  const event = await readPublicEvent(slug);

  if (!event) {
    throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
  }

  return event;
}

export async function registerPublicEventParticipant(
  slug: string,
  input: EventPublicRegistrationInput,
  ip: string | null,
  requestId: string,
) {
  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      schedules: { orderBy: scheduleOrderBy },
      registration: true,
      participants: { select: { status: true } },
    },
  });

  if (!event || event.status !== "PUBLISHED" || !event.isPublic) {
    throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
  }

  await enforcePublicRegistrationRateLimit(ip, event.id);

  const currentActive = activeCountFromStatuses(event.participants);
  const currentStatus = effectiveRegistrationStatus(
    event.registration,
    currentActive,
  );

  if (currentStatus === "FULL") {
    throw new ApiError(409, "EVT_QUOTA_FULL", "Kuota pendaftaran sudah penuh.");
  }

  if (currentStatus !== "OPEN") {
    throw new ApiError(
      422,
      "EVT_REGISTRATION_NOT_OPEN",
      "Pendaftaran belum atau tidak dibuka.",
    );
  }

  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);

  assertEmail(email);
  assertPhone(phone);

  if (!email && !phone) {
    throw new ApiError(
      422,
      "EVT_CONTACT_REQUIRED",
      "Email atau nomor telepon wajib diisi.",
    );
  }

  let member: {
    id: string;
    fullName: string;
    status: string;
  } | null = null;

  if (input.memberNumber) {
    member = await prisma.member.findUnique({
      where: { memberNumber: input.memberNumber },
      select: { id: true, fullName: true, status: true },
    });

    if (!member) {
      throw new ApiError(422, "MEMBER_NOT_FOUND", "Anggota tidak ditemukan.");
    }

    if (member.status !== "ACTIVE") {
      throw new ApiError(422, "EVT_MEMBER_NOT_ACTIVE", "Anggota tidak aktif.");
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, event.id);
    await lockRegistration(tx, event.id);
    const fresh = await findEventDetailOrThrow(event.id, tx);

    if (fresh.status !== "PUBLISHED" || !fresh.isPublic) {
      throw new ApiError(404, "EVT_EVENT_NOT_FOUND", "Event tidak ditemukan.");
    }

    const summary = await participantSummary(event.id, tx);
    const status = effectiveRegistrationStatus(fresh.registration, summary.active);

    if (status === "FULL") {
      throw new ApiError(
        409,
        "EVT_QUOTA_FULL",
        "Kuota pendaftaran sudah penuh.",
      );
    }

    if (status !== "OPEN") {
      throw new ApiError(
        422,
        "EVT_REGISTRATION_NOT_OPEN",
        "Pendaftaran belum atau tidak dibuka.",
      );
    }

    if (member) {
      const duplicate = await tx.eventParticipant.findFirst({
        where: {
          eventId: event.id,
          memberId: member.id,
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ApiError(
          409,
          "EVT_PARTICIPANT_DUPLICATE",
          "Peserta sudah terdaftar pada event ini.",
        );
      }
    }

    const participant = await tx.eventParticipant.create({
      data: {
        eventId: event.id,
        memberId: member?.id ?? null,
        displayName: member?.fullName ?? input.fullName,
        externalEmail: email,
        externalPhone: phone,
        externalOrigin: input.origin?.trim() || null,
        status: "REGISTERED",
        notes: input.notes ?? null,
        createdBy: null,
      },
      select: { id: true, status: true },
    });

    await tx.event.update({
      where: { id: event.id },
      data: { updatedAt: new Date() },
    });

    return participant;
  });

  await recordAuditBestEffort({
    requestId,
    actor: { label: "Pendaftaran publik", role: "publik" },
    action: "EVENT_PARTICIPANT_REGISTERED",
    module: "events",
    entityType: "event_participant",
    entityId: created.id,
    description: "Peserta mendaftar melalui website",
    ip,
    metadata: {
      eventId: event.id,
      participantId: created.id,
      participantStatus: created.status,
    },
  });

  await notifyEventParticipants({
    event: {
      id: event.id,
      title: event.title,
      slug: event.slug,
    },
    eventType: "EVENT_REGISTRATION_CONFIRMED",
    action: "Pendaftaran Anda telah diterima.",
    dedupeKeyPrefix: "event_registration_confirmed",
    participantIds: [created.id],
  });

  invalidatePublicCache();

  return {
    participantId: created.id,
    status: created.status,
    message: "Pendaftaran berhasil. Silakan cek email konfirmasi.",
  };
}

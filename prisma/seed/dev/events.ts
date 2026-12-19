import type { DevSeedContext } from "./common";
import { dateOffset, devId, timeOnlyUtc, timestampOffset } from "./common";

type EventFixture = {
  key: string;
  slug: string;
  title: string;
  category: "IBADAH" | "PELAYANAN" | "PENDIDIKAN" | "SOSIAL" | "LAINNYA";
  description: string;
  publishedDaysAgo: number;
  schedules: Array<{
    title: string;
    dateOffsetDays: number;
    startTime: string;
    endTime: string;
    location: string;
    notes: string;
  }>;
  registration?: {
    opensDaysAgo: number;
    closesDaysFromNow: number;
    quota: number;
    participants: Array<{
      key: string;
      memberNumber?: string;
      displayName: string;
      status: "REGISTERED" | "CONFIRMED";
      externalEmail?: string;
      externalPhone?: string;
      externalOrigin?: string;
    }>;
  };
};

const EVENT_FIXTURES: EventFixture[] = [
  {
    key: "ibadah-natal",
    slug: "ibadah-natal-jemaat-2026",
    title: "Ibadah Natal Jemaat 2026",
    category: "IBADAH",
    description:
      "Ibadah Natal bersama seluruh jemaat GKJW Jemaat Mulyorejo. Mari bersekutu merayakan kelahiran Kristus dengan pujian dan firman Tuhan.",
    publishedDaysAgo: 3,
    schedules: [
      {
        title: "Ibadah Natal I",
        dateOffsetDays: 10,
        startTime: "18:00",
        endTime: "20:00",
        location: "Gedung Gereja GKJW Mulyorejo",
        notes: "Ibadah Natal malam.",
      },
      {
        title: "Ibadah Natal II",
        dateOffsetDays: 11,
        startTime: "07:00",
        endTime: "09:00",
        location: "Gedung Gereja GKJW Mulyorejo",
        notes: "Ibadah Natal pagi.",
      },
    ],
    registration: {
      opensDaysAgo: 2,
      closesDaysFromNow: 8,
      quota: 120,
      participants: [
        {
          key: "budi",
          memberNumber: "MBR-000001",
          displayName: "Budi Santoso",
          status: "CONFIRMED",
        },
        {
          key: "siti",
          memberNumber: "MBR-000002",
          displayName: "Siti Rahayu",
          status: "REGISTERED",
        },
        {
          key: "tamu",
          displayName: "Tamu Undangan",
          status: "REGISTERED",
          externalEmail: "tamu.undangan@example.org",
          externalPhone: "+6281200000001",
          externalOrigin: "Mulyorejo",
        },
      ],
    },
  },
  {
    key: "bakti-sosial",
    slug: "bakti-sosial-advent-2026",
    title: "Bakti Sosial Advent 2026",
    category: "SOSIAL",
    description:
      "Kegiatan bakti sosial jemaat bersama komisi diakonia untuk berbagi paket kebutuhan kepada warga di sekitar lingkungan gereja.",
    publishedDaysAgo: 1,
    schedules: [
      {
        title: "Pengumpulan dan Penyaluran Bantuan",
        dateOffsetDays: 12,
        startTime: "08:00",
        endTime: "12:00",
        location: "Halaman Gereja GKJW Mulyorejo",
        notes: "Relawan dimohon hadir pukul 07.30 WIB.",
      },
    ],
  },
];

export async function seedEventFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  const participantMemberNumbers = EVENT_FIXTURES.flatMap((fixture) =>
    (fixture.registration?.participants ?? []).flatMap((participant) =>
      participant.memberNumber ? [participant.memberNumber] : [],
    ),
  );
  const members = await ctx.tx.member.findMany({
    where: { memberNumber: { in: [...new Set(participantMemberNumbers)] } },
    select: { id: true, memberNumber: true },
  });
  const memberByNumber = new Map(
    members.map((item) => [item.memberNumber, item.id]),
  );
  let created = 0;

  for (const fixture of EVENT_FIXTURES) {
    const eventId = devId(`event:${fixture.key}`);
    const existing = await ctx.tx.event.findFirst({
      where: { OR: [{ id: eventId }, { slug: fixture.slug }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const publishedAt = timestampOffset(ctx, -fixture.publishedDaysAgo);

    await ctx.tx.event.create({
      data: {
        id: eventId,
        title: fixture.title,
        slug: fixture.slug,
        category: fixture.category,
        description: fixture.description,
        isPublic: true,
        status: "DRAFT",
        createdBy: ctx.actorId,
      },
    });

    for (const [index, schedule] of fixture.schedules.entries()) {
      await ctx.tx.eventSchedule.create({
        data: {
          id: devId(`event-schedule:${fixture.key}:${index}`),
          eventId,
          title: schedule.title,
          scheduleDate: dateOffset(ctx, schedule.dateOffsetDays),
          startTime: timeOnlyUtc(schedule.startTime),
          endTime: timeOnlyUtc(schedule.endTime),
          location: schedule.location,
          notes: schedule.notes,
          sortOrder: (index + 1) * 10,
        },
      });
    }

    if (fixture.registration) {
      const registeredBase = timestampOffset(
        ctx,
        -Math.max(fixture.registration.opensDaysAgo, 1),
      );
      await ctx.tx.eventRegistration.create({
        data: {
          id: devId(`event-registration:${fixture.key}`),
          eventId,
          opensAt: timestampOffset(ctx, -fixture.registration.opensDaysAgo),
          closesAt: timestampOffset(ctx, fixture.registration.closesDaysFromNow),
          quota: fixture.registration.quota,
          isOpen: true,
          openedAt: timestampOffset(ctx, -fixture.registration.opensDaysAgo),
          updatedBy: ctx.actorId,
        },
      });

      for (const participant of fixture.registration.participants) {
        const memberId = participant.memberNumber
          ? memberByNumber.get(participant.memberNumber)
          : null;

        if (participant.memberNumber && !memberId) {
          throw new Error(
            `Fixture event dilewati: anggota ${participant.memberNumber} belum tersedia.`,
          );
        }

        await ctx.tx.eventParticipant.create({
          data: {
            id: devId(`event-participant:${fixture.key}:${participant.key}`),
            eventId,
            memberId,
            displayName: participant.displayName,
            externalEmail: participant.externalEmail ?? null,
            externalPhone: participant.externalPhone ?? null,
            externalOrigin: participant.externalOrigin ?? null,
            status: participant.status,
            registeredAt: registeredBase,
            confirmedAt:
              participant.status === "CONFIRMED"
                ? timestampOffset(ctx, -1)
                : null,
            createdBy: ctx.actorId,
          },
        });
      }
    }

    await ctx.tx.event.update({
      where: { id: eventId },
      data: {
        status: "PUBLISHED",
        publishedAt,
        updatedBy: ctx.actorId,
      },
    });
    created += 1;
  }

  return created;
}

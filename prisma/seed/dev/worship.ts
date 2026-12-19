import type { DevSeedContext } from "./common";
import { dateOffset, devId, timeOnlyUtc, timestampOffset } from "./common";

type OfficerFixture =
  | { role: "PENGKHOTBAH" | "LITURGI" | "DOA" | "PUJIAN"; memberNumber: string }
  | {
      role: "PENGKHOTBAH" | "LITURGI" | "DOA" | "PUJIAN";
      externalName: string;
      externalOrigin: string;
    };

type ScheduleFixture = {
  key: string;
  categoryCode: string;
  dateOffsetDays: number;
  startTime: string;
  endTime: string;
  location: string;
  theme: string;
  notes: string;
  status: "PUBLISHED" | "COMPLETED";
  publishedDaysAgo: number;
  completedDaysAgo?: number;
  officers: OfficerFixture[];
  attendance?: { memberCount: number; guestCount: number; notes: string };
};

const SCHEDULE_FIXTURES: ScheduleFixture[] = [
  {
    key: "minggu-lalu",
    categoryCode: "IBADAH_MINGGU",
    dateOffsetDays: -7,
    startTime: "07:00",
    endTime: "09:00",
    location: "Gedung Gereja GKJW Mulyorejo",
    theme: "Hidup dalam Pengharapan",
    notes: "Ibadah minggu pagi bersama seluruh jemaat.",
    status: "COMPLETED",
    publishedDaysAgo: 10,
    completedDaysAgo: 7,
    officers: [
      {
        role: "PENGKHOTBAH",
        externalName: "Pdt. Stefanus Kristianto, S.Th.",
        externalOrigin: "GKJW Jemaat Mulyorejo",
      },
      { role: "LITURGI", memberNumber: "MBR-000009" },
      { role: "PUJIAN", memberNumber: "MBR-000006" },
    ],
    attendance: {
      memberCount: 58,
      guestCount: 7,
      notes: "Data kehadiran contoh pengembangan.",
    },
  },
  {
    key: "minggu-depan",
    categoryCode: "IBADAH_MINGGU",
    dateOffsetDays: 7,
    startTime: "07:00",
    endTime: "09:00",
    location: "Gedung Gereja GKJW Mulyorejo",
    theme: "Damai Sejahtera Kristus",
    notes: "Jemaat dimohon hadir lebih awal.",
    status: "PUBLISHED",
    publishedDaysAgo: 2,
    officers: [
      {
        role: "PENGKHOTBAH",
        externalName: "Pdt. Stefanus Kristianto, S.Th.",
        externalOrigin: "GKJW Jemaat Mulyorejo",
      },
      { role: "LITURGI", memberNumber: "MBR-000007" },
    ],
  },
  {
    key: "pemuda-depan",
    categoryCode: "IBADAH_PEMUDA",
    dateOffsetDays: 3,
    startTime: "17:00",
    endTime: "19:00",
    location: "Aula Samping Gereja",
    theme: "Bertumbuh dalam Persekutuan",
    notes: "Ibadah pemuda dan remaja.",
    status: "PUBLISHED",
    publishedDaysAgo: 1,
    officers: [
      {
        role: "PENGKHOTBAH",
        externalName: "Pdt. Stefanus Kristianto, S.Th.",
        externalOrigin: "GKJW Jemaat Mulyorejo",
      },
      { role: "LITURGI", memberNumber: "MBR-000003" },
    ],
  },
  {
    key: "anak-lalu",
    categoryCode: "IBADAH_ANAK",
    dateOffsetDays: -7,
    startTime: "09:00",
    endTime: "10:30",
    location: "Ruang Sekolah Minggu",
    theme: "Anak-Anak Terang Dunia",
    notes: "Ibadah anak dan sekolah minggu.",
    status: "COMPLETED",
    publishedDaysAgo: 10,
    completedDaysAgo: 7,
    officers: [
      {
        role: "PENGKHOTBAH",
        externalName: "Ibu Yuliana",
        externalOrigin: "Guru Sekolah Minggu",
      },
    ],
    attendance: {
      memberCount: 32,
      guestCount: 4,
      notes: "Data kehadiran contoh pengembangan.",
    },
  },
  {
    key: "keluarga-depan",
    categoryCode: "IBADAH_KELUARGA",
    dateOffsetDays: 2,
    startTime: "18:00",
    endTime: "19:30",
    location: "Rumah Keluarga Budi Santoso, Jl. Mulyorejo Barat No. 12",
    theme: "Keluarga yang Saling Mengasihi",
    notes: "Ibadah keluarga di lingkungan Mulyorejo.",
    status: "PUBLISHED",
    publishedDaysAgo: 1,
    officers: [
      {
        role: "PENGKHOTBAH",
        externalName: "Pdt. Stefanus Kristianto, S.Th.",
        externalOrigin: "GKJW Jemaat Mulyorejo",
      },
      { role: "LITURGI", memberNumber: "MBR-000001" },
    ],
  },
];

export async function seedWorshipFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  const categories = await ctx.tx.worshipCategory.findMany({
    where: {
      code: { in: [...new Set(SCHEDULE_FIXTURES.map((item) => item.categoryCode))] },
    },
    select: { id: true, code: true },
  });
  const categoryByCode = new Map(
    categories.map((item) => [item.code, item.id]),
  );
  const officerMemberNumbers = SCHEDULE_FIXTURES.flatMap((schedule) =>
    schedule.officers.flatMap((officer) =>
      "memberNumber" in officer ? [officer.memberNumber] : [],
    ),
  );
  const members = await ctx.tx.member.findMany({
    where: { memberNumber: { in: [...new Set(officerMemberNumbers)] } },
    select: { id: true, memberNumber: true },
  });
  const memberByNumber = new Map(
    members.map((item) => [item.memberNumber, item.id]),
  );
  let created = 0;

  for (const fixture of SCHEDULE_FIXTURES) {
    const scheduleId = devId(`worship-schedule:${fixture.key}`);
    const existing = await ctx.tx.worshipSchedule.findUnique({
      where: { id: scheduleId },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const categoryId = categoryByCode.get(fixture.categoryCode);

    if (!categoryId) {
      throw new Error(
        `Fixture ibadah dilewati: kategori ${fixture.categoryCode} belum tersedia.`,
      );
    }

    const serviceDate = dateOffset(ctx, fixture.dateOffsetDays);
    const publishedAt = timestampOffset(ctx, -fixture.publishedDaysAgo);

    await ctx.tx.worshipSchedule.create({
      data: {
        id: scheduleId,
        categoryId,
        serviceDate,
        startTime: timeOnlyUtc(fixture.startTime),
        endTime: timeOnlyUtc(fixture.endTime),
        location: fixture.location,
        theme: fixture.theme,
        notes: fixture.notes,
        status: fixture.status,
        publishedAt,
        completedAt:
          fixture.status === "COMPLETED" && fixture.completedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.completedDaysAgo, 2)
            : null,
        createdBy: ctx.actorId,
      },
    });

    for (const [index, officer] of fixture.officers.entries()) {
      const memberId =
        "memberNumber" in officer
          ? memberByNumber.get(officer.memberNumber)
          : null;

      if ("memberNumber" in officer && !memberId) {
        throw new Error(
          `Fixture ibadah dilewati: anggota petugas ${officer.memberNumber} belum tersedia.`,
        );
      }

      await ctx.tx.worshipOfficer.create({
        data: {
          id: devId(`worship-officer:${fixture.key}:${index}`),
          scheduleId,
          role: officer.role,
          memberId,
          externalName:
            "externalName" in officer ? officer.externalName : null,
          externalOrigin:
            "externalOrigin" in officer ? officer.externalOrigin : null,
          sortOrder: (index + 1) * 10,
          createdBy: ctx.actorId,
        },
      });
    }

    if (fixture.attendance) {
      await ctx.tx.worshipAttendanceSummary.create({
        data: {
          id: devId(`worship-attendance:${fixture.key}`),
          scheduleId,
          memberCount: fixture.attendance.memberCount,
          guestCount: fixture.attendance.guestCount,
          notes: fixture.attendance.notes,
          recordedBy: ctx.actorId,
          recordedAt:
            fixture.completedDaysAgo !== undefined
              ? timestampOffset(ctx, -fixture.completedDaysAgo, 3)
              : ctx.now,
        },
      });
    }

    created += 1;
  }

  return created;
}

import type { DevSeedContext } from "./common";
import { dateUtc, devId, timestampOffset } from "./common";

const PERIOD_NAME = "Periode Pelayanan 2025-2030";

const ASSIGNMENTS: Array<{
  key: string;
  positionCode: string;
  memberNumber: string;
  startDate: string;
  decreeNumber: string;
}> = [
  {
    key: "ketua-majelis",
    positionCode: "KETUA_MAJELIS",
    memberNumber: "MBR-000005",
    startDate: "2025-01-01",
    decreeNumber: "001/SK/MJ/I/2025",
  },
  {
    key: "sekretaris",
    positionCode: "SEKRETARIS",
    memberNumber: "MBR-000009",
    startDate: "2025-01-01",
    decreeNumber: "002/SK/MJ/I/2025",
  },
  {
    key: "bendahara",
    positionCode: "BENDAHARA",
    memberNumber: "MBR-000010",
    startDate: "2025-01-01",
    decreeNumber: "003/SK/MJ/I/2025",
  },
  {
    key: "anggota-majelis",
    positionCode: "ANGGOTA_MAJELIS",
    memberNumber: "MBR-000006",
    startDate: "2025-01-01",
    decreeNumber: "004/SK/MJ/I/2025",
  },
];

export async function seedOrganizationFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  let created = 0;

  let period = await ctx.tx.organizationPeriod.findFirst({
    where: { OR: [{ id: devId("org-period:2025-2030") }, { name: PERIOD_NAME }] },
    select: { id: true },
  });

  if (!period) {
    period = await ctx.tx.organizationPeriod.create({
      data: {
        id: devId("org-period:2025-2030"),
        name: PERIOD_NAME,
        startDate: dateUtc("2025-01-01"),
        endDate: dateUtc("2030-12-31"),
        isActive: true,
        isPublished: true,
        publishedAt: timestampOffset(ctx, -30),
        createdBy: ctx.actorId,
      },
      select: { id: true },
    });
    created += 1;
  }

  const positions = await ctx.tx.organizationPosition.findMany({
    where: { code: { in: ASSIGNMENTS.map((item) => item.positionCode) } },
    select: { id: true, code: true },
  });
  const positionByCode = new Map(
    positions.map((item) => [item.code, item.id]),
  );
  const members = await ctx.tx.member.findMany({
    where: { memberNumber: { in: ASSIGNMENTS.map((item) => item.memberNumber) } },
    select: { id: true, memberNumber: true },
  });
  const memberByNumber = new Map(
    members.map((item) => [item.memberNumber, item.id]),
  );

  for (const fixture of ASSIGNMENTS) {
    const id = devId(`org-assignment:${fixture.key}`);
    const existing = await ctx.tx.organizationAssignment.findUnique({
      where: { id },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const positionId = positionByCode.get(fixture.positionCode);
    const memberId = memberByNumber.get(fixture.memberNumber);

    if (!positionId || !memberId) {
      throw new Error(
        `Fixture organisasi dilewati: posisi ${fixture.positionCode} atau anggota ${fixture.memberNumber} belum tersedia.`,
      );
    }

    await ctx.tx.organizationAssignment.create({
      data: {
        id,
        periodId: period.id,
        positionId,
        memberId,
        startDate: dateUtc(fixture.startDate),
        isActive: true,
        decreeNumber: fixture.decreeNumber,
        createdBy: ctx.actorId,
      },
    });
    created += 1;
  }

  const pastorId = devId("pastor-assignment:jemaat");
  const pastorExisting = await ctx.tx.pastorAssignment.findUnique({
    where: { id: pastorId },
    select: { id: true },
  });

  if (!pastorExisting) {
    await ctx.tx.pastorAssignment.create({
      data: {
        id: pastorId,
        pastorName: "Pdt. Stefanus Kristianto, S.Th.",
        type: "PENDETA_JEMAAT",
        startDate: dateUtc("2025-01-01"),
        isActive: true,
        decreeNumber: "005/SK/MJ/I/2025",
        notes: "Data contoh pengembangan.",
        createdBy: ctx.actorId,
      },
    });
    created += 1;
  }

  return created;
}

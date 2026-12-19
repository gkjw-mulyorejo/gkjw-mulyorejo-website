import type { DevSeedContext } from "./common";
import { dateUtc, devId } from "./common";

type MinistryFixture = {
  key: string;
  code: string;
  name: string;
  categoryCode: string;
  description: string;
  establishedDate: string;
  sortOrder: number;
  positions: Array<{
    code: string;
    name: string;
    maxHolders: number;
    sortOrder: number;
  }>;
  memberships: Array<{
    key: string;
    memberNumber: string;
    positionCode: string;
  }>;
};

const MINISTRY_FIXTURES: MinistryFixture[] = [
  {
    key: "musik",
    code: "KOMISI_MUSIK",
    name: "Komisi Musik",
    categoryCode: "MUSIK",
    description: "Komisi yang melayani musik, pujian, dan paduan suara jemaat.",
    establishedDate: "2015-02-01",
    sortOrder: 10,
    positions: [
      { code: "KETUA", name: "Ketua Komisi", maxHolders: 1, sortOrder: 10 },
      { code: "SEKRETARIS", name: "Sekretaris Komisi", maxHolders: 1, sortOrder: 20 },
    ],
    memberships: [
      { key: "andreas", memberNumber: "MBR-000007", positionCode: "KETUA" },
      { key: "debora", memberNumber: "MBR-000006", positionCode: "SEKRETARIS" },
    ],
  },
  {
    key: "pemuda",
    code: "KOMISI_PEMUDA",
    name: "Komisi Pemuda",
    categoryCode: "PEMUDA",
    description: "Komisi pelayanan pemuda dan remaja jemaat.",
    establishedDate: "2016-05-01",
    sortOrder: 20,
    positions: [
      { code: "KETUA", name: "Ketua Komisi", maxHolders: 1, sortOrder: 10 },
      { code: "SEKRETARIS", name: "Sekretaris Komisi", maxHolders: 1, sortOrder: 20 },
    ],
    memberships: [
      { key: "daniel", memberNumber: "MBR-000003", positionCode: "KETUA" },
      { key: "rut", memberNumber: "MBR-000008", positionCode: "SEKRETARIS" },
    ],
  },
  {
    key: "diakonia",
    code: "KOMISI_DIAKONIA",
    name: "Komisi Diakonia",
    categoryCode: "DIAKONIA",
    description: "Komisi pelayanan kasih dan pendampingan kepada sesama.",
    establishedDate: "2014-08-01",
    sortOrder: 30,
    positions: [
      { code: "KETUA", name: "Ketua Komisi", maxHolders: 1, sortOrder: 10 },
      { code: "ANGGOTA", name: "Anggota Komisi", maxHolders: 10, sortOrder: 20 },
    ],
    memberships: [
      { key: "ester", memberNumber: "MBR-000010", positionCode: "KETUA" },
      { key: "siti", memberNumber: "MBR-000002", positionCode: "ANGGOTA" },
    ],
  },
];

const PERIOD_START = "2025-01-01";
const PERIOD_END = "2027-12-31";
const PERIOD_NAME = "Periode 2025-2027";

export async function seedMinistryFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  const categories = await ctx.tx.ministryCategory.findMany({
    where: {
      code: { in: [...new Set(MINISTRY_FIXTURES.map((item) => item.categoryCode))] },
    },
    select: { id: true, code: true },
  });
  const categoryByCode = new Map(
    categories.map((item) => [item.code, item.id]),
  );
  const memberNumbers = [
    ...new Set(
      MINISTRY_FIXTURES.flatMap((ministry) =>
        ministry.memberships.map((membership) => membership.memberNumber),
      ),
    ),
  ];
  const members = await ctx.tx.member.findMany({
    where: { memberNumber: { in: memberNumbers } },
    select: { id: true, memberNumber: true },
  });
  const memberByNumber = new Map(
    members.map((item) => [item.memberNumber, item.id]),
  );
  let created = 0;

  for (const fixture of MINISTRY_FIXTURES) {
    const ministryId = devId(`ministry:${fixture.key}`);
    const existing = await ctx.tx.ministry.findFirst({
      where: { OR: [{ id: ministryId }, { code: fixture.code }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const categoryId = categoryByCode.get(fixture.categoryCode);

    if (!categoryId) {
      throw new Error(
        `Fixture komisi dilewati: kategori ${fixture.categoryCode} belum tersedia.`,
      );
    }

    const periodId = devId(`ministry-period:${fixture.key}:2025-2027`);

    await ctx.tx.ministry.create({
      data: {
        id: ministryId,
        code: fixture.code,
        name: fixture.name,
        categoryId,
        description: fixture.description,
        establishedDate: dateUtc(fixture.establishedDate),
        status: "ACTIVE",
        isPublic: true,
        sortOrder: fixture.sortOrder,
        createdBy: ctx.actorId,
      },
    });

    await ctx.tx.ministryPeriod.create({
      data: {
        id: periodId,
        ministryId,
        name: PERIOD_NAME,
        startDate: dateUtc(PERIOD_START),
        endDate: dateUtc(PERIOD_END),
        isActive: true,
      },
    });

    const positionIdByCode = new Map<string, string>();

    for (const position of fixture.positions) {
      const positionId = devId(
        `ministry-position:${fixture.key}:${position.code}`,
      );
      await ctx.tx.ministryPosition.create({
        data: {
          id: positionId,
          ministryId,
          code: position.code,
          name: position.name,
          maxHolders: position.maxHolders,
          sortOrder: position.sortOrder,
          isActive: true,
        },
      });
      positionIdByCode.set(position.code, positionId);
    }

    for (const membership of fixture.memberships) {
      const memberId = memberByNumber.get(membership.memberNumber);
      const positionId = positionIdByCode.get(membership.positionCode);

      if (!memberId || !positionId) {
        throw new Error(
          `Fixture komisi dilewati: anggota ${membership.memberNumber} atau jabatan ${membership.positionCode} belum tersedia.`,
        );
      }

      const membershipId = devId(
        `ministry-membership:${fixture.key}:${membership.key}`,
      );
      await ctx.tx.ministryMembership.create({
        data: {
          id: membershipId,
          ministryId,
          memberId,
          periodId,
          joinedAt: dateUtc(PERIOD_START),
          createdBy: ctx.actorId,
        },
      });
      await ctx.tx.ministryAssignment.create({
        data: {
          id: devId(`ministry-assignment:${fixture.key}:${membership.key}`),
          ministryId,
          membershipId,
          positionId,
          startDate: dateUtc(PERIOD_START),
          isActive: true,
          createdBy: ctx.actorId,
        },
      });
    }

    created += 1;
  }

  return created;
}

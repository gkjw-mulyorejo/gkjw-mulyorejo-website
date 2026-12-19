import type { Gender } from "../../../src/generated/prisma/client";
import { normalizePersonName } from "../../../src/modules/members/normalize";
import type { DevSeedContext } from "./common";
import { dateUtc, devId } from "./common";

type MemberFixture = {
  key: string;
  memberNumber: string;
  fullName: string;
  gender: Gender;
  categoryCode: "BAPTIS" | "SIDI" | "BELUM_SIDI";
  birthPlace: string;
  birthDate: string;
  addressStreet: string;
  phone: string;
  email: string;
  joinedAt: string;
};

type FamilyFixture = {
  key: string;
  familyNumber: string;
  name: string;
  headKey: string;
  members: Array<{ memberKey: string; role: "HEAD" | "SPOUSE" | "CHILD" }>;
  joinedAt: string;
  addressStreet: string;
  phone: string;
};

const MEMBER_FIXTURES: MemberFixture[] = [
  {
    key: "budi",
    memberNumber: "MBR-000001",
    fullName: "Budi Santoso",
    gender: "MALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "1978-03-14",
    addressStreet: "Jl. Mulyorejo Barat No. 12",
    phone: "+6281234567801",
    email: "budi.santoso@example.org",
    joinedAt: "2010-06-01",
  },
  {
    key: "siti",
    memberNumber: "MBR-000002",
    fullName: "Siti Rahayu",
    gender: "FEMALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "1980-07-22",
    addressStreet: "Jl. Mulyorejo Barat No. 12",
    phone: "+6281234567802",
    email: "siti.rahayu@example.org",
    joinedAt: "2010-06-01",
  },
  {
    key: "daniel",
    memberNumber: "MBR-000003",
    fullName: "Daniel Pratama",
    gender: "MALE",
    categoryCode: "BELUM_SIDI",
    birthPlace: "Surabaya",
    birthDate: "2005-09-01",
    addressStreet: "Jl. Mulyorejo Barat No. 12",
    phone: "+6281234567803",
    email: "daniel.pratama@example.org",
    joinedAt: "2010-06-01",
  },
  {
    key: "maria",
    memberNumber: "MBR-000004",
    fullName: "Maria Putri",
    gender: "FEMALE",
    categoryCode: "BAPTIS",
    birthPlace: "Surabaya",
    birthDate: "2010-02-11",
    addressStreet: "Jl. Mulyorejo Barat No. 12",
    phone: "+6281234567804",
    email: "maria.putri@example.org",
    joinedAt: "2010-06-01",
  },
  {
    key: "yohanes",
    memberNumber: "MBR-000005",
    fullName: "Yohanes Wijaya",
    gender: "MALE",
    categoryCode: "SIDI",
    birthPlace: "Sidoarjo",
    birthDate: "1975-01-20",
    addressStreet: "Jl. Mulyorejo Selatan No. 7",
    phone: "+6281234567805",
    email: "yohanes.wijaya@example.org",
    joinedAt: "2011-03-01",
  },
  {
    key: "debora",
    memberNumber: "MBR-000006",
    fullName: "Debora Lestari",
    gender: "FEMALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "1977-11-02",
    addressStreet: "Jl. Mulyorejo Selatan No. 7",
    phone: "+6281234567806",
    email: "debora.lestari@example.org",
    joinedAt: "2011-03-01",
  },
  {
    key: "andreas",
    memberNumber: "MBR-000007",
    fullName: "Andreas Setiawan",
    gender: "MALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "2002-05-17",
    addressStreet: "Jl. Mulyorejo Selatan No. 7",
    phone: "+6281234567807",
    email: "andreas.setiawan@example.org",
    joinedAt: "2011-03-01",
  },
  {
    key: "rut",
    memberNumber: "MBR-000008",
    fullName: "Rut Amalia",
    gender: "FEMALE",
    categoryCode: "BAPTIS",
    birthPlace: "Surabaya",
    birthDate: "2012-08-25",
    addressStreet: "Jl. Mulyorejo Selatan No. 7",
    phone: "+6281234567808",
    email: "rut.amalia@example.org",
    joinedAt: "2012-09-01",
  },
  {
    key: "petrus",
    memberNumber: "MBR-000009",
    fullName: "Petrus Hartono",
    gender: "MALE",
    categoryCode: "SIDI",
    birthPlace: "Malang",
    birthDate: "1985-06-30",
    addressStreet: "Jl. Kalijudan Indah No. 3",
    phone: "+6281234567809",
    email: "petrus.hartono@example.org",
    joinedAt: "2015-07-01",
  },
  {
    key: "ester",
    memberNumber: "MBR-000010",
    fullName: "Ester Kurniawati",
    gender: "FEMALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "1987-12-09",
    addressStreet: "Jl. Kalijudan Indah No. 3",
    phone: "+6281234567810",
    email: "ester.kurniawati@example.org",
    joinedAt: "2015-07-01",
  },
  {
    key: "yosafat",
    memberNumber: "MBR-000011",
    fullName: "Yosafat Nugroho",
    gender: "MALE",
    categoryCode: "SIDI",
    birthPlace: "Surabaya",
    birthDate: "1982-04-05",
    addressStreet: "Jl. Mulyorejo Utara No. 18",
    phone: "+6281234567811",
    email: "yosafat.nugroho@example.org",
    joinedAt: "2013-09-01",
  },
  {
    key: "martha",
    memberNumber: "MBR-000012",
    fullName: "Martha Sari",
    gender: "FEMALE",
    categoryCode: "SIDI",
    birthPlace: "Gresik",
    birthDate: "1984-10-16",
    addressStreet: "Jl. Mulyorejo Utara No. 18",
    phone: "+6281234567812",
    email: "martha.sari@example.org",
    joinedAt: "2013-09-01",
  },
];

const FAMILY_FIXTURES: FamilyFixture[] = [
  {
    key: "budi",
    familyNumber: "FAM-000001",
    name: "Keluarga Budi Santoso",
    headKey: "budi",
    members: [
      { memberKey: "budi", role: "HEAD" },
      { memberKey: "siti", role: "SPOUSE" },
      { memberKey: "daniel", role: "CHILD" },
      { memberKey: "maria", role: "CHILD" },
    ],
    joinedAt: "2010-06-01",
    addressStreet: "Jl. Mulyorejo Barat No. 12",
    phone: "+6281234567801",
  },
  {
    key: "yohanes",
    familyNumber: "FAM-000002",
    name: "Keluarga Yohanes Wijaya",
    headKey: "yohanes",
    members: [
      { memberKey: "yohanes", role: "HEAD" },
      { memberKey: "debora", role: "SPOUSE" },
      { memberKey: "andreas", role: "CHILD" },
      { memberKey: "rut", role: "CHILD" },
    ],
    joinedAt: "2011-03-01",
    addressStreet: "Jl. Mulyorejo Selatan No. 7",
    phone: "+6281234567805",
  },
  {
    key: "petrus",
    familyNumber: "FAM-000003",
    name: "Keluarga Petrus Hartono",
    headKey: "petrus",
    members: [
      { memberKey: "petrus", role: "HEAD" },
      { memberKey: "ester", role: "SPOUSE" },
    ],
    joinedAt: "2015-07-01",
    addressStreet: "Jl. Kalijudan Indah No. 3",
    phone: "+6281234567809",
  },
  {
    key: "yosafat",
    familyNumber: "FAM-000004",
    name: "Keluarga Yosafat Nugroho",
    headKey: "yosafat",
    members: [
      { memberKey: "yosafat", role: "HEAD" },
      { memberKey: "martha", role: "SPOUSE" },
    ],
    joinedAt: "2013-09-01",
    addressStreet: "Jl. Mulyorejo Utara No. 18",
    phone: "+6281234567811",
  },
];

export async function seedMemberFixtures(ctx: DevSeedContext): Promise<number> {
  const categories = await ctx.tx.memberCategory.findMany({
    where: {
      code: { in: [...new Set(MEMBER_FIXTURES.map((item) => item.categoryCode))] },
    },
    select: { id: true, code: true },
  });
  const categoryByCode = new Map(
    categories.map((item) => [item.code, item.id]),
  );
  const memberIdByKey = new Map<string, string>();
  let created = 0;

  for (const fixture of MEMBER_FIXTURES) {
    const id = devId(`member:${fixture.key}`);
    const existing = await ctx.tx.member.findFirst({
      where: { OR: [{ id }, { memberNumber: fixture.memberNumber }] },
      select: { id: true },
    });

    if (existing) {
      memberIdByKey.set(fixture.key, existing.id);
      continue;
    }

    const categoryId = categoryByCode.get(fixture.categoryCode);

    if (!categoryId) {
      throw new Error(
        `Fixture anggota dilewati: kategori ${fixture.categoryCode} belum tersedia.`,
      );
    }

    const joinedAt = dateUtc(fixture.joinedAt);

    await ctx.tx.member.create({
      data: {
        id,
        memberNumber: fixture.memberNumber,
        fullName: fixture.fullName,
        normalizedName: normalizePersonName(fixture.fullName),
        gender: fixture.gender,
        birthPlace: fixture.birthPlace,
        birthDate: dateUtc(fixture.birthDate),
        categoryId,
        status: "ACTIVE",
        addressStreet: fixture.addressStreet,
        addressVillage: "Mulyorejo",
        addressDistrict: "Mulyorejo",
        addressCity: "Surabaya",
        addressProvince: "Jawa Timur",
        addressPostalCode: "60115",
        notes: "Data contoh pengembangan.",
        createdBy: ctx.actorId,
        contacts: {
          create: [
            {
              id: devId(`member-contact:${fixture.key}:phone`),
              type: "PHONE",
              value: fixture.phone,
              isPrimary: true,
            },
            {
              id: devId(`member-contact:${fixture.key}:email`),
              type: "EMAIL",
              value: fixture.email,
              isPrimary: false,
            },
          ],
        },
        statusHistories: {
          create: {
            id: devId(`member-status:${fixture.key}:initial`),
            fromStatus: null,
            toStatus: "ACTIVE",
            effectiveDate: joinedAt,
            reason: null,
            actorId: ctx.actorId,
          },
        },
      },
    });
    memberIdByKey.set(fixture.key, id);
    created += 1;
  }

  for (const fixture of FAMILY_FIXTURES) {
    const familyId = devId(`family:${fixture.key}`);
    const existing = await ctx.tx.family.findFirst({
      where: { OR: [{ id: familyId }, { familyNumber: fixture.familyNumber }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const headMemberId = memberIdByKey.get(fixture.headKey);

    if (!headMemberId) {
      throw new Error(
        `Fixture keluarga dilewati: kepala keluarga ${fixture.headKey} belum tersedia.`,
      );
    }

    await ctx.tx.family.create({
      data: {
        id: familyId,
        familyNumber: fixture.familyNumber,
        name: fixture.name,
        headMemberId,
        addressStreet: fixture.addressStreet,
        addressVillage: "Mulyorejo",
        addressDistrict: "Mulyorejo",
        addressCity: "Surabaya",
        addressProvince: "Jawa Timur",
        addressPostalCode: "60115",
        phone: fixture.phone,
        status: "ACTIVE",
        createdBy: ctx.actorId,
        members: {
          create: fixture.members.map((member) => {
            const memberId = memberIdByKey.get(member.memberKey);

            if (!memberId) {
              throw new Error(
                `Fixture keluarga dilewati: anggota ${member.memberKey} belum tersedia.`,
              );
            }

            return {
              id: devId(`family-member:${fixture.key}:${member.memberKey}`),
              memberId,
              role: member.role,
              joinedAt: dateUtc(fixture.joinedAt),
              createdAt: ctx.now,
              updatedAt: ctx.now,
              createdBy: ctx.actorId,
            };
          }),
        },
      },
    });
    created += 1;
  }

  await ctx.tx.$queryRaw`
    SELECT setval(
      'member_number_seq',
      GREATEST((SELECT last_value FROM member_number_seq), ${MEMBER_FIXTURES.length}),
      true
    )
  `;
  await ctx.tx.$queryRaw`
    SELECT setval(
      'family_number_seq',
      GREATEST((SELECT last_value FROM family_number_seq), ${FAMILY_FIXTURES.length}),
      true
    )
  `;

  return created;
}

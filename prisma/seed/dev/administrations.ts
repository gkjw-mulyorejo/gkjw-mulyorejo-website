import type {
  AdministrationStatus,
  Prisma,
} from "../../../src/generated/prisma/client";
import type { DevSeedContext } from "./common";
import { dateOffset, devId, romanMonth, timestampOffset } from "./common";

type RequirementFixture = {
  code: string;
  name: string;
  requiresDocument: boolean;
  sortOrder: number;
};

const REQUIREMENT_FIXTURES: Record<string, RequirementFixture[]> = {
  BAPTIS: [
    {
      code: "SURAT_KELAHIRAN",
      name: "Salinan Surat Kelahiran",
      requiresDocument: true,
      sortOrder: 10,
    },
    {
      code: "REKOMENDASI_MAJELIS",
      name: "Rekomendasi Majelis",
      requiresDocument: false,
      sortOrder: 20,
    },
  ],
  SIDI: [
    {
      code: "SERTIFIKAT_BAPTIS",
      name: "Sertifikat Baptis",
      requiresDocument: true,
      sortOrder: 10,
    },
    {
      code: "REKOMENDASI_MAJELIS",
      name: "Rekomendasi Majelis",
      requiresDocument: false,
      sortOrder: 20,
    },
  ],
  PERNIKAHAN: [
    {
      code: "SURAT_BAPTIS",
      name: "Surat Baptis Calon",
      requiresDocument: true,
      sortOrder: 10,
    },
    {
      code: "REKOMENDASI_MAJELIS",
      name: "Rekomendasi Majelis",
      requiresDocument: false,
      sortOrder: 20,
    },
  ],
};

type AdministrationFixture = {
  key: string;
  typeCode: string;
  subjectMemberNumber?: string;
  subjectName: string;
  eventDaysAgo: number;
  recordedDaysAgo: number;
  status: AdministrationStatus;
  completeRequirements: boolean;
  submittedDaysAgo?: number;
  verifiedDaysAgo?: number;
  approvedDaysAgo?: number;
  issuedDaysAgo?: number;
  issuedNumberPrefix?: string;
  driveFileId?: string;
  participants: Array<{
    memberNumber?: string;
    name: string;
    role: "SPOUSE" | "CHILD" | "PARENT" | "WITNESS" | "OTHER";
  }>;
};

const ADMINISTRATION_FIXTURES: AdministrationFixture[] = [
  {
    key: "baptis-maria",
    typeCode: "BAPTIS",
    subjectMemberNumber: "MBR-000004",
    subjectName: "Maria Putri",
    eventDaysAgo: 40,
    recordedDaysAgo: 38,
    status: "ISSUED",
    completeRequirements: true,
    submittedDaysAgo: 38,
    verifiedDaysAgo: 37,
    approvedDaysAgo: 36,
    issuedDaysAgo: 35,
    issuedNumberPrefix: "001",
    driveFileId: "seedAdmBaptis01",
    participants: [
      { memberNumber: "MBR-000001", name: "Budi Santoso", role: "PARENT" },
      { memberNumber: "MBR-000002", name: "Siti Rahayu", role: "PARENT" },
      {
        memberNumber: "MBR-000005",
        name: "Yohanes Wijaya",
        role: "WITNESS",
      },
    ],
  },
  {
    key: "sidi-andreas",
    typeCode: "SIDI",
    subjectMemberNumber: "MBR-000007",
    subjectName: "Andreas Setiawan",
    eventDaysAgo: 25,
    recordedDaysAgo: 24,
    status: "VERIFIED",
    completeRequirements: true,
    submittedDaysAgo: 23,
    verifiedDaysAgo: 22,
    driveFileId: "seedAdmSidi001",
    participants: [
      { memberNumber: "MBR-000005", name: "Yohanes Wijaya", role: "PARENT" },
      { memberNumber: "MBR-000006", name: "Debora Lestari", role: "PARENT" },
    ],
  },
  {
    key: "pernikahan-daniel",
    typeCode: "PERNIKAHAN",
    subjectMemberNumber: "MBR-000003",
    subjectName: "Daniel Pratama",
    eventDaysAgo: 8,
    recordedDaysAgo: 5,
    status: "DRAFT",
    completeRequirements: false,
    participants: [
      { name: "Ruth Simanjuntak", role: "SPOUSE" },
      {
        name: "Pdt. Stefanus Kristianto, S.Th.",
        role: "WITNESS",
      },
    ],
  },
];

export async function seedAdministrationFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  const typeCodes = [
    ...new Set(ADMINISTRATION_FIXTURES.map((item) => item.typeCode)),
  ];
  const types = await ctx.tx.administrationType.findMany({
    where: { code: { in: typeCodes } },
    select: { id: true, code: true },
  });
  const typeByCode = new Map(types.map((item) => [item.code, item]));

  for (const typeCode of typeCodes) {
    const type = typeByCode.get(typeCode);

    if (!type) {
      throw new Error(
        `Fixture administrasi dilewati: jenis ${typeCode} belum tersedia.`,
      );
    }
  }

  const requirementsByType = new Map<
    string,
    Array<RequirementFixture & { id: string }>
  >();

  for (const typeCode of typeCodes) {
    const type = typeByCode.get(typeCode)!;
    const fixtures = REQUIREMENT_FIXTURES[typeCode] ?? [];
    const resolved: Array<RequirementFixture & { id: string }> = [];

    for (const fixture of fixtures) {
      const existing = await ctx.tx.administrationRequirement.findUnique({
        where: {
          typeId_code: { typeId: type.id, code: fixture.code },
        },
        select: { id: true },
      });

      if (existing) {
        resolved.push({ ...fixture, id: existing.id });
        continue;
      }

      const id = devId(`adm-requirement:${typeCode}:${fixture.code}`);
      await ctx.tx.administrationRequirement.create({
        data: {
          id,
          typeId: type.id,
          code: fixture.code,
          name: fixture.name,
          isMandatory: true,
          requiresDocument: fixture.requiresDocument,
          sortOrder: fixture.sortOrder,
        },
      });
      resolved.push({ ...fixture, id });
    }

    requirementsByType.set(typeCode, resolved);
  }

  const memberNumbers = [
    ...new Set(
      ADMINISTRATION_FIXTURES.flatMap((fixture) => [
        ...(fixture.subjectMemberNumber ? [fixture.subjectMemberNumber] : []),
        ...fixture.participants.flatMap((participant) =>
          participant.memberNumber ? [participant.memberNumber] : [],
        ),
      ]),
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

  for (const fixture of ADMINISTRATION_FIXTURES) {
    const administrationId = devId(`administration:${fixture.key}`);
    const existing = await ctx.tx.administration.findUnique({
      where: { id: administrationId },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const type = typeByCode.get(fixture.typeCode);

    if (!type) {
      throw new Error(
        `Fixture administrasi dilewati: jenis ${fixture.typeCode} belum tersedia.`,
      );
    }

    const subjectMemberId = fixture.subjectMemberNumber
      ? memberByNumber.get(fixture.subjectMemberNumber)
      : null;

    if (fixture.subjectMemberNumber && !subjectMemberId) {
      throw new Error(
        `Fixture administrasi dilewati: anggota ${fixture.subjectMemberNumber} belum tersedia.`,
      );
    }

    const eventDate = dateOffset(ctx, -fixture.eventDaysAgo);
    const recordedDate = dateOffset(ctx, -fixture.recordedDaysAgo);
    let administrationNumber: string | null = null;

    if (
      fixture.status === "ISSUED" &&
      fixture.issuedDaysAgo !== undefined &&
      fixture.issuedNumberPrefix
    ) {
      const issuedDate = timestampOffset(ctx, -fixture.issuedDaysAgo);
      administrationNumber = `${fixture.issuedNumberPrefix}/${fixture.typeCode}/${romanMonth(issuedDate.getUTCMonth() + 1)}/${issuedDate.getUTCFullYear()}`;
    }

    await ctx.tx.administration.create({
      data: {
        id: administrationId,
        typeId: type.id,
        administrationNumber,
        subjectMemberId,
        subjectName: fixture.subjectName,
        eventDate,
        recordedDate,
        status: fixture.status,
        notes: "Data contoh pengembangan.",
        submittedAt:
          fixture.submittedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.submittedDaysAgo)
            : null,
        verifiedAt:
          fixture.verifiedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.verifiedDaysAgo)
            : null,
        verifiedBy:
          fixture.verifiedDaysAgo !== undefined ? ctx.actorId : null,
        approvedAt:
          fixture.approvedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.approvedDaysAgo)
            : null,
        approvedBy:
          fixture.approvedDaysAgo !== undefined ? ctx.actorId : null,
        issuedAt:
          fixture.issuedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.issuedDaysAgo)
            : null,
        issuedBy: fixture.issuedDaysAgo !== undefined ? ctx.actorId : null,
        createdBy: ctx.actorId,
        updatedBy: ctx.actorId,
      },
    });

    const participantData: Prisma.AdministrationParticipantCreateManyInput[] =
      [];

    for (const [index, participant] of fixture.participants.entries()) {
      const memberId = participant.memberNumber
        ? memberByNumber.get(participant.memberNumber)
        : null;

      if (participant.memberNumber && !memberId) {
        throw new Error(
          `Fixture administrasi dilewati: peserta ${participant.memberNumber} belum tersedia.`,
        );
      }

      participantData.push({
        id: devId(`adm-participant:${fixture.key}:${index}`),
        administrationId,
        memberId,
        name: participant.name,
        role: participant.role,
      });
    }

    if (participantData.length > 0) {
      await ctx.tx.administrationParticipant.createMany({
        data: participantData,
      });
    }

    const requirements = requirementsByType.get(fixture.typeCode) ?? [];

    for (const requirement of requirements) {
      let documentId: string | null = null;

      if (fixture.completeRequirements && requirement.requiresDocument) {
        const driveFileId =
          fixture.driveFileId ?? `seedAdministrationDoc${fixture.key}`;
        documentId = devId(`adm-doc:${fixture.key}:${requirement.code}`);
        await ctx.tx.administrationDocument.create({
          data: {
            id: documentId,
            administrationId,
            requirementId: requirement.id,
            driveUrl: `https://drive.google.com/file/d/${driveFileId}/view`,
            uploadedBy: ctx.actorId,
            uploadedAt: timestampOffset(ctx, -fixture.recordedDaysAgo),
            notes: "Dokumen contoh pengembangan.",
          },
        });
      }

      await ctx.tx.administrationSubmission.create({
        data: {
          id: devId(`adm-submission:${fixture.key}:${requirement.code}`),
          administrationId,
          requirementId: requirement.id,
          requirementCode: requirement.code,
          requirementName: requirement.name,
          isMandatory: true,
          requiresDocument: requirement.requiresDocument,
          isCompleted: fixture.completeRequirements,
          documentId,
          completedAt: fixture.completeRequirements
            ? timestampOffset(ctx, -fixture.recordedDaysAgo)
            : null,
          completedBy: fixture.completeRequirements ? ctx.actorId : null,
        },
      });
    }

    const histories: Array<{
      action:
        | "CREATED"
        | "SUBMITTED"
        | "VERIFIED"
        | "APPROVED"
        | "ISSUED";
      fromStatus: AdministrationStatus | null;
      toStatus: AdministrationStatus | null;
      daysAgo: number;
    }> = [
      {
        action: "CREATED",
        fromStatus: null,
        toStatus: "DRAFT",
        daysAgo: fixture.recordedDaysAgo,
      },
    ];

    if (fixture.submittedDaysAgo !== undefined) {
      histories.push({
        action: "SUBMITTED",
        fromStatus: "DRAFT",
        toStatus: "SUBMITTED",
        daysAgo: fixture.submittedDaysAgo,
      });
    }

    if (fixture.verifiedDaysAgo !== undefined) {
      histories.push({
        action: "VERIFIED",
        fromStatus: "SUBMITTED",
        toStatus: "VERIFIED",
        daysAgo: fixture.verifiedDaysAgo,
      });
    }

    if (fixture.approvedDaysAgo !== undefined) {
      histories.push({
        action: "APPROVED",
        fromStatus: "VERIFIED",
        toStatus: "APPROVED",
        daysAgo: fixture.approvedDaysAgo,
      });
    }

    if (fixture.issuedDaysAgo !== undefined) {
      histories.push({
        action: "ISSUED",
        fromStatus: "APPROVED",
        toStatus: "ISSUED",
        daysAgo: fixture.issuedDaysAgo,
      });
    }

    for (const history of histories) {
      await ctx.tx.administrationHistory.create({
        data: {
          id: devId(`adm-history:${fixture.key}:${history.action}`),
          administrationId,
          action: history.action,
          fromStatus: history.fromStatus,
          toStatus: history.toStatus,
          actorId: ctx.actorId,
          createdAt: timestampOffset(ctx, -history.daysAgo),
        },
      });
    }

    created += 1;
  }

  await ctx.tx.$queryRaw`
    SELECT setval(
      'administration_number_seq',
      GREATEST((SELECT last_value FROM administration_number_seq), 1),
      true
    )
  `;

  return created;
}

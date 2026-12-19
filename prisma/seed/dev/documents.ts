import type { DevSeedContext } from "./common";
import {
  dateOffset,
  devId,
  monthOffset,
  romanMonth,
  timestampOffset,
} from "./common";

type DocumentVersionFixture = {
  driveFileId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  changeNote: string;
  daysAgo: number;
  isCurrent: boolean;
};

type DocumentFixture = {
  key: string;
  category:
    | "ADMINISTRASI"
    | "KEUANGAN"
    | "HUKUM"
    | "NOTULEN"
    | "KEBIJAKAN"
    | "LAINNYA";
  numberCode: string;
  title: string;
  description: string;
  documentDaysAgo: number;
  issuedDaysAgo: number;
  visibility: "PUBLIC" | "PRIVATE";
  status: "ACTIVE" | "ARCHIVED";
  archivedDaysAgo?: number;
  archiveReason?: string;
  tags: string[];
  metadata: Record<string, string>;
  versions: DocumentVersionFixture[];
};

const DOCUMENT_FIXTURES: DocumentFixture[] = [
  {
    key: "sk-pelayanan-komisi",
    category: "ADMINISTRASI",
    numberCode: "ADM",
    title: "Surat Keputusan Majelis tentang Pelayanan Komisi",
    description:
      "Surat keputusan majelis jemaat mengenai penugasan pelayanan komisi untuk periode berjalan.",
    documentDaysAgo: 30,
    issuedDaysAgo: 29,
    visibility: "PUBLIC",
    status: "ACTIVE",
    tags: ["keputusan", "komisi"],
    metadata: {
      issuer: "Majelis Jemaat GKJW Mulyorejo",
      source: "seed-dev",
    },
    versions: [
      {
        driveFileId: "seedDocAdm001v1",
        originalFilename: "surat-keputusan-pelayanan-komisi.pdf",
        mimeType: "application/pdf",
        sizeBytes: 245_760,
        changeNote: "Versi awal keputusan majelis.",
        daysAgo: 29,
        isCurrent: false,
      },
      {
        driveFileId: "seedDocAdm001v2",
        originalFilename: "surat-keputusan-pelayanan-komisi-revisi.pdf",
        mimeType: "application/pdf",
        sizeBytes: 251_904,
        changeNote: "Pembaruan lampiran daftar pelayanan.",
        daysAgo: 20,
        isCurrent: true,
      },
    ],
  },
  {
    key: "laporan-keuangan",
    category: "KEUANGAN",
    numberCode: "KEU",
    title: "Laporan Rekapitulasi Keuangan Bulanan",
    description:
      "Rekapitulasi penerimaan dan pengeluaran kas serta bank jemaat untuk bulan sebelumnya.",
    documentDaysAgo: 5,
    issuedDaysAgo: 5,
    visibility: "PRIVATE",
    status: "ACTIVE",
    tags: ["laporan", "keuangan"],
    metadata: {
      source: "seed-dev",
    },
    versions: [
      {
        driveFileId: "seedDocKeu001v1",
        originalFilename: "laporan-rekapitulasi-keuangan.pdf",
        mimeType: "application/pdf",
        sizeBytes: 184_320,
        changeNote: "Versi awal laporan keuangan.",
        daysAgo: 5,
        isCurrent: true,
      },
    ],
  },
  {
    key: "kebijakan-data-jemaat",
    category: "KEBIJAKAN",
    numberCode: "KEB",
    title: "Kebijakan Perlindungan Data Jemaat",
    description:
      "Pedoman pengelolaan dan perlindungan data pribadi anggota serta keluarga jemaat.",
    documentDaysAgo: 60,
    issuedDaysAgo: 59,
    visibility: "PRIVATE",
    status: "ACTIVE",
    tags: ["kebijakan", "privasi"],
    metadata: {
      effectiveDate: "2026-01-15",
      owner: "Sekretariat Jemaat",
      source: "seed-dev",
    },
    versions: [
      {
        driveFileId: "seedDocKeb001v1",
        originalFilename: "kebijakan-perlindungan-data.pdf",
        mimeType: "application/pdf",
        sizeBytes: 327_680,
        changeNote: "Versi awal kebijakan.",
        daysAgo: 59,
        isCurrent: false,
      },
      {
        driveFileId: "seedDocKeb001v2",
        originalFilename: "kebijakan-perlindungan-data-revisi.pdf",
        mimeType: "application/pdf",
        sizeBytes: 335_872,
        changeNote: "Penyempurnaan mekanisme permintaan data.",
        daysAgo: 14,
        isCurrent: true,
      },
    ],
  },
  {
    key: "notulen-rapat-majelis",
    category: "NOTULEN",
    numberCode: "NOT",
    title: "Notulen Rapat Majelis Jemaat",
    description:
      "Catatan rapat koordinasi pelayanan majelis jemaat yang telah diarsipkan.",
    documentDaysAgo: 50,
    issuedDaysAgo: 50,
    visibility: "PRIVATE",
    status: "ARCHIVED",
    archivedDaysAgo: 20,
    archiveReason: "Contoh arsip dokumen pengembangan.",
    tags: ["notulen", "majelis"],
    metadata: {
      meetingDate: "2026-10-01",
      source: "seed-dev",
    },
    versions: [
      {
        driveFileId: "seedDocNot001v1",
        originalFilename: "notulen-rapat-majelis.pdf",
        mimeType: "application/pdf",
        sizeBytes: 156_672,
        changeNote: "Versi awal notulen rapat.",
        daysAgo: 50,
        isCurrent: true,
      },
    ],
  },
];

function documentNumber(numberCode: string, issuedDate: Date): string {
  const month = romanMonth(issuedDate.getUTCMonth() + 1);
  const year = issuedDate.getUTCFullYear();
  // Format aturan nomor: {seq:3}/{kode}/{roman_month}/{year}.
  return `001/${numberCode}/${month}/${year}`;
}

export async function seedDocumentFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  let created = 0;
  const usedCategories: DocumentFixture["category"][] = [];

  for (const fixture of DOCUMENT_FIXTURES) {
    const issuedAt = timestampOffset(ctx, -fixture.issuedDaysAgo);
    const number = documentNumber(fixture.numberCode, issuedAt);
    const id = devId(`document:${fixture.key}`);
    const existing = await ctx.tx.document.findFirst({
      where: { OR: [{ id }, { documentNumber: number }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    await ctx.tx.document.create({
      data: {
        id,
        documentNumber: number,
        category: fixture.category,
        title: fixture.title,
        description: fixture.description,
        documentDate: dateOffset(ctx, -fixture.documentDaysAgo),
        visibility: fixture.visibility,
        status: fixture.status,
        tags: fixture.tags,
        metadata:
          fixture.key === "laporan-keuangan"
            ? { ...fixture.metadata, period: monthOffset(ctx, -1).period }
            : fixture.metadata,
        issuedAt,
        archivedAt:
          fixture.archivedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.archivedDaysAgo)
            : null,
        archiveReason: fixture.archiveReason ?? null,
        createdBy: ctx.actorId,
        updatedBy: ctx.actorId,
        createdAt: issuedAt,
        versions: {
          create: fixture.versions.map((version, index) => ({
            id: devId(`document-version:${fixture.key}:${index + 1}`),
            versionNumber: index + 1,
            isCurrent: version.isCurrent,
            originalFilename: version.originalFilename,
            driveUrl: `https://drive.google.com/file/d/${version.driveFileId}/view`,
            driveFileId: version.driveFileId,
            mimeType: version.mimeType,
            sizeBytes: version.sizeBytes,
            changeNote: version.changeNote,
            uploadedBy: ctx.actorId,
            createdAt: timestampOffset(ctx, -version.daysAgo),
          })),
        },
      },
    });
    usedCategories.push(fixture.category);
    created += 1;
  }

  for (const category of new Set(usedCategories)) {
    await ctx.tx.documentNumberRule.updateMany({
      where: { category, nextNumber: { lt: 2 } },
      data: { nextNumber: 2 },
    });
  }

  return created;
}

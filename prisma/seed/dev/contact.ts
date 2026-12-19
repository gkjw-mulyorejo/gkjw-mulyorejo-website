import { createHash } from "node:crypto";
import type { ContactStatus } from "../../../src/generated/prisma/client";
import type { DevSeedContext } from "./common";
import { devId, timestampOffset } from "./common";

type ContactFixture = {
  key: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  daysAgo: number;
  readDaysAgo?: number;
  resolvedDaysAgo?: number;
  spamDaysAgo?: number;
  spamReason?: string;
  reply?: {
    body: string;
    providerMessageId: string;
    sentDaysAgo: number;
  };
};

const CONTACT_FIXTURES: ContactFixture[] = [
  {
    key: "jadwal-ibadah",
    name: "Andreas Wijaya",
    email: "andreas.wijaya@example.org",
    subject: "Informasi jadwal ibadah minggu",
    message:
      "Selamat pagi, saya ingin menanyakan jadwal ibadah minggu pagi dan apakah tersedia ibadah anak. Terima kasih.",
    status: "NEW",
    daysAgo: 1,
  },
  {
    key: "permohonan-doa",
    name: "Maria Kristina",
    email: "maria.kristina@example.org",
    subject: "Permohonan doa keluarga",
    message:
      "Mohon dukungan doa untuk keluarga kami yang sedang mendampingi orang tua dalam pemulihan kesehatan.",
    status: "IN_PROGRESS",
    daysAgo: 2,
    readDaysAgo: 1,
  },
  {
    key: "bakti-sosial",
    name: "Yohanes Pratama",
    email: "yohanes.pratama@example.org",
    subject: "Pendaftaran kegiatan bakti sosial",
    message:
      "Saya berminat ikut serta sebagai relawan dalam kegiatan bakti sosial jemaat. Mohon informasi jadwal dan persyaratannya.",
    status: "RESOLVED",
    daysAgo: 6,
    readDaysAgo: 5,
    resolvedDaysAgo: 4,
    reply: {
      body: "Terima kasih atas pesan Anda. Informasi jadwal dan persyaratan relawan bakti sosial telah kami sampaikan melalui email ini.",
      providerMessageId: "seed-dev-email-001",
      sentDaysAgo: 4,
    },
  },
  {
    key: "promosi-produk",
    name: "Promo Layanan",
    email: "promosi@example.org",
    subject: "Penawaran produk promosi",
    message:
      "Kami menawarkan paket promosi produk untuk memperluas jangkauan usaha Anda. Silakan hubungi kami untuk detail penawaran.",
    status: "SPAM",
    daysAgo: 3,
    spamDaysAgo: 3,
    spamReason: "Pesan promosi tidak relevan dengan layanan jemaat.",
  },
  {
    key: "kegiatan-pemuda",
    name: "Ruth Amelia",
    email: "ruth.amelia@example.org",
    subject: "Permintaan informasi kegiatan pemuda",
    message:
      "Saya ingin mengetahui jadwal persekutuan pemuda dan cara mendaftar sebagai peserta baru di jemaat.",
    status: "NEW",
    daysAgo: 0,
  },
];

function hashIp(key: string): string {
  return createHash("sha256").update(`gkjw-dev-contact:${key}`).digest("hex");
}

export async function seedContactFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  let created = 0;

  for (const fixture of CONTACT_FIXTURES) {
    const id = devId(`contact:${fixture.key}`);
    const existing = await ctx.tx.contactMessage.findUnique({
      where: { id },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const receivedAt = timestampOffset(ctx, -fixture.daysAgo);
    await ctx.tx.contactMessage.create({
      data: {
        id,
        name: fixture.name,
        email: fixture.email,
        subject: fixture.subject,
        message: fixture.message,
        status: fixture.status,
        consentAt: receivedAt,
        ipHash: hashIp(fixture.key),
        userAgent: "Mozilla/5.0 (compatible; SeedDev/1.0)",
        firstReadAt:
          fixture.readDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.readDaysAgo)
            : null,
        firstReadBy:
          fixture.readDaysAgo !== undefined ? ctx.actorId : null,
        resolvedAt:
          fixture.resolvedDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.resolvedDaysAgo)
            : null,
        resolvedBy:
          fixture.resolvedDaysAgo !== undefined ? ctx.actorId : null,
        spamAt:
          fixture.spamDaysAgo !== undefined
            ? timestampOffset(ctx, -fixture.spamDaysAgo)
            : null,
        spamBy:
          fixture.spamDaysAgo !== undefined ? ctx.actorId : null,
        spamReason: fixture.spamReason ?? null,
        createdAt: receivedAt,
        replies: fixture.reply
          ? {
              create: {
                id: devId(`contact-reply:${fixture.key}`),
                body: fixture.reply.body,
                recipientEmail: fixture.email,
                status: "SENT",
                providerMessageId: fixture.reply.providerMessageId,
                attempts: 1,
                createdBy: ctx.actorId,
                createdAt: timestampOffset(ctx, -fixture.reply.sentDaysAgo),
                sentAt: timestampOffset(ctx, -fixture.reply.sentDaysAgo),
                lastAttemptAt: timestampOffset(ctx, -fixture.reply.sentDaysAgo),
              },
            }
          : undefined,
      },
    });
    created += 1;
  }

  return created;
}

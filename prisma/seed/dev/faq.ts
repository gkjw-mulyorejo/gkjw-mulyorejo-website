import type { DevSeedContext } from "./common";
import { devId, timestampOffset } from "./common";

type FaqFixture = {
  key: string;
  categorySlug: string;
  question: string;
  answer: string;
  featuredOrder?: number;
};

const FAQ_FIXTURES: FaqFixture[] = [
  {
    key: "kontak-sekretariat",
    categorySlug: "umum",
    question: "Bagaimana cara menghubungi sekretariat gereja?",
    answer:
      "Sekretariat GKJW Jemaat Mulyorejo dapat dihubungi melalui telepon atau email resmi yang tertera di halaman kontak. Kunjungan langsung dilayani pada hari kerja.",
    featuredOrder: 0,
  },
  {
    key: "jadwal-ibadah-minggu",
    categorySlug: "ibadah",
    question: "Kapan jadwal ibadah minggu diadakan?",
    answer:
      "Ibadah minggu dilaksanakan setiap hari Minggu pukul 07.00 WIB di gedung gereja. Jemaat diharapkan hadir lebih awal untuk mengikuti persiapan ibadah.",
    featuredOrder: 1,
  },
  {
    key: "syarat-anggota",
    categorySlug: "keanggotaan",
    question: "Apa syarat menjadi anggota jemaat?",
    answer:
      "Calon anggota perlu melengkapi administrasi keanggotaan, menunjukkan surat baptis atau sidi bila ada, dan mengisi formulir yang tersedia di sekretariat jemaat.",
    featuredOrder: 2,
  },
  {
    key: "gabung-komisi",
    categorySlug: "pelayanan",
    question: "Bagaimana cara bergabung dengan komisi pelayanan?",
    answer:
      "Jemaat dapat menyampaikan minat melalui pengurus komisi atau sekretariat. Pengurus akan menghubungi untuk menjelaskan jadwal, peran, dan proses penerimaan anggota komisi.",
  },
  {
    key: "lokasi-gereja",
    categorySlug: "umum",
    question: "Di mana lokasi GKJW Jemaat Mulyorejo?",
    answer:
      "Gedung gereja berada di kawasan Mulyorejo, Surabaya. Alamat lengkap dan tautan peta dapat dilihat pada halaman kontak situs ini.",
  },
  {
    key: "ibadah-anak-pemuda",
    categorySlug: "ibadah",
    question: "Apakah tersedia ibadah untuk anak dan pemuda?",
    answer:
      "Tersedia ibadah anak serta ibadah pemuda dengan jadwal tersendiri. Jemaat dapat melihat jadwal terbaru pada halaman jadwal ibadah atau menghubungi pengurus komisi terkait.",
  },
  {
    key: "pindah-keanggotaan",
    categorySlug: "keanggotaan",
    question: "Bagaimana prosedur pindah keanggotaan?",
    answer:
      "Permohonan pindah diajukan melalui sekretariat dengan melampirkan data diri dan surat keterangan dari gereja asal. Proses akan dicatat sebagai administrasi jemaat.",
  },
  {
    key: "permohonan-doa",
    categorySlug: "pelayanan",
    question: "Apakah gereja menerima permohonan doa?",
    answer:
      "Gereja menerima permohonan doa melalui pendeta, majelis, atau sekretariat. Mohon sampaikan pokok doa secara ringkas dan jelas agar dapat didoakan dalam persekutuan jemaat.",
  },
];

export async function seedFaqFixtures(ctx: DevSeedContext): Promise<number> {
  const categories = await ctx.tx.faqCategory.findMany({
    where: { slug: { in: [...new Set(FAQ_FIXTURES.map((item) => item.categorySlug))] } },
    select: { id: true, slug: true },
  });
  const categoryBySlug = new Map(categories.map((item) => [item.slug, item.id]));
  let created = 0;

  for (const [index, fixture] of FAQ_FIXTURES.entries()) {
    const categoryId = categoryBySlug.get(fixture.categorySlug);

    if (!categoryId) {
      throw new Error(
        `Fixture FAQ dilewati: kategori ${fixture.categorySlug} belum tersedia.`,
      );
    }

    const id = devId(`faq:${fixture.key}`);
    const existing = await ctx.tx.faq.findFirst({
      where: { OR: [{ id }, { categoryId, question: fixture.question }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const publishedAt = timestampOffset(ctx, -(20 - index));
    const isFeatured = fixture.featuredOrder !== undefined;
    const answerHtml = `<p>${fixture.answer}</p>`;

    await ctx.tx.faq.create({
      data: {
        id,
        categoryId,
        question: fixture.question,
        answerHtml,
        answerText: fixture.answer,
        status: "PUBLISHED",
        isFeatured,
        featuredOrder: fixture.featuredOrder ?? null,
        publishedAt,
        publishedBy: ctx.actorId,
        createdBy: ctx.actorId,
        updatedBy: ctx.actorId,
        revisions: {
          create: {
            id: devId(`faq-revision:${fixture.key}:1`),
            revisionNumber: 1,
            action: "PUBLISHED",
            snapshot: {
              question: fixture.question,
              answerHtml,
              answerText: fixture.answer,
              categoryId,
              status: "PUBLISHED",
              isFeatured,
              featuredOrder: fixture.featuredOrder ?? null,
            },
            changedBy: ctx.actorId,
            createdAt: publishedAt,
          },
        },
      },
    });
    created += 1;
  }

  return created;
}

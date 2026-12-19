import type { ContentStatus, ContentType } from "../../../src/generated/prisma/client";
import { uploadSeedImage } from "./assets";
import type { DevSeedContext } from "./common";
import { devId, timestampOffset } from "./common";

type ContentFixture = {
  key: string;
  slug: string;
  type: ContentType;
  categorySlug: string;
  tagSlugs: string[];
  title: string;
  excerpt: string;
  body: string;
  coverAsset: string;
  coverPublicId: string;
  altText: string;
  caption: string;
  publishedDaysAgo: number;
  isFeatured: boolean;
  metaTitle: string;
  metaDescription: string;
};

const CONTENT_FIXTURES: ContentFixture[] = [
  {
    key: "ibadah-advent",
    slug: "ibadah-minggu-advent-2026",
    type: "NEWS",
    categorySlug: "berita",
    tagSlugs: ["ibadah", "acara"],
    title: "Ibadah Minggu Advent 2026",
    excerpt:
      "Jemaat diundang mengikuti rangkaian ibadah Minggu Advent sebagai persiapan menyambut Natal.",
    body:
      "<p>GKJW Jemaat Mulyorejo akan mengadakan rangkaian ibadah Minggu Advent. Ibadah berlangsung di gedung gereja dengan tema pengharapan dan kesiapan menyambut kelahiran Kristus.</p><h2>Jadwal dan Persiapan</h2><p>Jemaat dimohon hadir lebih awal dan membawa Alkitab masing-masing. Komisi musik dan petugas liturgi telah menyiapkan pelayanan pujian untuk mendukung ibadah.</p><ul><li>Ibadah Minggu pagi pukul 07.00 WIB.</li><li>Ibadah anak tersedia seusai persekutuan pembuka.</li><li>Persembahan dapat diserahkan melalui petugas yang bertugas.</li></ul>",
    coverAsset: "content/content-01.jpg",
    coverPublicId: "public/content/seed/ibadah-minggu-advent-2026",
    altText: "Ilustrasi ibadah Minggu Advent jemaat",
    caption: "Persiapan ibadah Minggu Advent di gedung gereja.",
    publishedDaysAgo: 12,
    isFeatured: true,
    metaTitle: "Ibadah Minggu Advent 2026",
    metaDescription:
      "Informasi rangkaian ibadah Minggu Advent di GKJW Jemaat Mulyorejo.",
  },
  {
    key: "bakti-sosial",
    slug: "bakti-sosial-jemaat-mulyorejo",
    type: "NEWS",
    categorySlug: "berita",
    tagSlugs: ["pelayanan", "acara"],
    title: "Bakti Sosial Jemaat Mulyorejo",
    excerpt:
      "Komisi diakonia bersama jemaat menyiapkan paket bantuan bagi warga di sekitar lingkungan gereja.",
    body:
      "<p>Jemaat GKJW Jemaat Mulyorejo menggelar kegiatan bakti sosial sebagai wujud pelayanan kasih kepada masyarakat sekitar. Kegiatan ini melibatkan pengurus komisi, relawan, dan anggota jemaat.</p><h2>Bentuk Kegiatan</h2><p>Paket sembako dan perlengkapan kebutuhan harian disiapkan untuk disalurkan kepada penerima yang telah didata bersama pengurus lingkungan.</p><p>Jemaat yang ingin terlibat dapat menghubungi sekretariat atau pengurus komisi diakonia untuk informasi jadwal pengumpulan dan penyaluran bantuan.</p>",
    coverAsset: "content/content-02.jpg",
    coverPublicId: "public/content/seed/bakti-sosial-jemaat-mulyorejo",
    altText: "Ilustrasi kegiatan bakti sosial jemaat",
    caption: "Persiapan paket bantuan bakti sosial jemaat.",
    publishedDaysAgo: 6,
    isFeatured: false,
    metaTitle: "Bakti Sosial Jemaat Mulyorejo",
    metaDescription:
      "Kegiatan bakti sosial dan pelayanan diakonia GKJW Jemaat Mulyorejo.",
  },
  {
    key: "renungan-advent",
    slug: "renungan-masa-advent",
    type: "DEVOTIONAL",
    categorySlug: "renungan",
    tagSlugs: ["renungan", "ibadah"],
    title: "Renungan Masa Advent",
    excerpt:
      "Menantikan kedatangan Kristus mengajak jemaat untuk merawat pengharapan dan kesetiaan dalam pelayanan.",
    body:
      "<p>Masa Advent mengingatkan jemaat untuk berjaga-jaga dan merawat pengharapan. Dalam kesibukan akhir tahun, kita diajak untuk memberi ruang bagi firman Tuhan dan doa.</p><h2>Menjadi Terang</h2><p>Kesaksian Kristen dapat terlihat melalui kesediaan menolong sesama, menjaga persekutuan, dan setia dalam tanggung jawab sehari-hari.</p><p>Semoga masa penantian ini membawa damai sejahtera bagi setiap keluarga jemaat.</p>",
    coverAsset: "content/content-03.jpg",
    coverPublicId: "public/content/seed/renungan-masa-advent",
    altText: "Ilustrasi renungan masa Advent",
    caption: "Renungan masa Advent untuk persekutuan jemaat.",
    publishedDaysAgo: 2,
    isFeatured: true,
    metaTitle: "Renungan Masa Advent",
    metaDescription:
      "Renungan masa Advent untuk jemaat GKJW Jemaat Mulyorejo.",
  },
];

export async function seedContentFixtures(ctx: DevSeedContext): Promise<number> {
  const categories = await ctx.tx.contentCategory.findMany({
    where: {
      slug: { in: [...new Set(CONTENT_FIXTURES.map((item) => item.categorySlug))] },
    },
    select: { id: true, slug: true },
  });
  const tags = await ctx.tx.contentTag.findMany({
    where: {
      slug: {
        in: [...new Set(CONTENT_FIXTURES.flatMap((item) => item.tagSlugs))],
      },
    },
    select: { id: true, slug: true },
  });
  const categoryBySlug = new Map(categories.map((item) => [item.slug, item.id]));
  const tagBySlug = new Map(tags.map((item) => [item.slug, item.id]));
  let created = 0;

  for (const fixture of CONTENT_FIXTURES) {
    const id = devId(`content:${fixture.key}`);
    const existing = await ctx.tx.content.findFirst({
      where: { OR: [{ id }, { slug: fixture.slug }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const categoryId = categoryBySlug.get(fixture.categorySlug);

    if (!categoryId) {
      throw new Error(
        `Fixture konten dilewati: kategori ${fixture.categorySlug} belum tersedia.`,
      );
    }

    const tagIds = fixture.tagSlugs.map((slug) => {
      const tagId = tagBySlug.get(slug);

      if (!tagId) {
        throw new Error(`Fixture konten dilewati: tag ${slug} belum tersedia.`);
      }

      return tagId;
    });

    const uploaded = await uploadSeedImage(
      fixture.coverAsset,
      fixture.coverPublicId,
    );
    const publishedAt = timestampOffset(ctx, -fixture.publishedDaysAgo);
    const status: ContentStatus = "PUBLISHED";

    await ctx.tx.content.create({
      data: {
        id,
        type: fixture.type,
        categoryId,
        title: fixture.title,
        slug: fixture.slug,
        excerpt: fixture.excerpt,
        body: fixture.body,
        status,
        isFeatured: fixture.isFeatured,
        metaTitle: fixture.metaTitle,
        metaDescription: fixture.metaDescription,
        ogTitle: fixture.metaTitle,
        ogDescription: fixture.metaDescription,
        ogImageUrl: uploaded.url,
        publishedAt,
        publishedBy: ctx.actorId,
        createdBy: ctx.actorId,
        updatedBy: ctx.actorId,
        media: {
          create: {
            id: devId(`content-media:${fixture.key}:cover`),
            isCover: true,
            storageKey: uploaded.storageKey,
            publicId: uploaded.publicId,
            url: uploaded.url,
            altText: fixture.altText,
            caption: fixture.caption,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            width: uploaded.width,
            height: uploaded.height,
            aspectRatio: (uploaded.width / uploaded.height).toFixed(4),
            sortOrder: 0,
            consentConfirmed: true,
            createdBy: ctx.actorId,
          },
        },
        tagAssignments: {
          create: tagIds.map((tagId) => ({ tagId })),
        },
        revisions: {
          create: {
            id: devId(`content-revision:${fixture.key}:1`),
            revisionNumber: 1,
            action: "PUBLISHED",
            snapshot: {
              type: fixture.type,
              categoryId,
              title: fixture.title,
              slug: fixture.slug,
              excerpt: fixture.excerpt,
              body: fixture.body,
              status,
              tagSlugs: fixture.tagSlugs,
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

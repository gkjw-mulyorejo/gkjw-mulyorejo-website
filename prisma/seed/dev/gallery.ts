import { uploadSeedImage } from "./assets";
import type { DevSeedContext } from "./common";
import { dateOffset, devId, timestampOffset } from "./common";

type GalleryFixture = {
  slug: string;
  title: string;
  description: string;
  altText: string;
  asset: string;
  daysAgo: number;
};

const GALLERY_FIXTURES: GalleryFixture[] = [
  {
    slug: "ibadah-minggu-pagi",
    title: "Ibadah Minggu Pagi",
    description: "Suasana persekutuan ibadah Minggu pagi di gedung gereja.",
    altText: "Ilustrasi suasana ibadah Minggu pagi jemaat",
    asset: "gallery/gallery-01.jpg",
    daysAgo: 9,
  },
  {
    slug: "persekutuan-pemuda",
    title: "Persekutuan Pemuda",
    description: "Kegiatan persekutuan dan ibadah pemuda jemaat.",
    altText: "Ilustrasi kegiatan persekutuan pemuda jemaat",
    asset: "gallery/gallery-02.jpg",
    daysAgo: 24,
  },
  {
    slug: "pelayanan-diakonia",
    title: "Pelayanan Diakonia",
    description: "Pelayanan kasih dan penyaluran bantuan kepada sesama.",
    altText: "Ilustrasi pelayanan diakonia jemaat",
    asset: "gallery/gallery-03.jpg",
    daysAgo: 43,
  },
  {
    slug: "latihan-paduan-suara",
    title: "Latihan Paduan Suara",
    description: "Persiapan pelayanan musik dan paduan suara jemaat.",
    altText: "Ilustrasi latihan paduan suara jemaat",
    asset: "gallery/gallery-04.jpg",
    daysAgo: 68,
  },
  {
    slug: "ibadah-keluarga",
    title: "Ibadah Keluarga",
    description: "Persekutuan ibadah keluarga di lingkungan jemaat.",
    altText: "Ilustrasi kegiatan ibadah keluarga jemaat",
    asset: "gallery/gallery-05.jpg",
    daysAgo: 92,
  },
  {
    slug: "bakti-sosial-jemaat",
    title: "Bakti Sosial Jemaat",
    description: "Kegiatan bakti sosial bersama warga sekitar gereja.",
    altText: "Ilustrasi kegiatan bakti sosial jemaat",
    asset: "gallery/gallery-06.jpg",
    daysAgo: 117,
  },
  {
    slug: "ibadah-anak",
    title: "Ibadah Anak",
    description: "Persekutuan dan ibadah anak-anak jemaat.",
    altText: "Ilustrasi kegiatan ibadah anak jemaat",
    asset: "gallery/gallery-07.jpg",
    daysAgo: 141,
  },
  {
    slug: "pertemuan-pengurus-komisi",
    title: "Pertemuan Pengurus Komisi",
    description: "Koordinasi pelayanan bersama pengurus komisi jemaat.",
    altText: "Ilustrasi pertemuan pengurus komisi jemaat",
    asset: "gallery/gallery-08.jpg",
    daysAgo: 166,
  },
  {
    slug: "peringatan-natal",
    title: "Peringatan Natal",
    description: "Dokumentasi perayaan Natal jemaat bersama keluarga.",
    altText: "Ilustrasi perayaan Natal jemaat",
    asset: "gallery/gallery-09.jpg",
    daysAgo: 194,
  },
  {
    slug: "doa-syukur-jemaat",
    title: "Doa Syukur Jemaat",
    description: "Persekutuan doa syukur keluarga dan jemaat.",
    altText: "Ilustrasi persekutuan doa syukur jemaat",
    asset: "gallery/gallery-10.jpg",
    daysAgo: 221,
  },
  {
    slug: "kunjungan-jemaat",
    title: "Kunjungan Jemaat",
    description: "Pelayanan kunjungan dan pendampingan keluarga jemaat.",
    altText: "Ilustrasi pelayanan kunjungan jemaat",
    asset: "gallery/gallery-11.jpg",
    daysAgo: 247,
  },
  {
    slug: "pemeliharaan-taman-gereja",
    title: "Pemeliharaan Taman Gereja",
    description: "Kerja bakti menjaga lingkungan dan taman gereja.",
    altText: "Ilustrasi kegiatan pemeliharaan taman gereja",
    asset: "gallery/gallery-12.jpg",
    daysAgo: 281,
  },
];

export async function seedGalleryFixtures(ctx: DevSeedContext): Promise<number> {
  let created = 0;

  for (const [index, fixture] of GALLERY_FIXTURES.entries()) {
    const id = devId(`gallery:${fixture.slug}`);
    const existing = await ctx.tx.galleryImage.findFirst({
      where: { OR: [{ id }, { slug: fixture.slug }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const uploaded = await uploadSeedImage(
      fixture.asset,
      `public/gallery/seed/${fixture.slug}`,
    );
    const documentationDate = dateOffset(ctx, -fixture.daysAgo);

    await ctx.tx.galleryImage.create({
      data: {
        id,
        title: fixture.title,
        slug: fixture.slug,
        description: fixture.description,
        documentationDate,
        storageKey: uploaded.storageKey,
        publicId: uploaded.publicId,
        url: uploaded.url,
        originalFilename: uploaded.originalFilename,
        altText: fixture.altText,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        width: uploaded.width,
        height: uploaded.height,
        aspectRatio: (uploaded.width / uploaded.height).toFixed(4),
        sortOrder: (index + 1) * 10,
        isPublished: true,
        publishedAt: timestampOffset(ctx, -fixture.daysAgo + 1),
        consentConfirmed: true,
        uploadedBy: ctx.actorId,
      },
    });
    created += 1;
  }

  return created;
}

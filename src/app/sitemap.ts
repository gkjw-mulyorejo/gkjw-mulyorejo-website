import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { listSitemapContent } from "@/modules/content/service";

const STATIC_PATHS = [
  "",
  "/tentang",
  "/tentang/profil",
  "/tentang/sejarah",
  "/tentang/visi-misi",
  "/struktur-organisasi",
  "/komisi",
  "/jadwal-ibadah",
  "/berita",
  "/renungan",
  "/kegiatan",
  "/galeri",
  "/faq",
  "/dokumen",
  "/kontak",
  "/kontak/lokasi",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await listSitemapContent();
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const now = new Date();

  return [
    ...STATIC_PATHS.map((path) => ({
      url: `${base}${path}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: path === "" ? 1 : 0.7,
    })),
    ...rows.map((row) => ({
      url: `${base}/${
        row.type === "NEWS"
          ? "berita"
          : row.type === "DEVOTIONAL"
            ? "renungan"
            : "halaman"
      }/${row.slug}`,
      lastModified: row.updatedAt,
      changeFrequency: "weekly" as const,
      priority: row.type === "PAGE" ? 0.6 : 0.8,
    })),
  ];
}

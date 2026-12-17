import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { listSitemapContent } from "@/modules/content/service";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await listSitemapContent();
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

  return rows.map((row) => ({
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
  }));
}

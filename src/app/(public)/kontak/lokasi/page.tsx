import Link from "next/link";
import { PageHero } from "@/components/public/page-hero";
import { readPublicSiteConfig } from "@/modules/website-config/service";

export const metadata = {
  title: "Lokasi Gereja",
  description: "Lokasi dan alamat GKJW Jemaat Mulyorejo.",
};

export default async function LocationPage() {
  const config = await readPublicSiteConfig();
  const { settings } = config;

  return (
    <>
      <PageHero
        eyebrow="Kontak"
        title="Lokasi Gereja"
        description="Temukan alamat dan petunjuk menuju GKJW Jemaat Mulyorejo."
      />
      <section className="bg-surface">
        <div className="container-page max-w-3xl py-10 md:py-14">
          <div className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
            <h2 className="font-display text-2xl text-text">
              {settings.churchName}
            </h2>
            {settings.address ? (
              <p className="mt-3 text-base leading-7 text-text-muted">
                {settings.address}
              </p>
            ) : (
              <p className="mt-3 text-sm text-text-muted">
                Alamat gereja belum tersedia.
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              {settings.mapUrl ? (
                <a
                  href={settings.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
                >
                  Buka peta
                </a>
              ) : null}
              <Link
                href="/kontak"
                className="inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-text hover:bg-surface-muted"
              >
                Hubungi sekretariat
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

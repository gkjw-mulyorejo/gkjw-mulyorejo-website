import Link from "next/link";
import { PageHero } from "@/components/public/page-hero";
import { readPublicSiteConfig } from "@/modules/website-config/service";

export const metadata = {
  title: "Tentang",
  description: "Profil, sejarah, visi-misi, dan struktur GKJW Jemaat Mulyorejo.",
};

export default async function AboutPage() {
  const config = await readPublicSiteConfig();
  const { settings } = config;
  const links = [
    { label: "Profil Jemaat", href: "/tentang/profil" },
    { label: "Sejarah", href: "/tentang/sejarah" },
    { label: "Visi & Misi", href: "/tentang/visi-misi" },
    { label: "Struktur Organisasi", href: "/struktur-organisasi" },
    { label: "Komisi & Pelayanan", href: "/komisi" },
    { label: "Jadwal Ibadah", href: "/jadwal-ibadah" },
  ];

  return (
    <>
      <PageHero
        eyebrow="Tentang"
        title={settings.churchName}
        description={
          settings.description ??
          "Bersekutu, melayani, dan bersaksi bersama seluruh jemaat."
        }
      />
      <section className="bg-surface">
        <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4 text-base leading-7 text-text-muted">
            <p>
              {settings.footerAbout ??
                "GKJW Jemaat Mulyorejo melayani dan bersekutu bersama seluruh jemaat."}
            </p>
            <p>
              Sebagai bagian dari gereja-gereja Kristen Jawa, jemaat Mulyorejo
              menghidupi panggilan persekutuan, pelayanan, dan kesaksian melalui
              ibadah, komisi, diakonia, serta keterlibatan jemaat di lingkungan
              sekitar.
            </p>
          </div>
          <div className="rounded-card border border-border bg-surface-muted p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              Sekretariat
            </p>
            <div className="mt-4 space-y-2 text-sm leading-6 text-text-muted">
              {settings.address ? <p>{settings.address}</p> : null}
              {settings.phone ? <p>{settings.phone}</p> : null}
              {settings.email ? <p>{settings.email}</p> : null}
            </div>
            <Link
              href="/kontak"
              className="mt-5 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Hubungi kami
            </Link>
          </div>
        </div>
      </section>
      <section className="border-t border-border bg-surface-muted">
        <div className="container-page py-14 md:py-20">
          <h2 className="font-display text-3xl text-text">
            Jelajahi halaman jemaat
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-card border border-border bg-surface p-5 text-base font-medium text-text shadow-card transition-colors hover:border-accent hover:text-accent"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

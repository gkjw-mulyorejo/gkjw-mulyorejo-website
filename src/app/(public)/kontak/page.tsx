import Link from "next/link";
import { ContactForm } from "@/components/public/contact-form";
import { PageHero } from "@/components/public/page-hero";
import { readPublicSiteConfig } from "@/modules/website-config/service";

export const metadata = {
  title: "Hubungi Kami",
  description: "Hubungi sekretariat GKJW Jemaat Mulyorejo.",
};

const SOCIAL_LABEL: Record<string, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  WHATSAPP: "WhatsApp",
  X: "X",
};

export default async function ContactPage() {
  const config = await readPublicSiteConfig();
  const { settings } = config;
  const waNumber = settings.whatsapp
    ?.replace(/\D/g, "")
    .replace(/^0/, "62");

  return (
    <>
      <PageHero
        eyebrow="Kontak"
        title="Hubungi Kami"
        description="Sampaikan pertanyaan, permintaan pelayanan, atau kebutuhan informasi kepada sekretariat jemaat."
      />
      <section className="bg-surface">
        <div className="container-page grid gap-8 py-10 md:py-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
          <ContactForm />

          <aside className="rounded-card border border-border bg-surface-muted p-5 sm:p-6">
            <h2 className="font-display text-2xl text-text">
              Informasi Kontak
            </h2>
            <dl className="mt-5 space-y-4 text-sm leading-6">
              {settings.address ? (
                <div>
                  <dt className="text-text-muted">Alamat</dt>
                  <dd className="mt-0.5 font-medium text-text">
                    {settings.address}
                  </dd>
                </div>
              ) : null}
              {settings.phone ? (
                <div>
                  <dt className="text-text-muted">Telepon</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`}
                      className="font-medium text-text underline-offset-4 hover:underline"
                    >
                      {settings.phone}
                    </a>
                  </dd>
                </div>
              ) : null}
              {waNumber ? (
                <div>
                  <dt className="text-text-muted">WhatsApp</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`https://wa.me/${waNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-text underline-offset-4 hover:underline"
                    >
                      {settings.whatsapp}
                    </a>
                  </dd>
                </div>
              ) : null}
              {settings.email ? (
                <div>
                  <dt className="text-text-muted">Email</dt>
                  <dd className="mt-0.5">
                    <a
                      href={`mailto:${settings.email}`}
                      className="font-medium text-text underline-offset-4 hover:underline"
                    >
                      {settings.email}
                    </a>
                  </dd>
                </div>
              ) : null}
              {settings.mapUrl ? (
                <div>
                  <dt className="text-text-muted">Peta</dt>
                  <dd className="mt-0.5">
                    <a
                      href={settings.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-accent underline-offset-4 hover:underline"
                    >
                      Buka di Google Maps
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>

            {settings.socialLinks.length > 0 ? (
              <div className="mt-6 border-t border-border pt-5">
                <p className="text-sm font-medium text-text">Media sosial</p>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  {settings.socialLinks.map((link) => (
                    <li key={`${link.platform}-${link.url}`}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline-offset-4 hover:underline"
                      >
                        {SOCIAL_LABEL[link.platform] ?? link.platform}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <Link
              href="/kontak/lokasi"
              className="mt-6 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Lihat lokasi gereja
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}

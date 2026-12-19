import Image from "next/image";
import Link from "next/link";
import { ContentCard } from "@/components/public/content-card";
import { EmptyState } from "@/components/public/empty-state";
import { EventCard } from "@/components/public/event-card";
import { FaqAccordion } from "@/components/public/faq-accordion";
import { GalleryGrid } from "@/components/public/gallery-grid";
import { SectionHeading } from "@/components/public/section-heading";
import { WorshipScheduleList } from "@/components/public/worship-schedule-list";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { readPublicEvents } from "@/modules/events/service";
import { readFeaturedFaqs } from "@/modules/faq/service";
import { readPublicGallery } from "@/modules/gallery/service";
import { readPublicMinistries } from "@/modules/ministries/service";
import { readPublicContentList } from "@/modules/content/service";
import { readPublicWorshipSchedules } from "@/modules/worship/service";
import { readPublicSiteConfig } from "@/modules/website-config/service";

export default async function HomePage() {
  const [
    config,
    schedules,
    ministries,
    news,
    events,
    devotionals,
    gallery,
    faqs,
  ] = await Promise.all([
    readPublicSiteConfig(),
    readPublicWorshipSchedules({ limit: 4 }),
    readPublicMinistries(),
    readPublicContentList({ type: "NEWS", page: 1, limit: 3 }),
    readPublicEvents({ page: 1, limit: 3 }),
    readPublicContentList({ type: "DEVOTIONAL", page: 1, limit: 1 }),
    readPublicGallery({ page: 1, limit: 4 }),
    readFeaturedFaqs(),
  ]);

  const { settings, theme } = config;
  const nextSchedule = schedules[0];
  const devotional = devotionals.data[0] ?? null;

  return (
    <>
      <section className="bg-surface">
        <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-14">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              {settings.churchName}
            </p>
            <h1 className="mt-4 max-w-3xl text-balance font-display text-5xl leading-[1.06] text-text sm:text-6xl lg:text-7xl">
              Bersekutu, Melayani, Bersaksi.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-text-muted">
              {settings.description ??
                "Website resmi GKJW Jemaat Mulyorejo. Temukan jadwal ibadah, pelayanan, berita, dan kegiatan jemaat."}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link href="/jadwal-ibadah">Jadwal Ibadah</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/tentang">Kenali Jemaat</Link>
              </Button>
            </div>
            {settings.address ? (
              <p className="mt-6 text-sm text-text-muted">{settings.address}</p>
            ) : null}
          </div>

          <aside className="overflow-hidden rounded-card border border-border bg-brand-cream shadow-card">
            {theme?.heroImageUrl ? (
              <div className="relative aspect-video">
                <Image
                  src={theme.heroImageUrl}
                  alt={theme.heroAltText ?? settings.churchName}
                  fill
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  priority
                  className="object-cover"
                />
              </div>
            ) : null}
            <div className="p-6 text-brand-darkbrown sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-brown">
                Ibadah berikutnya
              </p>
              {nextSchedule ? (
                <>
                  <p className="mt-3 font-display text-2xl leading-tight">
                    {nextSchedule.theme}
                  </p>
                  <p className="mt-2 text-sm">
                    {formatDate(nextSchedule.serviceDate)} ·{" "}
                    {nextSchedule.startTime}
                    {nextSchedule.endTime
                      ? `–${nextSchedule.endTime}`
                      : ""}{" "}
                    WIB
                  </p>
                  <p className="mt-1 text-sm text-brand-darkbrown/80">
                    {nextSchedule.category} · {nextSchedule.location}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-3 font-display text-2xl leading-tight">
                    Ruang informasi jemaat
                  </p>
                  <p className="mt-2 text-sm leading-6 text-brand-darkbrown/80">
                    Jadwal ibadah dan kegiatan jemaat akan segera diumumkan.
                  </p>
                </>
              )}
              <Link
                href="/jadwal-ibadah"
                className="mt-4 inline-block text-sm font-medium underline underline-offset-4"
              >
                Lihat semua jadwal
              </Link>
            </div>
          </aside>
        </div>
      </section>

      <section className="border-y border-border bg-surface-muted">
        <div className="container-page py-12 md:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              Selamat datang
            </p>
            <h2 className="mt-3 font-display text-3xl leading-tight text-text md:text-4xl">
              Rumah bagi seluruh jemaat untuk bertumbuh bersama.
            </h2>
            <p className="mt-4 text-sm leading-7 text-text-muted">
              {settings.tagline ??
                "Bersekutu, Melayani, Bersaksi"}{" "}
              menjadi dasar pelayanan GKJW Jemaat Mulyorejo bagi jemaat dan
              masyarakat sekitar.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              {
                title: "Bersekutu",
                body: "Merawat persaudaraan dalam ibadah, doa, dan kebersamaan keluarga jemaat.",
              },
              {
                title: "Melayani",
                body: "Menghadirkan kasih melalui pelayanan komisi, diakonia, dan kepedulian sehari-hari.",
              },
              {
                title: "Bersaksi",
                body: "Menjadi terang di lingkungan sekitar melalui kesaksian hidup dan karya nyata.",
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-card border border-border bg-surface p-6 shadow-card"
              >
                <h3 className="font-display text-2xl text-text">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-text-muted">
                  {pillar.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-surface">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Tentang kami"
            title="Mengenal GKJW Jemaat Mulyorejo"
            description="Kenali profil, sejarah, visi-misi, dan struktur pelayanan jemaat."
            href="/tentang"
            linkLabel="Tentang jemaat"
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Profil Jemaat", href: "/tentang/profil" },
              { label: "Sejarah", href: "/tentang/sejarah" },
              { label: "Visi & Misi", href: "/tentang/visi-misi" },
              { label: "Struktur Organisasi", href: "/struktur-organisasi" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-card border border-border bg-surface p-5 text-sm font-medium text-text shadow-card transition-colors hover:border-accent hover:text-accent"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-surface-muted">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Ibadah"
            title="Jadwal Ibadah"
            description="Jadwal ibadah dalam 30 hari ke depan."
            href="/jadwal-ibadah"
            linkLabel="Semua jadwal"
          />
          <div className="mt-8">
            {schedules.length > 0 ? (
              <WorshipScheduleList schedules={schedules} />
            ) : (
              <EmptyState title="Belum ada jadwal ibadah yang dipublikasikan." />
            )}
          </div>
        </div>
      </section>

      <section className="bg-surface">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Pelayanan"
            title="Komisi & Pelayanan"
            description="Komisi dan kelompok pelayanan jemaat."
            href="/komisi"
            linkLabel="Semua komisi"
          />
          {ministries.length > 0 ? (
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {ministries.slice(0, 6).map((ministry) => (
                <article
                  key={ministry.id}
                  className="rounded-card border border-border bg-surface p-5 shadow-card"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-accent">
                    {ministry.category}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-text">
                    {ministry.name}
                  </h3>
                  {ministry.description ? (
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-text-muted">
                      {ministry.description}
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs text-text-muted">
                    {ministry.activeMemberCount} anggota aktif
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-8">
              <EmptyState title="Belum ada komisi yang dipublikasikan." />
            </div>
          )}
        </div>
      </section>

      <section className="border-y border-border bg-surface-muted">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Kabar jemaat"
            title="Berita Terbaru"
            href="/berita"
            linkLabel="Semua berita"
          />
          {news.data.length > 0 ? (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {news.data.map((item) => (
                <ContentCard key={item.slug} item={item} hrefBase="/berita" />
              ))}
            </div>
          ) : (
            <div className="mt-8">
              <EmptyState title="Belum ada berita." />
            </div>
          )}
        </div>
      </section>

      <section className="bg-surface">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Agenda"
            title="Kegiatan Mendatang"
            href="/kegiatan"
            linkLabel="Semua kegiatan"
          />
          {events.data.length > 0 ? (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {events.data.map((item) => (
                <EventCard key={item.slug} item={item} />
              ))}
            </div>
          ) : (
            <div className="mt-8">
              <EmptyState title="Belum ada kegiatan yang dipublikasikan." />
            </div>
          )}
        </div>
      </section>

      {devotional ? (
        <section className="border-y border-border bg-brand-cream text-brand-darkbrown">
          <div className="container-page grid gap-8 py-14 md:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
            {devotional.cover ? (
              <div className="relative aspect-video overflow-hidden rounded-card">
                <Image
                  src={devotional.cover.url}
                  alt={devotional.cover.altText}
                  fill
                  sizes="(min-width: 1024px) 45vw, 100vw"
                  className="object-cover"
                />
              </div>
            ) : null}
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-brown">
                Renungan
              </p>
              <h2 className="mt-3 font-display text-3xl leading-tight md:text-4xl">
                {devotional.title}
              </h2>
              {devotional.excerpt ? (
                <p className="mt-4 max-w-xl text-base leading-7 text-brand-darkbrown/85">
                  {devotional.excerpt}
                </p>
              ) : null}
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button asChild>
                  <Link href={`/renungan/${devotional.slug}`}>
                    Baca renungan
                  </Link>
                </Button>
                <Link
                  href="/renungan"
                  className="text-sm font-medium underline underline-offset-4"
                >
                  Semua renungan
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="bg-surface">
        <div className="container-page py-14 md:py-20">
          <SectionHeading
            eyebrow="Galeri"
            title="Dokumentasi Kegiatan"
            href="/galeri"
            linkLabel="Semua foto"
          />
          {gallery.data.length > 0 ? (
            <div className="mt-8">
              <GalleryGrid images={gallery.data} />
            </div>
          ) : (
            <div className="mt-8">
              <EmptyState title="Belum ada foto." />
            </div>
          )}
        </div>
      </section>

      <section className="border-y border-border bg-surface-muted">
        <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              Lokasi & Kontak
            </p>
            <h2 className="mt-3 font-display text-3xl leading-tight text-text md:text-4xl">
              Kami siap menyambut Anda
            </h2>
            <div className="mt-6 space-y-2 text-sm leading-6 text-text-muted">
              {settings.address ? <p>{settings.address}</p> : null}
              {settings.phone ? (
                <p>
                  <a
                    href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`}
                    className="text-text underline-offset-4 hover:underline"
                  >
                    {settings.phone}
                  </a>
                </p>
              ) : null}
              {settings.email ? (
                <p>
                  <a
                    href={`mailto:${settings.email}`}
                    className="text-text underline-offset-4 hover:underline"
                  >
                    {settings.email}
                  </a>
                </p>
              ) : null}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/kontak">Hubungi Kami</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/kontak/lokasi">Lihat lokasi</Link>
              </Button>
            </div>
          </div>
          <div className="rounded-card border border-border bg-surface p-6 shadow-card">
            <p className="font-display text-2xl text-text">
              {settings.churchName}
            </p>
            <p className="mt-3 text-sm leading-6 text-text-muted">
              {settings.footerAbout ??
                "Jemaat yang bersekutu, melayani, dan bersaksi bersama."}
            </p>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-text-muted">Alamat</dt>
                <dd className="mt-1 font-medium text-text">
                  {settings.address ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Telepon</dt>
                <dd className="mt-1 font-medium text-text">
                  {settings.phone ?? "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {faqs.length > 0 ? (
        <section className="bg-surface">
          <div className="container-page py-14 md:py-20">
            <SectionHeading
              eyebrow="Pertanyaan Umum"
              title="Hal yang sering ditanyakan"
              href="/faq"
              linkLabel="Lihat semua FAQ"
            />
            <div className="mt-8 max-w-3xl">
              <FaqAccordion items={faqs} groupName="faq-home" />
            </div>
          </div>
        </section>
      ) : null}

      <section className="bg-accent text-accent-foreground">
        <div className="container-page flex flex-col items-start gap-6 py-12 md:flex-row md:items-center md:justify-between md:py-14">
          <div>
            <h2 className="font-display text-3xl leading-tight md:text-4xl">
              Ada pertanyaan atau ingin terhubung dengan jemaat?
            </h2>
            <p className="mt-2 text-sm text-accent-foreground/85">
              Sekretariat jemaat siap membantu Anda.
            </p>
          </div>
          <Button asChild variant="secondary" className="shrink-0">
            <Link href="/kontak">Hubungi Sekretariat</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

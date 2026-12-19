import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventRegistrationForm } from "@/components/public/event-registration-form";
import { formatDate, formatDateRange } from "@/lib/format";
import { readPublicEvent } from "@/modules/events/service";

const CATEGORY_LABEL: Record<string, string> = {
  IBADAH: "Ibadah",
  PELAYANAN: "Pelayanan",
  PENDIDIKAN: "Pendidikan",
  SOSIAL: "Sosial",
  LAINNYA: "Lainnya",
};

const REGISTRATION_STATUS: Record<
  string,
  { label: string; hint: string }
> = {
  OPEN: {
    label: "Pendaftaran dibuka",
    hint: "Lengkapi formulir di bawah untuk mendaftar.",
  },
  SCHEDULED: {
    label: "Pendaftaran belum dibuka",
    hint: "Pendaftaran akan dibuka sesuai jadwal yang diumumkan.",
  },
  FULL: {
    label: "Kuota penuh",
    hint: "Kuota peserta sudah terpenuhi.",
  },
  CLOSED: {
    label: "Pendaftaran ditutup",
    hint: "Pendaftaran untuk kegiatan ini sudah ditutup.",
  },
};

async function EventDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await readPublicEvent(slug);

  if (!event) {
    notFound();
  }

  const firstDate = event.schedules[0]?.scheduleDate ?? null;
  const lastDate = event.schedules.at(-1)?.scheduleDate ?? null;

  return (
    <>
      <section className="bg-surface">
        <div className="container-page max-w-4xl py-8 md:py-12">
          <nav aria-label="Breadcrumb" className="text-sm text-text-muted">
            <Link
              href="/kegiatan"
              className="underline-offset-4 hover:text-text hover:underline"
            >
              Kegiatan
            </Link>
            <span aria-hidden="true" className="mx-2">
              /
            </span>
            <span aria-current="page" className="text-text">
              {event.title}
            </span>
          </nav>

          {event.coverImageUrl ? (
            <div className="relative mt-6 aspect-video overflow-hidden rounded-card bg-surface-muted">
              <Image
                src={event.coverImageUrl}
                alt=""
                fill
                sizes="(min-width: 896px) 896px, 100vw"
                priority
                className="object-cover"
              />
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
              {CATEGORY_LABEL[event.category] ?? event.category}
            </span>
            <span className="text-sm text-text-muted">
              {formatDateRange(firstDate, lastDate)}
            </span>
          </div>
          <h1 className="mt-3 text-balance font-display text-4xl leading-tight text-text md:text-5xl">
            {event.title}
          </h1>
          {event.description ? (
            <p className="mt-4 whitespace-pre-line text-base leading-7 text-text-muted">
              {event.description}
            </p>
          ) : null}
        </div>
      </section>

      <section className="border-t border-border bg-surface-muted">
        <div className="container-page grid max-w-5xl gap-8 py-10 md:py-14 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <h2 className="font-display text-2xl text-text">Jadwal kegiatan</h2>
            {event.schedules.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {event.schedules.map((schedule, index) => (
                  <li
                    key={`${schedule.scheduleDate}-${schedule.startTime}-${index}`}
                    className="rounded-card border border-border bg-surface p-4"
                  >
                    <p className="font-medium text-text">{schedule.title}</p>
                    <p className="mt-1 text-sm text-text-muted">
                      {formatDate(schedule.scheduleDate)} ·{" "}
                      {schedule.startTime}
                      {schedule.endTime ? `–${schedule.endTime}` : ""} WIB
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      {schedule.location}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-text-muted">
                Jadwal sesi akan segera diumumkan.
              </p>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-card border border-border bg-surface p-5 shadow-card">
              <h2 className="font-display text-2xl text-text">Pendaftaran</h2>
              {event.registration ? (
                <>
                  <p className="mt-3 text-sm font-medium text-text">
                    {REGISTRATION_STATUS[event.registration.status]?.label ??
                      event.registration.status}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-text-muted">
                    {REGISTRATION_STATUS[event.registration.status]?.hint}
                  </p>
                  <p className="mt-3 text-sm text-text-muted">
                    {event.registration.quota === null
                      ? "Kuota tidak dibatasi"
                      : `Sisa kuota ${event.registration.remainingQuota ?? 0} dari ${event.registration.quota}`}
                  </p>
                  {event.registration.status === "OPEN" ? (
                    <div className="mt-5 border-t border-border pt-5">
                      <EventRegistrationForm slug={event.slug} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="mt-4 inline-flex h-10 w-full cursor-not-allowed items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground opacity-50"
                    >
                      Daftar Sekarang
                    </button>
                  )}
                </>
              ) : (
                <p className="mt-3 text-sm leading-6 text-text-muted">
                  Kegiatan ini tidak memerlukan pendaftaran.
                </p>
              )}
            </div>

            <div className="rounded-card border border-border bg-surface p-5">
              <h2 className="text-sm font-semibold text-text">Kontak panitia</h2>
              <p className="mt-2 text-sm text-text-muted">
                {event.contact.name}
              </p>
              {event.contact.phone ? (
                <p className="mt-1 text-sm text-text-muted">
                  {event.contact.phone}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export default function EventDetailPage({
  params,
}: PageProps<"/kegiatan/[slug]">) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="container-page max-w-4xl py-12">
          <div className="aspect-video animate-pulse rounded-card bg-surface-muted" />
          <div className="mt-6 h-10 w-2/3 animate-pulse rounded bg-surface-muted" />
        </div>
      }
    >
      <EventDetailContent params={params} />
    </Suspense>
  );
}

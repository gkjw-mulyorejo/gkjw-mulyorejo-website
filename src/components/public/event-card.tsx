import Image from "next/image";
import Link from "next/link";
import { formatDateRange } from "@/lib/format";

export type PublicEventCardItem = {
  slug: string;
  title: string;
  category: string;
  summary: string | null;
  coverImageUrl: string | null;
  firstScheduleDate: string | null;
  lastScheduleDate: string | null;
  registrationStatus: string;
  remainingQuota: number | null;
};

const REGISTRATION_LABEL: Record<string, string> = {
  OPEN: "Pendaftaran dibuka",
  SCHEDULED: "Pendaftaran belum dibuka",
  FULL: "Kuota penuh",
  CLOSED: "Pendaftaran ditutup",
};

export function EventCard({ item }: { item: PublicEventCardItem }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <Link
        href={`/kegiatan/${item.slug}`}
        className="flex h-full flex-col focus-visible:outline-none"
      >
        <div className="relative aspect-video overflow-hidden bg-surface-muted">
          {item.coverImageUrl ? (
            <Image
              src={item.coverImageUrl}
              alt=""
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-4 text-center text-sm text-text-muted">
              {item.category}
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
              {item.category}
            </span>
            <span className="rounded-badge border border-border px-2 py-1 text-text-muted">
              {REGISTRATION_LABEL[item.registrationStatus] ??
                item.registrationStatus}
            </span>
          </div>
          <h3 className="mt-3 line-clamp-2 text-lg font-semibold leading-7 text-text group-hover:text-accent">
            {item.title}
          </h3>
          <p className="mt-2 text-sm font-medium text-text-muted">
            {formatDateRange(item.firstScheduleDate, item.lastScheduleDate)}
          </p>
          {item.summary ? (
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-text-muted">
              {item.summary}
            </p>
          ) : null}
          <span className="mt-auto pt-4 text-sm font-medium text-accent">
            Lihat detail
          </span>
        </div>
      </Link>
    </article>
  );
}

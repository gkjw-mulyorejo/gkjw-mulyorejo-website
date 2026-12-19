import Link from "next/link";
import { EmptyState } from "@/components/public/empty-state";
import { EventCard } from "@/components/public/event-card";
import { Pagination } from "@/components/public/pagination";
import { readPublicEvents } from "@/modules/events/service";
import { EVENT_CATEGORIES } from "@/modules/events/schemas";

type SearchParams = Record<string, string | string[] | undefined>;

const CATEGORY_LABEL: Record<string, string> = {
  IBADAH: "Ibadah",
  PELAYANAN: "Pelayanan",
  PENDIDIKAN: "Pendidikan",
  SOSIAL: "Sosial",
  LAINNYA: "Lainnya",
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export async function EventResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const rawCategory = first(params.category);
  const category = EVENT_CATEGORIES.includes(
    rawCategory as (typeof EVENT_CATEGORIES)[number],
  )
    ? (rawCategory as (typeof EVENT_CATEGORIES)[number])
    : undefined;
  const rawMonth = first(params.month);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth)
    ? rawMonth
    : undefined;
  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const hasFilter = Boolean(category || month);

  const result = await readPublicEvents({
    category,
    month,
    page,
    limit: 12,
  });

  return (
    <>
      <form
        action="/kegiatan"
        method="get"
        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 sm:flex-row sm:items-end"
      >
        <div className="space-y-1.5 sm:w-56">
          <label
            htmlFor="event-category"
            className="text-xs font-medium text-text-muted"
          >
            Kategori
          </label>
          <select
            id="event-category"
            name="category"
            defaultValue={category ?? ""}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text focus-visible:border-accent"
          >
            <option value="">Semua kategori</option>
            {EVENT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABEL[value] ?? value}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:w-52">
          <label
            htmlFor="event-month"
            className="text-xs font-medium text-text-muted"
          >
            Bulan
          </label>
          <input
            id="event-month"
            name="month"
            type="month"
            defaultValue={month ?? ""}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text focus-visible:border-accent"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
          >
            Terapkan
          </button>
          {hasFilter ? (
            <Link
              href="/kegiatan"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
            >
              Reset
            </Link>
          ) : null}
        </div>
      </form>

      <div className="mt-8">
        {result.data.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {result.data.map((item) => (
              <EventCard key={item.slug} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={
              hasFilter
                ? "Tidak ada kegiatan yang cocok."
                : "Belum ada kegiatan yang dipublikasikan."
            }
            action={
              hasFilter ? (
                <Link
                  href="/kegiatan"
                  className="text-sm font-medium text-accent underline-offset-4 hover:underline"
                >
                  Reset filter
                </Link>
              ) : undefined
            }
          />
        )}
      </div>

      <Pagination
        page={result.meta.page}
        totalPages={result.meta.totalPages}
        total={result.meta.total}
        limit={result.meta.limit}
        basePath="/kegiatan"
        query={{ category: category ?? "", month: month ?? "" }}
      />
    </>
  );
}

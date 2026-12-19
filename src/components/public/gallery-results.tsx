import Link from "next/link";
import { EmptyState } from "@/components/public/empty-state";
import { GalleryGrid } from "@/components/public/gallery-grid";
import { Pagination } from "@/components/public/pagination";
import { readPublicGallery } from "@/modules/gallery/service";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export async function GalleryResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const search = first(params.search).slice(0, 100);
  const dateFrom = DATE_PATTERN.test(first(params.dateFrom))
    ? first(params.dateFrom)
    : "";
  const dateTo = DATE_PATTERN.test(first(params.dateTo))
    ? first(params.dateTo)
    : "";
  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const hasFilter = Boolean(search || dateFrom || dateTo);

  let result: Awaited<ReturnType<typeof readPublicGallery>> | null = null;
  try {
    result = await readPublicGallery({
      search: search || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page,
      limit: 12,
    });
  } catch {
    result = null;
  }

  return (
    <>
      <form
        action="/galeri"
        method="get"
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto] sm:items-end"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="gallery-search"
            className="text-xs font-medium text-text-muted"
          >
            Pencarian
          </label>
          <input
            id="gallery-search"
            name="search"
            type="search"
            defaultValue={search}
            placeholder="Cari dokumentasi..."
            maxLength={100}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted/80 focus-visible:border-accent"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="gallery-from"
            className="text-xs font-medium text-text-muted"
          >
            Tanggal dari
          </label>
          <input
            id="gallery-from"
            name="dateFrom"
            type="date"
            defaultValue={dateFrom}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text focus-visible:border-accent"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="gallery-to"
            className="text-xs font-medium text-text-muted"
          >
            Tanggal sampai
          </label>
          <input
            id="gallery-to"
            name="dateTo"
            type="date"
            defaultValue={dateTo}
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
              href="/galeri"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
            >
              Reset
            </Link>
          ) : null}
        </div>
      </form>

      <div className="mt-8">
        {result && result.data.length > 0 ? (
          <GalleryGrid images={result.data} />
        ) : (
          <EmptyState
            title={
              hasFilter
                ? "Tidak ada foto yang cocok."
                : "Belum ada foto."
            }
            action={
              hasFilter ? (
                <Link
                  href="/galeri"
                  className="text-sm font-medium text-accent underline-offset-4 hover:underline"
                >
                  Reset filter
                </Link>
              ) : undefined
            }
          />
        )}
      </div>

      {result ? (
        <Pagination
          page={result.meta.page}
          totalPages={result.meta.totalPages}
          total={result.meta.total}
          limit={result.meta.limit}
          basePath="/galeri"
          query={{ search, dateFrom, dateTo }}
        />
      ) : null}
    </>
  );
}

export function GallerySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4"
    >
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          key={index}
          className="aspect-square animate-pulse rounded-card bg-surface-muted"
        />
      ))}
    </div>
  );
}

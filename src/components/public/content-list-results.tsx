import Link from "next/link";
import { ContentCard } from "@/components/public/content-card";
import { EmptyState } from "@/components/public/empty-state";
import { Pagination } from "@/components/public/pagination";
import { readPublicContentList } from "@/modules/content/service";
import type { ContentPublicQuery } from "@/modules/content/schemas";

type SearchParams = Record<string, string | string[] | undefined>;

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function parseSearch(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw ? raw.trim().slice(0, 100) : "";
}

export async function ContentListResults({
  type,
  basePath,
  searchParams,
  emptyTitle,
  searchPlaceholder,
}: {
  type: NonNullable<ContentPublicQuery["type"]>;
  basePath: string;
  searchParams: Promise<SearchParams>;
  emptyTitle: string;
  searchPlaceholder: string;
}) {
  const params = await searchParams;
  const search = parseSearch(params.search);
  const page = parsePage(params.page);

  const result = await readPublicContentList({
    type,
    search: search || undefined,
    page,
    limit: 9,
  });

  return (
    <>
      <form
        action={basePath}
        method="get"
        role="search"
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor={`search-${type}`} className="sr-only">
          Cari
        </label>
        <input
          id={`search-${type}`}
          name="search"
          type="search"
          defaultValue={search}
          placeholder={searchPlaceholder}
          maxLength={100}
          className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted/80 focus-visible:border-accent sm:max-w-sm"
        />
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
        >
          Cari
        </button>
        {search ? (
          <Link
            href={basePath}
            className="inline-flex h-10 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
          >
            Reset
          </Link>
        ) : null}
      </form>

      <div className="mt-8">
        {result.data.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {result.data.map((item) => (
              <ContentCard
                key={item.slug}
                item={item}
                hrefBase={basePath}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={search ? "Tidak ada konten yang cocok." : emptyTitle}
            action={
              search ? (
                <Link
                  href={basePath}
                  className="text-sm font-medium text-accent underline-offset-4 hover:underline"
                >
                  Reset pencarian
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
        basePath={basePath}
        query={{ search }}
      />
    </>
  );
}

export function ContentListSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          key={index}
          className="h-80 animate-pulse rounded-card border border-border bg-surface-muted"
        />
      ))}
    </div>
  );
}

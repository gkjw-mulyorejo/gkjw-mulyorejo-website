import Link from "next/link";
import { cn } from "@/lib/utils";

type QueryValue = string | number | undefined | null;

function buildHref(
  basePath: string,
  query: Record<string, QueryValue>,
  page: number,
): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }

  if (page > 1) {
    params.set("page", String(page));
  } else {
    params.delete("page");
  }

  const search = params.toString();
  return search ? `${basePath}?${search}` : basePath;
}

export function Pagination({
  page,
  totalPages,
  total,
  limit,
  basePath,
  query = {},
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  basePath: string;
  query?: Record<string, QueryValue>;
}) {
  if (total === 0) return null;

  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="mt-10 flex flex-col gap-4 border-t border-border pt-6 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
      <p>
        Menampilkan {from}–{to} dari {total}
      </p>
      {totalPages > 1 ? (
        <nav aria-label="Navigasi halaman" className="flex items-center gap-2">
          {page > 1 ? (
            <Link
              href={buildHref(basePath, query, page - 1)}
              className="rounded-control border border-border bg-surface px-3 py-2 font-medium text-text hover:bg-surface-muted"
            >
              Sebelumnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="rounded-control border border-border px-3 py-2 opacity-50"
            >
              Sebelumnya
            </span>
          )}
          <span className="px-2">
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              href={buildHref(basePath, query, page + 1)}
              className={cn(
                "rounded-control border border-border bg-surface px-3 py-2 font-medium text-text hover:bg-surface-muted",
              )}
            >
              Berikutnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="rounded-control border border-border px-3 py-2 opacity-50"
            >
              Berikutnya
            </span>
          )}
        </nav>
      ) : null}
    </div>
  );
}

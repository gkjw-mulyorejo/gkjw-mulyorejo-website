import Link from "next/link";
import { EmptyState } from "@/components/public/empty-state";
import { Pagination } from "@/components/public/pagination";
import { formatBytes, formatDate } from "@/lib/format";
import { readPublicDocuments } from "@/modules/documents/service";
import {
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
} from "@/modules/documents/schemas";
import { DOCUMENT_MIME_EXTENSIONS } from "@/modules/documents/schemas";

type SearchParams = Record<string, string | string[] | undefined>;

const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  ADMINISTRASI: "Administrasi",
  KEUANGAN: "Keuangan",
  HUKUM: "Hukum",
  NOTULEN: "Notulen",
  KEBIJAKAN: "Kebijakan",
  LAINNYA: "Lainnya",
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export async function DocumentResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const search = first(params.search).slice(0, 100);
  const tag = first(params.tag).slice(0, 30);
  const rawCategory = first(params.category);
  const category = DOCUMENT_CATEGORIES.includes(rawCategory as DocumentCategory)
    ? (rawCategory as DocumentCategory)
    : undefined;
  const yearRaw = Number(first(params.year));
  const year =
    Number.isInteger(yearRaw) && yearRaw >= 1900 && yearRaw <= 2100
      ? yearRaw
      : undefined;
  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const hasFilter = Boolean(search || tag || category || year);

  const result = await readPublicDocuments({
    category,
    search: search || undefined,
    tag: tag || undefined,
    year,
    page,
    limit: 12,
  });

  return (
    <>
      <form
        action="/dokumen"
        method="get"
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_0.7fr_1fr_auto] lg:items-end"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="doc-search"
            className="text-xs font-medium text-text-muted"
          >
            Pencarian
          </label>
          <input
            id="doc-search"
            name="search"
            type="search"
            defaultValue={search}
            placeholder="Cari judul atau nomor..."
            maxLength={100}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted/80 focus-visible:border-accent"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="doc-category"
            className="text-xs font-medium text-text-muted"
          >
            Kategori
          </label>
          <select
            id="doc-category"
            name="category"
            defaultValue={category ?? ""}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text focus-visible:border-accent"
          >
            <option value="">Semua kategori</option>
            {DOCUMENT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="doc-year"
            className="text-xs font-medium text-text-muted"
          >
            Tahun
          </label>
          <input
            id="doc-year"
            name="year"
            type="number"
            min={1900}
            max={2100}
            defaultValue={year ?? ""}
            className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text focus-visible:border-accent"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="doc-tag"
            className="text-xs font-medium text-text-muted"
          >
            Tag
          </label>
          <input
            id="doc-tag"
            name="tag"
            defaultValue={tag}
            maxLength={30}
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
              href="/dokumen"
              className="inline-flex h-10 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
            >
              Reset
            </Link>
          ) : null}
        </div>
      </form>

      <p className="mt-4 text-xs text-text-muted">
        Dokumen diunduh apa adanya. Pastikan sumber tepercaya.
      </p>

      <div className="mt-6">
        {result.data.length > 0 ? (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {result.data.map((document) => (
              <li
                key={document.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
                      {CATEGORY_LABEL[document.category]}
                    </span>
                    {document.documentNumber ? (
                      <span className="font-mono">{document.documentNumber}</span>
                    ) : null}
                    <time dateTime={document.documentDate}>
                      {formatDate(document.documentDate)}
                    </time>
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-text">
                    <Link
                      href={`/dokumen/${document.id}`}
                      className="underline-offset-4 hover:text-accent hover:underline"
                    >
                      {document.title}
                    </Link>
                  </h2>
                  {document.description ? (
                    <p className="mt-1 line-clamp-2 text-sm text-text-muted">
                      {document.description}
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-text-muted">
                    {document.version.mimeType ===
                    "application/pdf"
                      ? "PDF"
                      : DOCUMENT_MIME_EXTENSIONS[
                          document.version.mimeType as keyof typeof DOCUMENT_MIME_EXTENSIONS
                        ]?.toUpperCase() ?? "Berkas"}
                    {document.version.sizeBytes !== null
                      ? ` · ${formatBytes(document.version.sizeBytes)}`
                      : ""}{" "}
                    · Versi {document.version.versionNumber}
                  </p>
                </div>
                <a
                  href={document.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Unduh ${document.title}`}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
                >
                  Unduh
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={
              hasFilter
                ? "Tidak ada dokumen yang cocok."
                : "Belum ada dokumen."
            }
            action={
              hasFilter ? (
                <Link
                  href="/dokumen"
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
        basePath="/dokumen"
        query={{
          search,
          category: category ?? "",
          year: year ?? "",
          tag,
        }}
      />
    </>
  );
}

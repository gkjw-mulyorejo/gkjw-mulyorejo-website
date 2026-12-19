import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatBytes, formatDate } from "@/lib/format";
import { readPublicDocument } from "@/modules/documents/service";
import { DOCUMENT_MIME_EXTENSIONS } from "@/modules/documents/schemas";

const CATEGORY_LABEL: Record<string, string> = {
  ADMINISTRASI: "Administrasi",
  KEUANGAN: "Keuangan",
  HUKUM: "Hukum",
  NOTULEN: "Notulen",
  KEBIJAKAN: "Kebijakan",
  LAINNYA: "Lainnya",
};

async function DocumentDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const document = await readPublicDocument(id);

  if (!document) {
    notFound();
  }

  const typeLabel =
    document.version.mimeType === "application/pdf"
      ? "PDF"
      : DOCUMENT_MIME_EXTENSIONS[
          document.version.mimeType as keyof typeof DOCUMENT_MIME_EXTENSIONS
        ]?.toUpperCase() ?? "Berkas";

  return (
    <section className="bg-surface">
      <div className="container-page max-w-3xl py-10 md:py-14">
        <nav aria-label="Breadcrumb" className="text-sm text-text-muted">
          <Link
            href="/dokumen"
            className="underline-offset-4 hover:text-text hover:underline"
          >
            Dokumen
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span aria-current="page" className="text-text">
            {document.title}
          </span>
        </nav>

        <div className="mt-6 rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
            <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
              {CATEGORY_LABEL[document.category] ?? document.category}
            </span>
            {document.documentNumber ? (
              <span className="font-mono">{document.documentNumber}</span>
            ) : null}
            <time dateTime={document.documentDate}>
              {formatDate(document.documentDate)}
            </time>
          </div>
          <h1 className="mt-3 font-display text-3xl leading-tight text-text md:text-4xl">
            {document.title}
          </h1>
          {document.description ? (
            <p className="mt-4 text-base leading-7 text-text-muted">
              {document.description}
            </p>
          ) : null}

          {document.tags.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tag">
              {document.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-badge border border-border px-2 py-1 text-xs text-text-muted"
                >
                  #{tag}
                </li>
              ))}
            </ul>
          ) : null}

          <dl className="mt-6 grid gap-4 border-t border-border pt-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-muted">Versi</dt>
              <dd className="mt-1 font-medium text-text">
                Versi {document.version.versionNumber}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">Format dan ukuran</dt>
              <dd className="mt-1 font-medium text-text">
                {typeLabel}
                {document.version.sizeBytes !== null
                  ? ` · ${formatBytes(document.version.sizeBytes)}`
                  : ""}
              </dd>
            </div>
          </dl>

          <a
            href={document.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex h-10 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
          >
            Unduh Dokumen
          </a>
          <p className="mt-3 text-xs text-text-muted">
            Dokumen diunduh apa adanya. Pastikan sumber tepercaya.
          </p>
        </div>
      </div>
    </section>
  );
}

export default function DocumentDetailPage({
  params,
}: PageProps<"/dokumen/[id]">) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="container-page max-w-3xl py-12">
          <div className="h-64 animate-pulse rounded-card bg-surface-muted" />
        </div>
      }
    >
      <DocumentDetailContent params={params} />
    </Suspense>
  );
}

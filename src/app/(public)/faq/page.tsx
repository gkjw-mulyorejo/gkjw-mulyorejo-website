import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/public/empty-state";
import { FaqAccordion } from "@/components/public/faq-accordion";
import { PageHero } from "@/components/public/page-hero";
import { Pagination } from "@/components/public/pagination";
import { stripHtml } from "@/lib/format";
import { readPublicFaqs } from "@/modules/faq/service";

export const metadata = {
  title: "Pertanyaan Umum",
  description: "Pertanyaan umum seputar pelayanan GKJW Jemaat Mulyorejo.",
};

async function FaqResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawSearch = Array.isArray(params.search)
    ? params.search[0]
    : params.search;
  const search = rawSearch?.trim().slice(0, 100) ?? "";
  const pageRaw = Number(
    Array.isArray(params.page) ? params.page[0] : params.page,
  );
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  const result = await readPublicFaqs({
    search: search || undefined,
    page,
    limit: 20,
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: result.data.flatMap((group) =>
      group.items.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: stripHtml(item.answerHtml),
        },
      })),
    ),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <form
        action="/faq"
        method="get"
        role="search"
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label htmlFor="faq-search" className="sr-only">
          Cari pertanyaan
        </label>
        <input
          id="faq-search"
          name="search"
          type="search"
          defaultValue={search}
          placeholder="Cari pertanyaan..."
          maxLength={100}
          className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-text-muted/80 focus-visible:border-accent sm:max-w-md"
        />
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
        >
          Cari
        </button>
        {search ? (
          <Link
            href="/faq"
            className="inline-flex h-10 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
          >
            Hapus
          </Link>
        ) : null}
      </form>

      <div className="mt-8 space-y-10">
        {result.data.length > 0 ? (
          result.data.map((group) => (
            <section
              key={group.category.slug}
              aria-labelledby={`faq-cat-${group.category.slug}`}
            >
              <h2
                id={`faq-cat-${group.category.slug}`}
                className="font-display text-2xl text-text"
              >
                {group.category.name}{" "}
                <span className="font-sans text-base text-text-muted">
                  ({group.items.length})
                </span>
              </h2>
              <div className="mt-4 max-w-3xl">
                <FaqAccordion
                  items={group.items}
                  groupName={`faq-${group.category.slug}`}
                />
              </div>
            </section>
          ))
        ) : (
          <EmptyState
            title={
              search
                ? "Tidak ada FAQ yang cocok."
                : "Belum ada FAQ."
            }
            action={
              search ? (
                <Link
                  href="/faq"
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
        basePath="/faq"
        query={{ search }}
      />
    </>
  );
}

export default function FaqPage({ searchParams }: PageProps<"/faq">) {
  return (
    <>
      <PageHero
        eyebrow="FAQ"
        title="Pertanyaan Umum"
        description="Jawaban atas pertanyaan yang sering diajukan seputar jemaat dan pelayanan."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div aria-hidden="true" className="max-w-3xl space-y-4">
                <div className="h-10 w-full animate-pulse rounded-control bg-surface-muted" />
                <div className="h-14 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-14 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-14 animate-pulse rounded-card bg-surface-muted" />
              </div>
            }
          >
            <FaqResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

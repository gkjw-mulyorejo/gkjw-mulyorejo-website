import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentCard } from "@/components/public/content-card";
import { SectionHeading } from "@/components/public/section-heading";
import { ShareButtons } from "@/components/public/share-buttons";
import { formatDate } from "@/lib/format";
import { readPublicContentBySlug, readPublicContentList } from "@/modules/content/service";
import type { ContentPublicQuery } from "@/modules/content/schemas";

export async function ContentDetail({
  params,
  type,
  basePath,
  backLabel,
}: {
  params: Promise<{ slug: string }>;
  type: NonNullable<ContentPublicQuery["type"]>;
  basePath: string;
  backLabel: string;
}) {
  const { slug } = await params;
  const result = await readPublicContentBySlug(slug);

  if (result.state === "missing") {
    notFound();
  }

  if (result.state === "archived") {
    return (
      <section className="container-page py-16 md:py-24">
        <div className="mx-auto max-w-xl rounded-card border border-border bg-surface-muted p-8 text-center">
          <h1 className="font-display text-3xl text-text">
            Konten ini sudah tidak tersedia.
          </h1>
          <Link
            href={basePath}
            className="mt-5 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            Kembali ke {backLabel}
          </Link>
        </div>
      </section>
    );
  }

  const content = result.detail;
  const related =
    type === "PAGE"
      ? null
      : await readPublicContentList({ type, page: 1, limit: 4 });

  const extraMedia = content.media.filter((item) => !item.isCover);

  return (
    <>
      <section className="bg-surface">
        <div className="container-page max-w-3xl py-10 md:py-14">
          <nav aria-label="Breadcrumb" className="text-sm text-text-muted">
            <Link
              href={basePath}
              className="underline-offset-4 hover:text-text hover:underline"
            >
              {backLabel}
            </Link>
            <span aria-hidden="true" className="mx-2">
              /
            </span>
            <span aria-current="page" className="text-text">
              {content.title}
            </span>
          </nav>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
            <span className="rounded-badge bg-surface-muted px-2 py-1 text-xs font-medium text-accent">
              {content.category.name}
            </span>
            {content.publishedAt ? (
              <time dateTime={content.publishedAt}>
                {formatDate(content.publishedAt)}
              </time>
            ) : null}
          </div>
          <h1 className="mt-4 text-balance font-display text-4xl leading-tight text-text md:text-5xl">
            {content.title}
          </h1>
          {content.excerpt ? (
            <p className="mt-4 text-lg leading-8 text-text-muted">
              {content.excerpt}
            </p>
          ) : null}
        </div>
      </section>

      <article className="bg-surface">
        <div className="container-page max-w-3xl pb-12 md:pb-16">
          {content.cover ? (
            <div className="relative aspect-video overflow-hidden rounded-card bg-surface-muted">
              <Image
                src={content.cover.url}
                alt={content.cover.altText}
                fill
                sizes="(min-width: 768px) 720px, 100vw"
                priority
                className="object-cover"
              />
            </div>
          ) : null}

          <div
            className="prose-public mt-8"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />

          {content.tags.length > 0 ? (
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tag">
              {content.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-badge border border-border px-2 py-1 text-xs text-text-muted"
                >
                  #{tag}
                </li>
              ))}
            </ul>
          ) : null}

          {extraMedia.length > 0 ? (
            <div className="mt-10">
              <h2 className="font-display text-2xl text-text">Galeri media</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {extraMedia.map((media, index) => (
                  <figure
                    key={`${media.url}-${index}`}
                    className="overflow-hidden rounded-card border border-border bg-surface-muted"
                  >
                    <div className="relative aspect-video">
                      <Image
                        src={media.url}
                        alt={media.altText}
                        fill
                        sizes="(min-width: 640px) 360px, 100vw"
                        className="object-cover"
                      />
                    </div>
                    {media.caption ? (
                      <figcaption className="p-3 text-xs text-text-muted">
                        {media.caption}
                      </figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            </div>
          ) : null}

          {content.event ? (
            <div className="mt-10 rounded-card border border-border bg-surface-muted p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Kegiatan terkait
              </p>
              <p className="mt-2 font-medium text-text">{content.event.title}</p>
              {content.event.startAt ? (
                <p className="mt-1 text-sm text-text-muted">
                  {formatDate(content.event.startAt)}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-10 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <ShareButtons title={content.title} />
            <Link
              href={basePath}
              className="text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Kembali ke {backLabel}
            </Link>
          </div>
        </div>
      </article>

      {related && related.data.length > 1 ? (
        <section className="border-t border-border bg-surface-muted">
          <div className="container-page py-12 md:py-16">
            <SectionHeading title={`${backLabel} lainnya`} href={basePath} />
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {related.data
                .filter((item) => item.slug !== content.slug)
                .slice(0, 3)
                .map((item) => (
                  <ContentCard key={item.slug} item={item} hrefBase={basePath} />
                ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

export function ContentDetailSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="container-page max-w-3xl py-12 md:py-16"
    >
      <div className="h-4 w-32 animate-pulse rounded bg-surface-muted" />
      <div className="mt-6 h-12 w-4/5 animate-pulse rounded bg-surface-muted" />
      <div className="mt-6 aspect-video animate-pulse rounded-card bg-surface-muted" />
      <div className="mt-6 space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-surface-muted" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-surface-muted" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-surface-muted" />
      </div>
    </div>
  );
}

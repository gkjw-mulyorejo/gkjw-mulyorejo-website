import Image from "next/image";
import Link from "next/link";
import { formatDate } from "@/lib/format";

export type PublicContentCardItem = {
  slug: string;
  title: string;
  excerpt: string | null;
  category: { name: string; slug: string };
  cover: { url: string; altText: string } | null;
  publishedAt: string | null;
};

export function ContentCard({
  item,
  hrefBase,
}: {
  item: PublicContentCardItem;
  hrefBase: string;
}) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <Link
        href={`${hrefBase}/${item.slug}`}
        className="flex h-full flex-col focus-visible:outline-none"
      >
        <div className="relative aspect-video overflow-hidden bg-surface-muted">
          {item.cover ? (
            <Image
              src={item.cover.url}
              alt={item.cover.altText}
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-4 text-center text-sm text-text-muted">
              {item.category.name}
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
            <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
              {item.category.name}
            </span>
            {item.publishedAt ? (
              <time dateTime={item.publishedAt}>
                {formatDate(item.publishedAt)}
              </time>
            ) : null}
          </div>
          <h3 className="mt-3 line-clamp-2 text-lg font-semibold leading-7 text-text group-hover:text-accent">
            {item.title}
          </h3>
          {item.excerpt ? (
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-text-muted">
              {item.excerpt}
            </p>
          ) : null}
          <span className="mt-auto pt-4 text-sm font-medium text-accent">
            Baca selengkapnya
          </span>
        </div>
      </Link>
    </article>
  );
}

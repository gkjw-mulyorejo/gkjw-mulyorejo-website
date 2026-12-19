import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GalleryGrid } from "@/components/public/gallery-grid";
import { ShareButtons } from "@/components/public/share-buttons";
import { formatDate } from "@/lib/format";
import {
  readPublicGallery,
  readPublicGalleryDetail,
} from "@/modules/gallery/service";

async function GalleryDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await readPublicGalleryDetail(slug);

  if (!detail) {
    notFound();
  }

  const other = await readPublicGallery({ page: 1, limit: 5 });
  const related = other.data.filter((item) => item.slug !== detail.slug).slice(0, 4);

  return (
    <section className="bg-surface">
      <div className="container-page max-w-4xl py-8 md:py-12">
        <nav aria-label="Breadcrumb" className="text-sm text-text-muted">
          <Link
            href="/galeri"
            className="underline-offset-4 hover:text-text hover:underline"
          >
            Galeri
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span aria-current="page" className="text-text">
            {detail.title}
          </span>
        </nav>

        <div className="relative mx-auto mt-6 aspect-square w-full max-w-[900px] overflow-hidden rounded-card bg-surface-muted">
          <Image
            src={detail.image.detail}
            alt={detail.altText}
            fill
            sizes="(min-width: 900px) 900px, 100vw"
            priority
            className="object-cover"
          />
        </div>

        <div className="mt-6">
          <p className="text-sm text-text-muted">
            <time dateTime={detail.documentationDate}>
              {formatDate(detail.documentationDate)}
            </time>
          </p>
          <h1 className="mt-2 font-display text-3xl leading-tight text-text md:text-4xl">
            {detail.title}
          </h1>
          {detail.description ? (
            <p className="mt-3 max-w-2xl text-base leading-7 text-text-muted">
              {detail.description}
            </p>
          ) : null}
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <ShareButtons title={detail.title} />
            <Link
              href="/galeri"
              className="text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Lihat semua galeri
            </Link>
          </div>
        </div>

        {related.length > 0 ? (
          <div className="mt-12 border-t border-border pt-8">
            <h2 className="font-display text-2xl text-text">Foto lain</h2>
            <div className="mt-4">
              <GalleryGrid images={related} priorityCount={0} />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export default function GalleryDetailPage({
  params,
}: PageProps<"/galeri/[slug]">) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="container-page max-w-4xl py-12">
          <div className="mx-auto aspect-square w-full max-w-[900px] animate-pulse rounded-card bg-surface-muted" />
          <div className="mt-6 h-8 w-2/3 animate-pulse rounded bg-surface-muted" />
        </div>
      }
    >
      <GalleryDetailContent params={params} />
    </Suspense>
  );
}

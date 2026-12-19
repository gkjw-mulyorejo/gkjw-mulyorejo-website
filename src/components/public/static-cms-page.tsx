import Image from "next/image";
import { EmptyState } from "@/components/public/empty-state";
import { PageHero } from "@/components/public/page-hero";
import { ShareButtons } from "@/components/public/share-buttons";
import { readPublicContentBySlug } from "@/modules/content/service";

export async function StaticCmsPage({
  slug,
  title,
  description,
  showHero = true,
}: {
  slug: string;
  title: string;
  description?: string;
  showHero?: boolean;
}) {
  const result = await readPublicContentBySlug(slug);

  if (result.state !== "ok") {
    return (
      <>
        <PageHero eyebrow="Tentang" title={title} description={description} />
        <section className="container-page py-14 md:py-20">
          <EmptyState
            title="Konten belum tersedia."
            description="Halaman ini akan segera dilengkapi oleh pengurus jemaat."
          />
        </section>
      </>
    );
  }

  const content = result.detail;

  return (
    <>
      {showHero ? (
        <PageHero eyebrow="Tentang" title={content.title} />
      ) : null}
      <section className="bg-surface">
        <div className="container-page max-w-3xl py-12 md:py-16">
          {content.cover ? (
            <div className="relative mb-8 aspect-video overflow-hidden rounded-card bg-surface-muted">
              <Image
                src={content.cover.url}
                alt={content.cover.altText}
                fill
                sizes="(min-width: 768px) 720px, 100vw"
                className="object-cover"
                priority
              />
            </div>
          ) : null}
          {showHero ? null : (
            <h1 className="mb-6 font-display text-4xl leading-tight text-text">
              {content.title}
            </h1>
          )}
          <div
            className="prose-public"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
          <div className="mt-8 border-t border-border pt-6">
            <ShareButtons title={content.title} />
          </div>
        </div>
      </section>
    </>
  );
}

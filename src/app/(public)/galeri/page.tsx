import { Suspense } from "react";
import { GalleryResults, GallerySkeleton } from "@/components/public/gallery-results";
import { PageHero } from "@/components/public/page-hero";

export const metadata = {
  title: "Galeri",
  description: "Dokumentasi kegiatan dan pelayanan GKJW Jemaat Mulyorejo.",
};

export default function GalleryPage({ searchParams }: PageProps<"/galeri">) {
  return (
    <>
      <PageHero
        eyebrow="Dokumentasi"
        title="Galeri"
        description="Dokumentasi kegiatan, ibadah, dan pelayanan jemaat."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div aria-hidden="true" className="space-y-8">
                <div className="h-28 animate-pulse rounded-card bg-surface-muted" />
                <GallerySkeleton />
              </div>
            }
          >
            <GalleryResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

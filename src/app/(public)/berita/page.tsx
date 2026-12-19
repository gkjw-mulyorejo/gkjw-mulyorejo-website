import { Suspense } from "react";
import {
  ContentListResults,
  ContentListSkeleton,
} from "@/components/public/content-list-results";
import { PageHero } from "@/components/public/page-hero";

export const metadata = {
  title: "Berita",
  description: "Berita terbaru GKJW Jemaat Mulyorejo.",
};

export default function NewsPage({
  searchParams,
}: PageProps<"/berita">) {
  return (
    <>
      <PageHero
        eyebrow="Kabar jemaat"
        title="Berita"
        description="Kabar terbaru seputar ibadah, pelayanan, dan kegiatan jemaat."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div className="mt-8">
                <ContentListSkeleton />
              </div>
            }
          >
            <ContentListResults
              type="NEWS"
              basePath="/berita"
              searchParams={searchParams}
              emptyTitle="Belum ada berita."
              searchPlaceholder="Cari berita..."
            />
          </Suspense>
        </div>
      </section>
    </>
  );
}

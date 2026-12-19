import { Suspense } from "react";
import {
  ContentListResults,
  ContentListSkeleton,
} from "@/components/public/content-list-results";
import { PageHero } from "@/components/public/page-hero";

export const metadata = {
  title: "Renungan",
  description: "Renungan firman Tuhan GKJW Jemaat Mulyorejo.",
};

export default function DevotionalPage({
  searchParams,
}: PageProps<"/renungan">) {
  return (
    <>
      <PageHero
        eyebrow="Renungan"
        title="Renungan"
        description="Bacaan dan refleksi iman untuk menemani perjalanan iman jemaat."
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
              type="DEVOTIONAL"
              basePath="/renungan"
              searchParams={searchParams}
              emptyTitle="Belum ada renungan."
              searchPlaceholder="Cari renungan..."
            />
          </Suspense>
        </div>
      </section>
    </>
  );
}

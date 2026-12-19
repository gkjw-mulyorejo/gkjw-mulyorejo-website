import { Suspense } from "react";
import { DocumentResults } from "@/components/public/document-results";
import { PageHero } from "@/components/public/page-hero";

export const metadata = {
  title: "Dokumen",
  description: "Dokumen publik GKJW Jemaat Mulyorejo.",
};

export default function DocumentsPage({ searchParams }: PageProps<"/dokumen">) {
  return (
    <>
      <PageHero
        eyebrow="Publikasi"
        title="Dokumen"
        description="Dokumen dan publikasi resmi yang dapat diakses jemaat."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div aria-hidden="true" className="space-y-4">
                <div className="h-28 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-20 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-20 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-20 animate-pulse rounded-card bg-surface-muted" />
              </div>
            }
          >
            <DocumentResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

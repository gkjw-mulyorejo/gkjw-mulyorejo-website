import { Suspense } from "react";
import { EventResults } from "@/components/public/event-results";
import { PageHero } from "@/components/public/page-hero";

export const metadata = {
  title: "Kegiatan Jemaat",
  description: "Agenda dan kegiatan GKJW Jemaat Mulyorejo.",
};

export default function EventsPage({ searchParams }: PageProps<"/kegiatan">) {
  return (
    <>
      <PageHero
        eyebrow="Agenda"
        title="Kegiatan Jemaat"
        description="Agenda dan kegiatan yang akan datang di GKJW Jemaat Mulyorejo."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div aria-hidden="true" className="space-y-8">
                <div className="h-28 animate-pulse rounded-card bg-surface-muted" />
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-80 animate-pulse rounded-card bg-surface-muted"
                    />
                  ))}
                </div>
              </div>
            }
          >
            <EventResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

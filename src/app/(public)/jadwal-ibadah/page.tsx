import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/public/empty-state";
import { PageHero } from "@/components/public/page-hero";
import { WorshipScheduleList } from "@/components/public/worship-schedule-list";
import { readPublicWorshipSchedules } from "@/modules/worship/service";

export const metadata = {
  title: "Jadwal Ibadah",
  description: "Jadwal ibadah GKJW Jemaat Mulyorejo.",
};

const CATEGORY_FILTERS = [
  { code: "", label: "Semua" },
  { code: "IBADAH_MINGGU", label: "Ibadah Minggu" },
  { code: "IBADAH_PEMUDA", label: "Ibadah Pemuda" },
  { code: "IBADAH_ANAK", label: "Ibadah Anak" },
  { code: "IBADAH_KELUARGA", label: "Ibadah Keluarga" },
];

async function WorshipResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawCategory =
    (Array.isArray(params.category) ? params.category[0] : params.category) ??
    "";
  const categoryCode = CATEGORY_FILTERS.some(
    (item) => item.code === rawCategory && item.code !== "",
  )
    ? rawCategory
    : undefined;

  const schedules = await readPublicWorshipSchedules({
    categoryCode,
    limit: 50,
  });

  return (
    <>
      <nav
        aria-label="Filter kategori ibadah"
        className="flex flex-wrap gap-2"
      >
        {CATEGORY_FILTERS.map((filter) => {
          const active = (categoryCode ?? "") === filter.code;
          const href = filter.code
            ? `/jadwal-ibadah?category=${filter.code}`
            : "/jadwal-ibadah";

          return (
            <Link
              key={filter.label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "rounded-control bg-accent px-3 py-2 text-sm font-medium text-accent-foreground"
                  : "rounded-control border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-muted"
              }
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-8">
        {schedules.length > 0 ? (
          <WorshipScheduleList schedules={schedules} />
        ) : (
          <EmptyState title="Belum ada jadwal ibadah yang dipublikasikan." />
        )}
      </div>
    </>
  );
}

export default function WorshipPage({
  searchParams,
}: PageProps<"/jadwal-ibadah">) {
  return (
    <>
      <PageHero
        eyebrow="Ibadah"
        title="Jadwal Ibadah"
        description="Jadwal ibadah jemaat untuk 30 hari ke depan."
      />
      <section className="bg-surface">
        <div className="container-page py-10 md:py-14">
          <Suspense
            fallback={
              <div aria-hidden="true" className="space-y-4">
                <div className="h-10 w-full max-w-xl animate-pulse rounded-control bg-surface-muted" />
                <div className="h-32 animate-pulse rounded-card bg-surface-muted" />
                <div className="h-32 animate-pulse rounded-card bg-surface-muted" />
              </div>
            }
          >
            <WorshipResults searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}

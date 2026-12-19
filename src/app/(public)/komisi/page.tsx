import { EmptyState } from "@/components/public/empty-state";
import { PageHero } from "@/components/public/page-hero";
import { readPublicMinistries } from "@/modules/ministries/service";

export const metadata = {
  title: "Komisi & Pelayanan",
  description: "Komisi dan kelompok pelayanan GKJW Jemaat Mulyorejo.",
};

export default async function MinistriesPage() {
  const ministries = await readPublicMinistries();

  return (
    <>
      <PageHero
        eyebrow="Pelayanan"
        title="Komisi & Pelayanan"
        description="Komisi dan kelompok pelayanan jemaat."
      />
      <section className="bg-surface">
        <div className="container-page py-12 md:py-16">
          {ministries.length === 0 ? (
            <EmptyState title="Belum ada komisi yang dipublikasikan." />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {ministries.map((ministry) => (
                <article
                  key={ministry.id}
                  className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-accent">
                    {ministry.category}
                  </p>
                  <h2 className="mt-2 text-lg font-semibold text-text">
                    {ministry.name}
                  </h2>
                  {ministry.description ? (
                    <p className="mt-2 text-sm leading-6 text-text-muted">
                      {ministry.description}
                    </p>
                  ) : null}
                  <p className="mt-4 text-xs text-text-muted">
                    {ministry.activeMemberCount} anggota aktif
                  </p>
                  {ministry.leaders.length > 0 ? (
                    <dl className="mt-4 space-y-1 border-t border-border pt-4 text-sm">
                      {ministry.leaders.slice(0, 3).map((leader, index) => (
                        <div
                          key={`${leader.position}-${leader.fullName}-${index}`}
                          className="flex flex-wrap gap-x-2"
                        >
                          <dt className="text-text-muted">
                            {leader.position}:
                          </dt>
                          <dd className="font-medium text-text">
                            {leader.fullName}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

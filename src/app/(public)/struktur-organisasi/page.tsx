import Image from "next/image";
import { EmptyState } from "@/components/public/empty-state";
import { PageHero } from "@/components/public/page-hero";
import { readPublicOrganization } from "@/modules/organization/service";

export const metadata = {
  title: "Struktur Organisasi",
  description: "Struktur organisasi GKJW Jemaat Mulyorejo.",
};

const PASTOR_TYPE_LABEL: Record<string, string> = {
  PENDPT_JEMAAT: "Pendeta Jemaat",
  PENDETA_JEMAAT: "Pendeta Jemaat",
  PENDETA_PEMBANTU: "Pendeta Pembantu",
  PENDETA_TAMU: "Pendeta Tamu",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function OrganizationPage() {
  const organization = await readPublicOrganization();

  return (
    <>
      <PageHero
        eyebrow="Tentang"
        title="Struktur Organisasi"
        description={
          organization
            ? `Periode ${organization.period.name}`
            : "Struktur pelayanan jemaat."
        }
      />
      <section className="bg-surface">
        <div className="container-page py-12 md:py-16">
          {!organization ? (
            <EmptyState title="Struktur organisasi belum tersedia." />
          ) : (
            <>
              {organization.positions.length === 0 ? (
                <EmptyState title="Belum ada penugasan pada periode ini." />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {organization.positions.map((position) => (
                    <article
                      key={position.name}
                      className="rounded-card border border-border bg-surface p-5 shadow-card"
                    >
                      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                        {position.name}
                      </h2>
                      <ul className="mt-4 space-y-3">
                        {position.holders.map((holder, index) => (
                          <li
                            key={`${holder.fullName}-${index}`}
                            className="flex items-center gap-3"
                          >
                            {holder.photoUrl ? (
                              <Image
                                src={holder.photoUrl}
                                alt=""
                                width={48}
                                height={48}
                                className="size-12 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-cream text-sm font-semibold text-brand-darkbrown"
                              >
                                {initials(holder.fullName)}
                              </span>
                            )}
                            <span className="text-sm font-medium text-text">
                              {holder.fullName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}

              {organization.pastors.length > 0 ? (
                <div className="mt-12">
                  <h2 className="font-display text-3xl text-text">Pendeta</h2>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {organization.pastors.map((pastor, index) => (
                      <li
                        key={`${pastor.pastorName}-${index}`}
                        className="rounded-card border border-border bg-surface-muted p-4"
                      >
                        <p className="font-medium text-text">
                          {pastor.pastorName}
                        </p>
                        <p className="mt-1 text-sm text-text-muted">
                          {PASTOR_TYPE_LABEL[pastor.type] ?? pastor.type}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </div>
      </section>
    </>
  );
}

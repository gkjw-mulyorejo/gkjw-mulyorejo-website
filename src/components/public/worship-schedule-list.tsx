import {
  formatDate,
  formatDayNumber,
  formatMonthShort,
} from "@/lib/format";

export type PublicWorshipSchedule = {
  serviceDate: string;
  startTime: string;
  endTime: string;
  category: string;
  location: string;
  theme: string;
  officers: Array<{ role: string; name: string; origin: string | null }>;
};

const ROLE_LABEL: Record<string, string> = {
  PENGKHOTBAH: "Pengkhotbah",
  LITURGI: "Liturgi",
  DOA: "Doa",
  PEMBACAAN_ALKITAB: "Pembacaan Alkitab",
  PUJIAN: "Pujian",
  MULTIMEDIA: "Multimedia",
  USHER: "Usher",
  LAINNYA: "Petugas",
};

export function officerRoleLabel(role: string): string {
  return ROLE_LABEL[role] ?? "Petugas";
}

export function WorshipScheduleList({
  schedules,
}: {
  schedules: PublicWorshipSchedule[];
}) {
  return (
    <div className="space-y-4">
      {schedules.map((schedule) => {
        const mainOfficers = schedule.officers.filter((officer) =>
          ["PENGKHOTBAH", "LITURGI"].includes(officer.role),
        );

        return (
          <article
            key={`${schedule.serviceDate}-${schedule.startTime}-${schedule.category}`}
            className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
              <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-card bg-brand-cream text-brand-darkbrown">
                <span className="font-display text-3xl leading-none">
                  {formatDayNumber(schedule.serviceDate)}
                </span>
                <span className="mt-1 text-xs font-semibold uppercase tracking-wide">
                  {formatMonthShort(schedule.serviceDate)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                  <span className="rounded-badge bg-surface-muted px-2 py-1 font-medium text-accent">
                    {schedule.category}
                  </span>
                  <time dateTime={schedule.serviceDate}>
                    {formatDate(schedule.serviceDate)}
                  </time>
                  <span>
                    {schedule.startTime}
                    {schedule.endTime ? `–${schedule.endTime}` : ""} WIB
                  </span>
                </div>
                <h3 className="mt-2 font-display text-2xl leading-tight text-text">
                  {schedule.theme}
                </h3>
                <p className="mt-2 text-sm text-text-muted">
                  {schedule.location}
                </p>
                {mainOfficers.length > 0 ? (
                  <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {mainOfficers.map((officer, index) => (
                      <div
                        key={`${officer.role}-${officer.name}-${index}`}
                        className="flex gap-2"
                      >
                        <dt className="text-text-muted">
                          {officerRoleLabel(officer.role)}:
                        </dt>
                        <dd className="font-medium text-text">{officer.name}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {schedule.officers.length > 2 ? (
                  <details className="group mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-accent underline-offset-4 hover:underline">
                      Lihat semua petugas
                    </summary>
                    <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      {schedule.officers.map((officer, index) => (
                        <li
                          key={`${officer.role}-${officer.name}-${index}`}
                          className="rounded-control bg-surface-muted px-3 py-2"
                        >
                          <span className="text-text-muted">
                            {officerRoleLabel(officer.role)}:
                          </span>{" "}
                          <span className="font-medium text-text">
                            {officer.name}
                          </span>
                          {officer.origin ? (
                            <span className="block text-xs text-text-muted">
                              {officer.origin}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

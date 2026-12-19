import type { Metadata } from "next";
import { requireCmsPageSession } from "@/lib/auth/page-session";
import { listSessions } from "@/modules/auth/service";
import { PageHeader } from "@/components/cms/page-header";
import { SessionsList } from "@/modules/auth/presentation/components/sessions-list";

export const metadata: Metadata = {
  title: "Sesi Aktif",
};

export const instant = false;

export default async function ProfileSessionsPage() {
  const session = await requireCmsPageSession();
  const sessions = await listSessions(session);

  return (
    <div>
      <PageHeader
        title="Sesi Aktif"
        description="Perangkat yang sedang masuk ke akun Anda. Cabut sesi yang tidak dikenal."
      />
      <SessionsList sessions={sessions} />
    </div>
  );
}

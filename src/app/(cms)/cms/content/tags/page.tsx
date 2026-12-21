import type { Metadata } from "next";
import { hasPermission, requireCmsPermission } from "@/lib/auth/page-session";
import { listContentTags } from "@/modules/content/service";
import { PageHeader } from "@/components/cms/page-header";
import { TagManager } from "@/modules/content/presentation/components/tag-manager";

export const metadata: Metadata = {
  title: "Tag Konten",
};

export const instant = false;

export default async function ContentTagsPage() {
  const session = await requireCmsPermission("content.read");
  const result = await listContentTags(session, { page: 1, limit: 100 });

  return (
    <div>
      <PageHeader
        title="Tag Konten"
        description="Label bebas untuk membantu pengunjung menemukan konten terkait."
        breadcrumbs={[
          { label: "Dashboard", href: "/cms/dashboard" },
          { label: "Konten", href: "/cms/content" },
        ]}
      />
      <TagManager
        tags={result.data}
        canManage={hasPermission(session, "content.update")}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { requireCmsPermission, hasPermission } from "@/lib/auth/page-session";
import { loadEditorOptions } from "@/modules/content/presentation/editor-options";
import { PageHeader } from "@/components/cms/page-header";
import { ContentEditor } from "@/modules/content/presentation/components/content-editor";

export const metadata: Metadata = {
  title: "Tambah Konten",
};

export const instant = false;

export default async function NewContentPage() {
  const session = await requireCmsPermission("content.create");
  const options = await loadEditorOptions(session);

  return (
    <div>
      <PageHeader
        title="Tambah Konten"
        description="Buat berita, pengumuman, renungan, atau halaman baru."
        breadcrumbs={[
          { label: "Dashboard", href: "/cms/dashboard" },
          { label: "Konten", href: "/cms/content" },
        ]}
      />
      <ContentEditor
        mode="create"
        initial={null}
        categories={options.categories}
        tags={options.tags}
        events={options.events}
        canPublish={hasPermission(session, "content.publish")}
        canArchive={hasPermission(session, "content.archive")}
        canCreateMedia={hasPermission(session, "content.create")}
      />
    </div>
  );
}

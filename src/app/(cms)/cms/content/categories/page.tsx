import type { Metadata } from "next";
import { hasPermission, requireCmsPermission } from "@/lib/auth/page-session";
import { listContentCategories } from "@/modules/content/service";
import { PageHeader } from "@/components/cms/page-header";
import { CategoryManager } from "@/modules/content/presentation/components/category-manager";

export const metadata: Metadata = {
  title: "Kategori Konten",
};

export const instant = false;

export default async function ContentCategoriesPage() {
  const session = await requireCmsPermission("content.read");
  const result = await listContentCategories(session, { page: 1, limit: 100 });

  return (
    <div>
      <PageHeader
        title="Kategori Konten"
        description="Kelompokkan konten untuk navigasi dan filter di website."
        breadcrumbs={[
          { label: "Dashboard", href: "/cms/dashboard" },
          { label: "Konten", href: "/cms/content" },
        ]}
      />
      <CategoryManager
        categories={result.data}
        canManage={hasPermission(session, "content.update")}
      />
    </div>
  );
}

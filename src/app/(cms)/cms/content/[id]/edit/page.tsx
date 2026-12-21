import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/errors";
import { hasPermission, requireCmsPermission } from "@/lib/auth/page-session";
import { getContent } from "@/modules/content/service";
import { PageHeader } from "@/components/cms/page-header";
import { ContentEditor } from "@/modules/content/presentation/components/content-editor";
import type { EditorContent } from "@/modules/content/presentation/editor-types";
import { isUuid } from "@/lib/utils";
import { loadEditorOptions } from "@/modules/content/presentation/editor-options";

export const metadata: Metadata = {
  title: "Ubah Konten",
};

export const instant = false;

export default async function EditContentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireCmsPermission("content.update");
  const { id } = await params;

  if (!isUuid(id)) {
    notFound();
  }

  let content;

  try {
    content = await getContent(session, id);
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 404) {
      notFound();
    }
    throw caught;
  }

  const options = await loadEditorOptions(session);
  const initial: EditorContent = {
    id: content.id,
    type: content.type,
    status: content.status,
    title: content.title,
    slug: content.slug,
    excerpt: content.excerpt,
    body: content.body,
    categoryId: content.category.id,
    tagIds: content.tags.map((tag) => tag.id),
    eventId: content.event?.id ?? null,
    isFeatured: content.isFeatured,
    metaTitle: content.seo.metaTitle,
    metaDescription: content.seo.metaDescription,
    ogTitle: content.seo.ogTitle,
    ogDescription: content.seo.ogDescription,
    ogImageUrl: content.seo.ogImageUrl,
    updatedAt: content.updatedAt,
    media: content.media.map((media) => ({
      id: media.id,
      isCover: media.isCover,
      url: media.url,
      altText: media.altText,
      caption: media.caption,
      sortOrder: media.sortOrder,
      width: media.width,
      height: media.height,
    })),
  };

  return (
    <div>
      <PageHeader
        title="Ubah Konten"
        description={content.title}
        breadcrumbs={[
          { label: "Dashboard", href: "/cms/dashboard" },
          { label: "Konten", href: "/cms/content" },
        ]}
      />
      <ContentEditor
        mode="edit"
        initial={initial}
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

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/errors";
import { hasPermission, requireCmsPermission } from "@/lib/auth/page-session";
import {
  getContent,
  listContentRevisions,
} from "@/modules/content/service";
import {
  ContentStatusBadge,
  ContentTypeBadge,
} from "@/modules/content/presentation/components/badges";
import { PreviewDialogButton } from "@/modules/content/presentation/components/preview-dialog-button";
import { RevisionPanel } from "@/modules/content/presentation/components/revision-panel";
import { PageHeader } from "@/components/cms/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Detail Konten",
};

export const instant = false;

export default async function ContentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireCmsPermission("content.read");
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

  const revisions = await listContentRevisions(session, id, {
    page: 1,
    limit: 20,
  });
  const canUpdate = hasPermission(session, "content.update");
  const canPublish = hasPermission(session, "content.publish");
  const canArchive = hasPermission(session, "content.archive");
  const editable =
    canUpdate &&
    content.status !== "ARCHIVED" &&
    (content.status !== "PUBLISHED" || canPublish);

  return (
    <div>
      <PageHeader
        title={content.title}
        description={content.slug}
        breadcrumbs={[
          { label: "Dashboard", href: "/cms/dashboard" },
          { label: "Konten", href: "/cms/content" },
        ]}
        actions={
          <>
            <PreviewDialogButton contentId={content.id} />
            {editable ? (
              <Button asChild size="sm">
                <Link href={`/cms/content/${content.id}/edit`}>Ubah</Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <ContentTypeBadge type={content.type} />
        <ContentStatusBadge status={content.status} />
        <span className="text-sm text-text-muted">{content.category.name}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <div className="rounded-card border border-border bg-surface p-6">
            {content.excerpt ? (
              <p className="mb-4 text-sm leading-6 text-text-muted">
                {content.excerpt}
              </p>
            ) : null}
            {content.cover ? (
              <div className="relative mb-6 aspect-video overflow-hidden rounded-card border border-border bg-surface-muted">
                <Image
                  src={content.cover.url}
                  alt={content.cover.altText}
                  fill
                  sizes="(min-width: 1024px) 720px, 100vw"
                  className="object-cover"
                />
              </div>
            ) : null}
            <div
              className="prose-public max-w-none"
              dangerouslySetInnerHTML={{ __html: content.html }}
            />
          </div>

          <div>
            <h2 className="mb-3 text-xl font-semibold text-text">
              Riwayat Revisi
            </h2>
            <RevisionPanel
              contentId={content.id}
              revisions={revisions.data}
              expectedUpdatedAt={content.updatedAt}
              contentStatus={content.status}
              canRestore={canArchive}
            />
          </div>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informasi</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0 text-sm">
              <dl className="space-y-2">
                <div>
                  <dt className="text-text-muted">Penulis</dt>
                  <dd>{content.createdBy?.fullName ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Dibuat</dt>
                  <dd className="tabular-nums">
                    {formatDateTime(content.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Diperbarui</dt>
                  <dd className="tabular-nums">
                    {formatDateTime(content.updatedAt)}
                    {content.updatedBy
                      ? ` oleh ${content.updatedBy.fullName}`
                      : ""}
                  </dd>
                </div>
                {content.publishedAt ? (
                  <div>
                    <dt className="text-text-muted">Terbit</dt>
                    <dd className="tabular-nums">
                      {formatDateTime(content.publishedAt)}
                      {content.publishedBy
                        ? ` oleh ${content.publishedBy.fullName}`
                        : ""}
                    </dd>
                  </div>
                ) : null}
                {content.scheduledAt ? (
                  <div>
                    <dt className="text-text-muted">Jadwal terbit</dt>
                    <dd className="tabular-nums">
                      {formatDateTime(content.scheduledAt)}
                    </dd>
                  </div>
                ) : null}
                {content.archivedAt ? (
                  <div>
                    <dt className="text-text-muted">Diarsipkan</dt>
                    <dd className="tabular-nums">
                      {formatDateTime(content.archivedAt)}
                    </dd>
                    {content.archiveReason ? (
                      <dd className="mt-1 text-text-muted">
                        Alasan: {content.archiveReason}
                      </dd>
                    ) : null}
                  </div>
                ) : null}
                <div>
                  <dt className="text-text-muted">Unggulan</dt>
                  <dd>{content.isFeatured ? "Ya" : "Tidak"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Tag</dt>
                  <dd>
                    {content.tags.length > 0
                      ? content.tags.map((tag) => tag.name).join(", ")
                      : "—"}
                  </dd>
                </div>
                {content.event ? (
                  <div>
                    <dt className="text-text-muted">Event terkait</dt>
                    <dd>{content.event.title}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-text-muted">Revisi</dt>
                  <dd className="tabular-nums">#{content.revisionNumber}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">SEO</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-0 text-sm">
              <dl className="space-y-2">
                <div>
                  <dt className="text-text-muted">Meta title</dt>
                  <dd>{content.seo.metaTitle ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Meta description</dt>
                  <dd>{content.seo.metaDescription ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">OG title</dt>
                  <dd>{content.seo.ogTitle ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">OG description</dt>
                  <dd>{content.seo.ogDescription ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">OG image</dt>
                  <dd className="break-all">
                    {content.seo.ogImageUrl ?? "—"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

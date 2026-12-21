"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/cms/confirm-dialog";
import { Dialog } from "@/components/cms/dialog";
import { formatDateTime } from "@/lib/format";
import {
  CONTENT_REVISION_ACTION_LABELS,
  CONTENT_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  type ContentRevisionActionKey,
  type ContentStatusKey,
  type ContentTypeKey,
} from "../labels";

export type RevisionSummary = {
  id: string;
  revisionNumber: number;
  action: ContentRevisionActionKey;
  changedBy: { id: string; fullName: string } | null;
  createdAt: string;
};

type Snapshot = {
  type: ContentTypeKey;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  status: ContentStatusKey;
};

type RevisionDetail = RevisionSummary & { snapshot: Snapshot };

export function RevisionPanel({
  contentId,
  revisions,
  expectedUpdatedAt,
  contentStatus,
  canRestore,
}: {
  contentId: string;
  revisions: RevisionSummary[];
  expectedUpdatedAt: string;
  contentStatus: ContentStatusKey;
  canRestore: boolean;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<RevisionDetail | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function openRevision(revisionId: string) {
    setLoadingId(revisionId);
    setError(null);

    try {
      const result = await apiFetch<RevisionDetail>(
        `/api/v1/content/${contentId}/revisions/${revisionId}`,
      );
      setDetail(result.data);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal memuat revisi. Coba lagi.",
      );
    } finally {
      setLoadingId(null);
    }
  }

  async function handleRestore() {
    if (!detail || pending) {
      return;
    }

    setPending(true);

    try {
      await apiFetch(
        `/api/v1/content/${contentId}/revisions/${detail.id}/restore`,
        { method: "POST", body: { expectedUpdatedAt } },
      );
      setConfirmOpen(false);
      setDetail(null);
      router.refresh();
    } catch (caught) {
      setConfirmOpen(false);
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal memulihkan revisi. Coba lagi.",
      );
    } finally {
      setPending(false);
    }
  }

  const restoreAllowed = canRestore && contentStatus !== "ARCHIVED";

  return (
    <div className="space-y-4">
      {error ? <Alert variant="danger">{error}</Alert> : null}

      {revisions.length === 0 ? (
        <p className="rounded-card border border-border bg-surface p-6 text-sm text-text-muted">
          Belum ada riwayat revisi.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
          {revisions.map((revision, index) => (
            <li
              key={revision.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-text">
                    Revisi #{revision.revisionNumber}
                  </span>
                  {index === 0 ? <Badge variant="success">Aktif</Badge> : null}
                  <Badge variant="neutral">
                    {CONTENT_REVISION_ACTION_LABELS[revision.action]}
                  </Badge>
                </div>
                <p className="text-text-muted">
                  {revision.changedBy?.fullName ?? "Sistem"} ·{" "}
                  {formatDateTime(revision.createdAt)}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => openRevision(revision.id)}
                disabled={loadingId === revision.id}
              >
                {loadingId === revision.id ? "Memuat…" : "Lihat"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={detail !== null}
        title={
          detail
            ? `Revisi #${detail.revisionNumber} — ${CONTENT_REVISION_ACTION_LABELS[detail.action]}`
            : "Revisi"
        }
        description={
          detail
            ? `${detail.changedBy?.fullName ?? "Sistem"} · ${formatDateTime(detail.createdAt)}`
            : undefined
        }
        busy={pending}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-text-muted">Judul</dt>
                <dd className="font-medium text-text">{detail.snapshot.title}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Slug</dt>
                <dd className="text-text">{detail.snapshot.slug}</dd>
              </div>
              <div>
                <dt className="text-text-muted">Tipe</dt>
                <dd className="text-text">
                  {CONTENT_TYPE_LABELS[detail.snapshot.type]}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Status saat disimpan</dt>
                <dd className="text-text">
                  {CONTENT_STATUS_LABELS[detail.snapshot.status]}
                </dd>
              </div>
            </dl>
            {detail.snapshot.excerpt ? (
              <div>
                <p className="text-text-muted">Ringkasan</p>
                <p className="mt-1 text-text">{detail.snapshot.excerpt}</p>
              </div>
            ) : null}
            <div>
              <p className="text-text-muted">Isi</p>
              <pre className="mt-1 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-control border border-border bg-surface-muted p-3 text-xs leading-5 text-text">
                {detail.snapshot.body}
              </pre>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDetail(null)}
                disabled={pending}
              >
                Tutup
              </Button>
              {restoreAllowed ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setConfirmOpen(true)}
                  disabled={pending}
                >
                  Pulihkan
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Pulihkan revisi ini?"
        description="Buat revisi baru dari versi ini. Konten saat ini akan diganti dengan isi revisi tersebut."
        confirmLabel="Pulihkan revisi"
        pending={pending}
        onConfirm={handleRestore}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

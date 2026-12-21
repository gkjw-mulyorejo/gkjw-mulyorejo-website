"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/cms/confirm-dialog";
import { Dialog } from "@/components/cms/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EditorMedia } from "../editor-types";

export function ContentMediaPanel({
  contentId,
  media,
  canUpload,
  canManage,
}: {
  contentId: string;
  media: EditorMedia[];
  canUpload: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const fid = (value: string) => `${uid}-${value}`;
  const fileRef = useRef<HTMLInputElement>(null);
  const [altText, setAltText] = useState("");
  const [caption, setCaption] = useState("");
  const [isCover, setIsCover] = useState(false);
  const [containsChild, setContainsChild] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [editing, setEditing] = useState<EditorMedia | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editSortOrder, setEditSortOrder] = useState("0");
  const [editError, setEditError] = useState<string | null>(null);
  const [editPending, setEditPending] = useState(false);

  const [deleting, setDeleting] = useState<EditorMedia | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (uploading) {
      return;
    }

    setUploadError(null);
    const file = fileRef.current?.files?.[0];

    if (!file) {
      setUploadError("Pilih berkas gambar terlebih dahulu.");
      return;
    }

    if (containsChild && !consentConfirmed) {
      setUploadError(
        "Persetujuan orang tua/wali wajib dikonfirmasi untuk gambar yang menampilkan anak-anak.",
      );
      return;
    }

    const form = new FormData();
    form.append("file", file);
    form.append("altText", altText.trim());
    form.append("caption", caption.trim());
    form.append("isCover", String(isCover));
    form.append("containsChild", String(containsChild));
    form.append("consentConfirmed", String(consentConfirmed));

    setUploading(true);

    try {
      await apiFetch(`/api/v1/content/${contentId}/media`, {
        method: "POST",
        body: form,
      });
      setAltText("");
      setCaption("");
      setIsCover(false);
      setContainsChild(false);
      setConsentConfirmed(false);
      if (fileRef.current) {
        fileRef.current.value = "";
      }
      router.refresh();
    } catch (caught) {
      setUploadError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal mengunggah gambar. Coba lagi.",
      );
    } finally {
      setUploading(false);
    }
  }

  function openEdit(item: EditorMedia) {
    setEditing(item);
    setEditAlt(item.altText);
    setEditCaption(item.caption ?? "");
    setEditSortOrder(String(item.sortOrder));
    setEditError(null);
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing || editPending) {
      return;
    }

    setEditPending(true);
    setEditError(null);

    try {
      await apiFetch(
        `/api/v1/content/${contentId}/media/${editing.id}`,
        {
          method: "PATCH",
          body: {
            altText: editAlt.trim(),
            caption: editCaption.trim() || null,
            sortOrder: Number(editSortOrder) || 0,
          },
        },
      );
      setEditing(null);
      router.refresh();
    } catch (caught) {
      setEditError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal menyimpan media. Coba lagi.",
      );
    } finally {
      setEditPending(false);
    }
  }

  async function handleSetCover(mediaId: string) {
    if (actionId) {
      return;
    }

    setActionId(mediaId);
    setUploadError(null);

    try {
      await apiFetch(
        `/api/v1/content/${contentId}/media/${mediaId}/cover`,
        { method: "POST" },
      );
      router.refresh();
    } catch (caught) {
      setUploadError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal mengubah cover. Coba lagi.",
      );
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete() {
    if (!deleting || deletePending) {
      return;
    }

    setDeletePending(true);

    try {
      await apiFetch(
        `/api/v1/content/${contentId}/media/${deleting.id}`,
        { method: "DELETE" },
      );
      setDeleting(null);
      router.refresh();
    } catch (caught) {
      setDeleting(null);
      setUploadError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal menghapus media. Coba lagi.",
      );
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <div className="space-y-4">
      {uploadError ? <Alert variant="danger">{uploadError}</Alert> : null}

      {media.length === 0 ? (
        <p className="text-sm text-text-muted">
          Belum ada gambar. Cover wajib dipilih sebelum konten diterbitkan.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {media.map((item) => (
            <li
              key={item.id}
              className="overflow-hidden rounded-card border border-border bg-surface"
            >
              <div className="relative aspect-video bg-surface-muted">
                <Image
                  src={item.url}
                  alt={item.altText}
                  fill
                  sizes="(min-width: 640px) 260px, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="space-y-2 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  {item.isCover ? <Badge variant="success">Cover</Badge> : null}
                  <span className="text-xs text-text-muted">
                    Urutan {item.sortOrder}
                  </span>
                </div>
                <p className="text-text">{item.altText}</p>
                {item.caption ? (
                  <p className="text-xs text-text-muted">{item.caption}</p>
                ) : null}
                {canManage ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {!item.isCover ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleSetCover(item.id)}
                        disabled={actionId === item.id}
                      >
                        {actionId === item.id
                          ? "Memproses…"
                          : "Jadikan cover"}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(item)}
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-danger"
                      onClick={() => setDeleting(item)}
                    >
                      Hapus
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canUpload ? (
        <form
          onSubmit={handleUpload}
          noValidate
          className="space-y-3 rounded-card border border-border bg-surface-muted p-4"
        >
          <p className="text-sm font-medium text-text">Unggah Gambar</p>
          <div className="space-y-2">
            <Label htmlFor={fid("file")}>
              Berkas gambar{" "}
              <span aria-hidden="true" className="text-danger">
                *
              </span>
            </Label>
            <Input
              id={fid("file")}
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              required
            />
            <p className="text-xs text-text-muted">
              JPEG, PNG, atau WebP, maksimal 5 MB. Cover harus 16:9.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("alt")}>
              Alt text{" "}
              <span aria-hidden="true" className="text-danger">
                *
              </span>
            </Label>
            <Input
              id={fid("alt")}
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              minLength={5}
              maxLength={150}
              disabled={uploading}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("caption")}>Caption</Label>
            <Input
              id={fid("caption")}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={200}
              disabled={uploading}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={isCover}
              onChange={(event) => setIsCover(event.target.checked)}
              disabled={uploading}
            />
            Jadikan gambar cover
          </label>
          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={containsChild}
              onChange={(event) => {
                setContainsChild(event.target.checked);
                if (!event.target.checked) {
                  setConsentConfirmed(false);
                }
              }}
              disabled={uploading}
            />
            Gambar menampilkan anak-anak
          </label>
          {containsChild ? (
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(event) => setConsentConfirmed(event.target.checked)}
                disabled={uploading}
              />
              Saya memiliki persetujuan orang tua/wali
            </label>
          ) : null}
          <Button type="submit" size="sm" disabled={uploading}>
            {uploading ? "Mengunggah…" : "Unggah"}
          </Button>
        </form>
      ) : null}

      <Dialog
        open={editing !== null}
        title="Ubah Media"
        busy={editPending}
        onClose={() => setEditing(null)}
      >
        <form onSubmit={handleEdit} noValidate className="space-y-4">
          {editError ? <Alert variant="danger">{editError}</Alert> : null}
          <div className="space-y-2">
            <Label htmlFor={fid("edit-alt")}>
              Alt text{" "}
              <span aria-hidden="true" className="text-danger">
                *
              </span>
            </Label>
            <Input
              id={fid("edit-alt")}
              value={editAlt}
              onChange={(event) => setEditAlt(event.target.value)}
              minLength={5}
              maxLength={150}
              disabled={editPending}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("edit-caption")}>Caption</Label>
            <Textarea
              id={fid("edit-caption")}
              value={editCaption}
              onChange={(event) => setEditCaption(event.target.value)}
              maxLength={200}
              disabled={editPending}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("edit-order")}>Urutan</Label>
            <Input
              id={fid("edit-order")}
              type="number"
              min={0}
              max={9}
              value={editSortOrder}
              onChange={(event) => setEditSortOrder(event.target.value)}
              disabled={editPending}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditing(null)}
              disabled={editPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={editPending}>
              {editPending ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        title="Hapus gambar ini?"
        description="Gambar akan dihapus dari konten. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus gambar"
        pending={deletePending}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

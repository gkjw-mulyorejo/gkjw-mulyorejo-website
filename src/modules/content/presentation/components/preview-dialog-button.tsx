"use client";

import { useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/cms/dialog";

export function PreviewDialogButton({ contentId }: { contentId: string }) {
  const [open, setOpen] = useState(false);
  const [html, setHtml] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleOpen() {
    setOpen(true);
    setHtml(null);
    setError(null);
    setPending(true);

    try {
      const result = await apiFetch<{ html: string }>(
        `/api/v1/content/${contentId}/preview`,
      );
      setHtml(result.data.html);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal memuat pratinjau. Coba lagi.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={handleOpen}>
        Pratinjau
      </Button>
      <Dialog
        open={open}
        title="Pratinjau Konten"
        description="Versi tersimpan, dirender dengan sanitizer yang sama seperti halaman publik."
        onClose={() => setOpen(false)}
      >
        {error ? <Alert variant="danger">{error}</Alert> : null}
        {pending ? (
          <p className="text-sm text-text-muted">Memuat pratinjau…</p>
        ) : null}
        {html ? (
          <div
            aria-live="polite"
            className="prose-public max-h-[60vh] max-w-none overflow-y-auto"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : null}
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setOpen(false)}
          >
            Tutup
          </Button>
        </div>
      </Dialog>
    </>
  );
}

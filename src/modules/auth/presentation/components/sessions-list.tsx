"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/cms/confirm-dialog";
import { formatDateTime } from "@/lib/format";

export type SessionItem = {
  id: string;
  current: boolean;
  device: string;
  ipMasked: string | null;
  lastActiveAt: string;
  createdAt: string;
};

export function SessionsList({ sessions }: { sessions: SessionItem[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<SessionItem | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRevoke() {
    if (!target || pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await apiFetch<void>(`/api/v1/auth/sessions/${target.id}`, {
        method: "DELETE",
      });
      setTarget(null);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal mencabut session. Coba lagi.",
      );
      setTarget(null);
    } finally {
      setPending(false);
    }
  }

  if (sessions.length === 0) {
    return (
      <p className="rounded-card border border-border bg-surface p-6 text-sm text-text-muted">
        Tidak ada sesi aktif.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert variant="danger">{error}</Alert> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {sessions.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-text">{item.device}</p>
                <p className="mt-1 text-sm text-text-muted">
                  IP {item.ipMasked ?? "tidak diketahui"}
                </p>
              </div>
              {item.current ? <Badge variant="success">Perangkat ini</Badge> : null}
            </div>
            <p className="text-sm text-text-muted">
              Aktivitas terakhir {formatDateTime(item.lastActiveAt)}
            </p>
            {item.current ? null : (
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setTarget(item)}
                >
                  Cabut
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={target !== null}
        title="Cabut session ini?"
        description="Perangkat tersebut harus masuk kembali untuk mengakses CMS."
        confirmLabel="Cabut session"
        pending={pending}
        onConfirm={handleRevoke}
        onCancel={() => setTarget(null)}
      />
    </div>
  );
}

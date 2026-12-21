"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { slugifyContentTitle } from "@/modules/content/schemas";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/cms/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type TagItem = {
  id: string;
  name: string;
  slug: string;
  usageCount: number;
};

export function TagManager({
  tags,
  canManage,
}: {
  tags: TagItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const fid = (value: string) => `${uid}-${value}`;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openCreate() {
    setName("");
    setSlug("");
    setSlugTouched(false);
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await apiFetch("/api/v1/content/tags", {
        method: "POST",
        body: { name: name.trim(), slug: slug.trim() },
      });
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Terjadi kesalahan saat menyimpan. Coba lagi.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage ? (
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={openCreate}>
            Tambah Tag
          </Button>
        </div>
      ) : null}

      <div className="hidden overflow-hidden rounded-card border border-border bg-surface md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Jumlah Konten</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tags.map((tag) => (
              <TableRow key={tag.id}>
                <TableCell className="font-medium">{tag.name}</TableCell>
                <TableCell className="text-text-muted">{tag.slug}</TableCell>
                <TableCell className="tabular-nums">{tag.usageCount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-3 md:hidden">
        {tags.map((tag) => (
          <li
            key={tag.id}
            className="rounded-card border border-border bg-surface p-4 text-sm"
          >
            <p className="font-medium text-text">{tag.name}</p>
            <p className="text-xs text-text-muted">{tag.slug}</p>
            <p className="mt-1 text-text-muted">{tag.usageCount} konten</p>
          </li>
        ))}
      </ul>

      {tags.length === 0 ? (
        <p className="rounded-card border border-border bg-surface p-6 text-sm text-text-muted">
          Belum ada tag.
        </p>
      ) : null}

      <Dialog
        open={open}
        title="Tambah Tag"
        busy={pending}
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} method="post" noValidate className="space-y-4">
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <div className="space-y-2">
            <Label htmlFor={fid("name")}>
              Nama <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Input
              id={fid("name")}
              value={name}
              onChange={(event) => {
                const value = event.target.value;
                setName(value);
                if (!slugTouched) {
                  setSlug(slugifyContentTitle(value));
                }
              }}
              maxLength={40}
              disabled={pending}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("slug")}>
              Slug <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Input
              id={fid("slug")}
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              maxLength={40}
              disabled={pending}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

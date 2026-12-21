"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { slugifyContentTitle } from "@/modules/content/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/cms/dialog";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  contentCount: number;
  publishedCount: number;
};

type FormState = {
  name: string;
  slug: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  sortOrder: "0",
  isActive: true,
};

export function CategoryManager({
  categories,
  canManage,
}: {
  categories: CategoryItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const uid = useId();
  const fid = (value: string) => `${uid}-${value}`;
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSlugTouched(false);
    setError(null);
    setOpen(true);
  }

  function openEdit(category: CategoryItem) {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      sortOrder: String(category.sortOrder),
      isActive: category.isActive,
    });
    setSlugTouched(true);
    setError(null);
    setOpen(true);
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value };

      if (key === "name" && !slugTouched && !editingId) {
        next.slug = slugifyContentTitle(String(value));
      }

      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    const body = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      description: form.description.trim() || null,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
    };

    try {
      await apiFetch(
        editingId
          ? `/api/v1/content/categories/${editingId}`
          : "/api/v1/content/categories",
        { method: editingId ? "PATCH" : "POST", body },
      );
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
            Tambah Kategori
          </Button>
        </div>
      ) : null}

      <div className="hidden overflow-hidden rounded-card border border-border bg-surface md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Deskripsi</TableHead>
              <TableHead>Urutan</TableHead>
              <TableHead>Jumlah Konten</TableHead>
              <TableHead>Status</TableHead>
              {canManage ? <TableHead>Aksi</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="font-medium">{category.name}</TableCell>
                <TableCell className="text-text-muted">{category.slug}</TableCell>
                <TableCell>{category.description ?? "—"}</TableCell>
                <TableCell className="tabular-nums">{category.sortOrder}</TableCell>
                <TableCell className="tabular-nums">
                  {category.contentCount}
                </TableCell>
                <TableCell>
                  <Badge variant={category.isActive ? "success" : "neutral"}>
                    {category.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                {canManage ? (
                  <TableCell>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(category)}
                    >
                      Ubah
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-3 md:hidden">
        {categories.map((category) => (
          <li
            key={category.id}
            className="space-y-2 rounded-card border border-border bg-surface p-4 text-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-text">{category.name}</p>
                <p className="text-xs text-text-muted">{category.slug}</p>
              </div>
              <Badge variant={category.isActive ? "success" : "neutral"}>
                {category.isActive ? "Aktif" : "Nonaktif"}
              </Badge>
            </div>
            {category.description ? <p>{category.description}</p> : null}
            <p className="text-text-muted">
              Urutan {category.sortOrder} · {category.contentCount} konten
            </p>
            {canManage ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => openEdit(category)}
              >
                Ubah
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {categories.length === 0 ? (
        <p className="rounded-card border border-border bg-surface p-6 text-sm text-text-muted">
          Belum ada kategori.
        </p>
      ) : null}

      <Dialog
        open={open}
        title={editingId ? "Ubah Kategori" : "Tambah Kategori"}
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
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              maxLength={80}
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
              value={form.slug}
              onChange={(event) => {
                setSlugTouched(true);
                updateField("slug", event.target.value);
              }}
              maxLength={80}
              disabled={pending}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={fid("description")}>Deskripsi</Label>
            <Textarea
              id={fid("description")}
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              maxLength={200}
              disabled={pending}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={fid("sort-order")}>Urutan</Label>
              <Input
                id={fid("sort-order")}
                type="number"
                min={0}
                max={999}
                value={form.sortOrder}
                onChange={(event) => updateField("sortOrder", event.target.value)}
                disabled={pending}
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-text">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => updateField("isActive", event.target.checked)}
                disabled={pending}
              />
              Aktif
            </label>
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

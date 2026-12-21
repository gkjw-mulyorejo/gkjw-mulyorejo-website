import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission, requireCmsPermission } from "@/lib/auth/page-session";
import {
  listContent,
  listContentCategories,
} from "@/modules/content/service";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
} from "@/modules/content/presentation/labels";
import {
  buildContentListHref,
  hasContentListFilters,
  parseContentListFilters,
} from "@/modules/content/presentation/list-filters";
import {
  ContentStatusBadge,
  ContentTypeBadge,
} from "@/modules/content/presentation/components/badges";
import { PageHeader } from "@/components/cms/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Konten",
};

export const instant = false;

export default async function ContentListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireCmsPermission("content.read");
  const filters = parseContentListFilters(await searchParams);
  const [list, categories] = await Promise.all([
    listContent(session, {
      ...filters,
      status: filters.status ? [filters.status] : undefined,
      sort: "updatedAt",
      order: "desc",
      limit: 20,
    }),
    listContentCategories(session, { page: 1, limit: 100 }),
  ]);
  const canCreate = hasPermission(session, "content.create");
  const canUpdate = hasPermission(session, "content.update");
  const hasFilters = hasContentListFilters(filters);
  const total = list.meta.total ?? 0;
  const totalPages = list.meta.totalPages ?? 1;
  const from = total === 0 ? 0 : (list.meta.page - 1) * list.meta.limit + 1;
  const to = Math.min(list.meta.page * list.meta.limit, total);

  return (
    <div>
      <PageHeader
        title="Konten"
        description="Kelola berita, pengumuman, renungan, dan halaman statis website."
        breadcrumbs={[]}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href="/cms/content/categories">Kategori</Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href="/cms/content/tags">Tag</Link>
            </Button>
            {canCreate ? (
              <Button asChild size="sm">
                <Link href="/cms/content/new">Tambah Konten</Link>
              </Button>
            ) : null}
          </>
        }
      />

      <form
        method="get"
        action="/cms/content"
        className="mb-4 grid gap-3 rounded-card border border-border bg-surface p-4 md:grid-cols-2 xl:grid-cols-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="filter-search">Cari judul atau slug</Label>
          <Input
            id="filter-search"
            name="search"
            type="search"
            defaultValue={filters.search ?? ""}
            maxLength={100}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-type">Tipe</Label>
          <Select id="filter-type" name="type" defaultValue={filters.type ?? ""}>
            <option value="">Semua</option>
            {Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-status">Status</Label>
          <Select
            id="filter-status"
            name="status"
            defaultValue={filters.status ?? ""}
          >
            <option value="">Semua</option>
            {Object.entries(CONTENT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-category">Kategori</Label>
          <Select
            id="filter-category"
            name="categoryId"
            defaultValue={filters.categoryId ?? ""}
          >
            <option value="">Semua</option>
            {categories.data.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-date-from">Dibuat dari</Label>
          <Input
            id="filter-date-from"
            name="dateFrom"
            type="date"
            defaultValue={filters.dateFrom ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-date-to">Sampai</Label>
          <Input
            id="filter-date-to"
            name="dateTo"
            type="date"
            defaultValue={filters.dateTo ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-featured">Unggulan</Label>
          <Select
            id="filter-featured"
            name="isFeatured"
            defaultValue={
              filters.isFeatured === undefined
                ? ""
                : String(filters.isFeatured)
            }
          >
            <option value="">Semua</option>
            <option value="true">Ya</option>
            <option value="false">Tidak</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="submit" size="sm">
            Terapkan
          </Button>
          {hasFilters ? (
            <Link
              href="/cms/content"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Reset
            </Link>
          ) : null}
        </div>
      </form>

      {list.data.length === 0 ? (
        <div className="space-y-3 rounded-card border border-border bg-surface p-6">
          <p className="text-sm text-text-muted">
            {hasFilters
              ? "Tidak ada konten yang cocok dengan filter."
              : "Belum ada konten."}
          </p>
          {hasFilters ? (
            <Link
              href="/cms/content"
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Reset filter
            </Link>
          ) : canCreate ? (
            <Button asChild size="sm">
              <Link href="/cms/content/new">Tambah Konten</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-card border border-border bg-surface md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Judul</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Terbit</TableHead>
                  <TableHead>Diperbarui</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="font-medium text-text">{item.title}</p>
                      <p className="text-xs text-text-muted">{item.slug}</p>
                    </TableCell>
                    <TableCell>
                      <ContentTypeBadge type={item.type} />
                    </TableCell>
                    <TableCell>{item.category.name}</TableCell>
                    <TableCell>
                      <ContentStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {item.publishedAt ? formatDateTime(item.publishedAt) : "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatDateTime(item.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/cms/content/${item.id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          Lihat
                        </Link>
                        {canUpdate && item.status !== "ARCHIVED" ? (
                          <Link
                            href={`/cms/content/${item.id}/edit`}
                            className={buttonVariants({ variant: "secondary", size: "sm" })}
                          >
                            Ubah
                          </Link>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-3 md:hidden">
            {list.data.map((item) => (
              <li
                key={item.id}
                className="space-y-3 rounded-card border border-border bg-surface p-4"
              >
                <div>
                  <p className="font-medium text-text">{item.title}</p>
                  <p className="text-xs text-text-muted">{item.slug}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ContentTypeBadge type={item.type} />
                  <ContentStatusBadge status={item.status} />
                </div>
                <p className="text-sm text-text-muted">
                  {item.category.name} · Diperbarui{" "}
                  {formatDateTime(item.updatedAt)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/cms/content/${item.id}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    Lihat
                  </Link>
                  {canUpdate && item.status !== "ARCHIVED" ? (
                    <Link
                      href={`/cms/content/${item.id}/edit`}
                      className={buttonVariants({ variant: "primary", size: "sm" })}
                    >
                      Ubah
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          <div
            className={cn(
              "mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-text-muted",
            )}
          >
            <p className="tabular-nums">
              {from}–{to} dari {total}
            </p>
            <div className="flex items-center gap-2">
              {list.meta.page > 1 ? (
                <Link
                  href={buildContentListHref(filters, list.meta.page - 1)}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Sebelumnya
                </Link>
              ) : (
                <span className="inline-flex h-9 items-center rounded-control px-3 text-text-muted/60">
                  Sebelumnya
                </span>
              )}
              {list.meta.page < totalPages ? (
                <Link
                  href={buildContentListHref(filters, list.meta.page + 1)}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Berikutnya
                </Link>
              ) : (
                <span className="inline-flex h-9 items-center rounded-control px-3 text-text-muted/60">
                  Berikutnya
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

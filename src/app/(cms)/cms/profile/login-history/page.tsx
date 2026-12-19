import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCmsPageSession } from "@/lib/auth/page-session";
import { listLoginHistory } from "@/modules/auth/service";
import {
  parseLoginHistoryFilters,
  type LoginHistoryFilters,
  type LoginHistoryResult,
} from "@/modules/auth/presentation/login-history-filters";
import { PageHeader } from "@/components/cms/page-header";
import { Badge, type BadgeProps } from "@/components/ui/badge";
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

export const metadata: Metadata = {
  title: "Riwayat Login",
};

const RESULT_LABELS: Record<
  LoginHistoryResult,
  { label: string; variant: BadgeProps["variant"] }
> = {
  SUCCESS: { label: "Berhasil", variant: "success" },
  FAILED: { label: "Gagal", variant: "danger" },
  BLOCKED: { label: "Diblokir", variant: "warning" },
};

const BASE_PATH = "/cms/profile/login-history";
const PAGE_LIMIT = 20;

function buildHref(filters: LoginHistoryFilters, page: number): string {
  const params = new URLSearchParams();

  if (filters.result) params.set("result", filters.result);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `${BASE_PATH}?${query}` : BASE_PATH;
}

function ResultBadge({ result }: { result: LoginHistoryResult }) {
  const meta = RESULT_LABELS[result];

  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

async function LoginHistoryResults({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseLoginHistoryFilters(await searchParams);
  const session = await requireCmsPageSession();
  const { data, meta } = await listLoginHistory(session.user.id, {
    ...filters,
    limit: PAGE_LIMIT,
  });
  const hasFilters = Boolean(
    filters.result || filters.dateFrom || filters.dateTo,
  );
  const total = meta.total ?? 0;
  const totalPages = meta.totalPages ?? 1;
  const from = total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, total);

  return (
    <div className="space-y-4">
      <form
        method="get"
        action={BASE_PATH}
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
      >
        <div className="space-y-1.5">
          <Label htmlFor="filter-result">Hasil</Label>
          <Select id="filter-result" name="result" defaultValue={filters.result ?? ""}>
            <option value="">Semua</option>
            <option value="SUCCESS">Berhasil</option>
            <option value="FAILED">Gagal</option>
            <option value="BLOCKED">Diblokir</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-date-from">Dari tanggal</Label>
          <Input
            id="filter-date-from"
            name="dateFrom"
            type="date"
            defaultValue={filters.dateFrom ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-date-to">Sampai tanggal</Label>
          <Input
            id="filter-date-to"
            name="dateTo"
            type="date"
            defaultValue={filters.dateTo ?? ""}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm">
            Terapkan
          </Button>
          {hasFilters ? (
            <Link href={BASE_PATH} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Reset
            </Link>
          ) : null}
        </div>
      </form>

      {data.length === 0 ? (
        <div className="rounded-card border border-border bg-surface p-6 text-sm text-text-muted">
          {hasFilters
            ? "Tidak ada riwayat login yang cocok dengan filter."
            : "Belum ada riwayat login."}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-card border border-border bg-surface md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu (WIB)</TableHead>
                  <TableHead>Hasil</TableHead>
                  <TableHead>Perangkat</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((item) => (
                  <TableRow key={`${item.occurredAt}-${item.ipMasked}`}>
                    <TableCell className="tabular-nums">
                      {formatDateTime(item.occurredAt)}
                    </TableCell>
                    <TableCell>
                      <ResultBadge result={item.result} />
                    </TableCell>
                    <TableCell>{item.device}</TableCell>
                    <TableCell className="tabular-nums text-text-muted">
                      {item.ipMasked}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-3 md:hidden">
            {data.map((item) => (
              <li
                key={`${item.occurredAt}-${item.ipMasked}`}
                className="space-y-2 rounded-card border border-border bg-surface p-4 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-nums font-medium text-text">
                    {formatDateTime(item.occurredAt)}
                  </span>
                  <ResultBadge result={item.result} />
                </div>
                <p className="text-text">{item.device}</p>
                <p className="tabular-nums text-text-muted">IP {item.ipMasked}</p>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-muted">
            <p className="tabular-nums">
              {from}–{to} dari {total}
            </p>
            <div className="flex items-center gap-2">
              {meta.page > 1 ? (
                <Link
                  href={buildHref(filters, meta.page - 1)}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Sebelumnya
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex h-9 items-center rounded-control px-3 text-sm text-text-muted/60"
                >
                  Sebelumnya
                </span>
              )}
              {meta.page < totalPages ? (
                <Link
                  href={buildHref(filters, meta.page + 1)}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Berikutnya
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex h-9 items-center rounded-control px-3 text-sm text-text-muted/60"
                >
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

function LoginHistorySkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="h-24 animate-pulse rounded-card border border-border bg-surface" />
      <div className="space-y-2 rounded-card border border-border bg-surface p-4">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="h-10 animate-pulse rounded-control bg-surface-muted"
          />
        ))}
      </div>
    </div>
  );
}

export default function ProfileLoginHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div>
      <PageHeader
        title="Riwayat Login"
        description="Periksa riwayat masuk ke akun Anda, termasuk percobaan yang gagal atau diblokir."
      />
      <Suspense fallback={<LoginHistorySkeleton />}>
        <LoginHistoryResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

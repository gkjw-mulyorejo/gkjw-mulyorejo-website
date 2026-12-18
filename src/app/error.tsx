"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-16">
      <div className="w-full max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          Terjadi kendala
        </p>
        <h1 className="mt-3 text-2xl font-bold leading-tight text-text">
          Halaman belum dapat ditampilkan
        </h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">
          Terjadi kesalahan saat memuat halaman. Coba muat ulang beberapa saat
          lagi.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={reset}>
            Coba lagi
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">Kembali ke halaman utama</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

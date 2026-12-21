"use client";

import { Button } from "@/components/ui/button";

export default function ContentError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-card border border-border bg-surface p-6">
      <p className="text-sm leading-6 text-text">
        Gagal memuat konten. Coba lagi.
      </p>
      <Button type="button" variant="secondary" className="mt-4" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  );
}

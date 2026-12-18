import type { ReactNode } from "react";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <a
        href="#konten-utama"
        className="sr-only rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <main id="konten-utama" className="flex-1">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

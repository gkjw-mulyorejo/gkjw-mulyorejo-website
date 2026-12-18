import type { ReactNode } from "react";
import { CurrentYear } from "@/components/shared/current-year";
import { BrandMark } from "@/components/layout/brand-mark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hidden bg-brand-darkbrown p-10 text-brand-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <BrandMark variant="inverse" />
        <div className="max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-beige">
            Sistem Informasi Jemaat
          </p>
          <p className="mt-5 font-display text-5xl leading-[1.1] xl:text-6xl">
            Bersekutu, Melayani, Bersaksi.
          </p>
          <p className="mt-6 max-w-sm text-sm leading-6 text-brand-cream/80">
            Ruang kerja pengurus dan pelayan untuk mengelola data, pelayanan,
            dan informasi GKJW Jemaat Mulyorejo.
          </p>
        </div>
        <p className="text-xs text-brand-cream/60">
          © <CurrentYear /> GKJW Jemaat Mulyorejo
        </p>
      </aside>
      <div className="flex min-h-dvh flex-col">
        <div className="border-b border-border px-4 py-4 lg:hidden">
          <BrandMark />
        </div>
        <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

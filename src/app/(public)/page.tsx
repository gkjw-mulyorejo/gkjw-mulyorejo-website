import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <section className="bg-surface">
      <div className="container-page grid gap-12 py-16 md:py-24 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            GKJW Jemaat Mulyorejo
          </p>
          <h1 className="mt-5 max-w-3xl text-balance font-display text-5xl leading-[1.08] text-text sm:text-6xl lg:text-7xl">
            Bersekutu, Melayani, Bersaksi.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-text-muted">
            Website resmi GKJW Jemaat Mulyorejo. Informasi ibadah, pelayanan,
            dan kegiatan jemaat akan tersedia di halaman ini.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button asChild>
              <Link href="/login">Masuk ke CMS</Link>
            </Button>
            <span className="text-sm text-text-muted">
              Untuk pengurus dan pelayan jemaat.
            </span>
          </div>
        </div>
        <aside className="rounded-card border border-border bg-brand-cream p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-darkbrown">
            Segera hadir
          </p>
          <p className="mt-3 font-display text-3xl leading-tight text-brand-darkbrown">
            Ruang informasi jemaat sedang disiapkan.
          </p>
          <p className="mt-4 text-sm leading-6 text-brand-darkbrown/80">
            Halaman publik akan menampilkan berita, jadwal ibadah, galeri, dan
            informasi pelayanan.
          </p>
        </aside>
      </div>
    </section>
  );
}

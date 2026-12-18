import Link from "next/link";
import { BrandMark } from "./brand-mark";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-20">
        <BrandMark />
        <nav aria-label="Navigasi utama" className="flex items-center gap-6">
          <Link
            href="/"
            className="text-sm font-medium text-text-muted transition-colors hover:text-text"
          >
            Beranda
          </Link>
          <Link
            href="/login"
            className="text-sm font-medium text-accent underline-offset-4 transition-colors hover:underline"
          >
            Masuk CMS
          </Link>
        </nav>
      </div>
    </header>
  );
}

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-16">
      <div className="w-full max-w-md text-center">
        <p className="font-display text-7xl leading-none text-accent">404</p>
        <h1 className="mt-6 text-2xl font-bold leading-tight text-text">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">
          Alamat yang dibuka tidak tersedia atau sudah dipindahkan. Kembali ke
          halaman utama untuk melanjutkan.
        </p>
        <Button asChild className="mt-8">
          <Link href="/">Kembali ke halaman utama</Link>
        </Button>
      </div>
    </div>
  );
}

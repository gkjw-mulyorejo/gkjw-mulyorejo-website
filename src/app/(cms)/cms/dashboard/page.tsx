import type { Metadata } from "next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          CMS Jemaat
        </p>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-text">
          Dashboard
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-text-muted">
          Area kerja CMS sudah aktif. Modul pengelolaan jemaat akan ditambahkan
          bertahap dan mengikuti hak akses setiap pengguna.
        </p>
      </div>
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Mulai dari sini</CardTitle>
          <CardDescription>
            Gunakan menu modul yang tersedia untuk mengelola data, pelayanan,
            konten, dan laporan jemaat.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0 text-sm leading-6 text-text-muted">
          Ringkasan aktivitas dan pintasan modul akan tampil di halaman ini
          setelah modul terkait diaktifkan.
        </CardContent>
      </Card>
    </div>
  );
}

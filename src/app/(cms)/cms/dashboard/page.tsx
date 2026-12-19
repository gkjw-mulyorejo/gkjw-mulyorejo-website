import type { Metadata } from "next";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/cms/page-header";

export const metadata: Metadata = {
  title: "Dashboard",
};

const quickLinks = [
  {
    href: "/cms/profile/security",
    title: "Profil & Keamanan",
    description: "Ubah password akun dan kelola akses perangkat.",
  },
  {
    href: "/cms/profile/sessions",
    title: "Sesi Aktif",
    description: "Lihat perangkat yang sedang masuk dan cabut sesi lain.",
  },
  {
    href: "/cms/profile/login-history",
    title: "Riwayat Login",
    description: "Periksa riwayat masuk berhasil, gagal, dan diblokir.",
  },
];

export default function DashboardPage() {
  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Area kerja CMS untuk mengelola data, pelayanan, konten, dan laporan jemaat."
        breadcrumbs={[]}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {quickLinks.map((link) => (
          <Link key={link.href} href={link.href} className="rounded-card">
            <Card className="h-full transition-colors hover:border-accent">
              <CardHeader>
                <CardTitle>{link.title}</CardTitle>
                <CardDescription>{link.description}</CardDescription>
              </CardHeader>
              <CardContent className="pt-0 text-sm font-medium text-accent">
                Buka
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

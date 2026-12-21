import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/cms/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Akses Ditolak",
};

export default function CmsForbiddenPage() {
  return (
    <div>
      <PageHeader
        title="Akses Ditolak"
        description="Akun Anda tidak memiliki izin untuk membuka halaman ini."
      />
      <Card className="max-w-[640px]">
        <CardHeader>
          <CardTitle>Hubungi Admin Gereja</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-0 text-sm leading-6 text-text-muted">
          <p>
            Minta Admin Gereja memberikan role yang sesuai bila Anda memerlukan
            akses ke halaman ini.
          </p>
          <Button asChild variant="secondary">
            <Link href="/cms/dashboard">Kembali ke dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/cms/page-header";
import { ChangePasswordForm } from "@/modules/auth/presentation/components/change-password-form";

export const metadata: Metadata = {
  title: "Profil & Keamanan",
};

export default function ProfileSecurityPage() {
  return (
    <div>
      <PageHeader
        title="Profil & Keamanan"
        description="Perbarui password akun. Setelah password berubah, perangkat lain yang masih masuk akan dikeluarkan."
      />
      <div className="space-y-4">
        <ChangePasswordForm />
        <div className="flex flex-wrap gap-4 text-sm">
          <Link
            href="/cms/profile/sessions"
            className="font-medium text-accent underline-offset-4 hover:underline"
          >
            Lihat sesi aktif
          </Link>
          <Link
            href="/cms/profile/login-history"
            className="font-medium text-accent underline-offset-4 hover:underline"
          >
            Lihat riwayat login
          </Link>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/modules/auth/presentation/components/login-form";

export const metadata: Metadata = {
  title: "Masuk",
};

export default function LoginPage() {
  return (
    <div className="w-full max-w-md">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          CMS Jemaat
        </p>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-text">
          Masuk ke CMS
        </h1>
        <p className="mt-3 text-sm leading-6 text-text-muted">
          Gunakan akun yang diberikan Admin Gereja untuk mengelola data dan
          pelayanan jemaat.
        </p>
      </div>
      <LoginForm />
      <p className="mt-8 text-center text-sm">
        <Link
          href="/"
          className="text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline"
        >
          Kembali ke website
        </Link>
      </p>
    </div>
  );
}

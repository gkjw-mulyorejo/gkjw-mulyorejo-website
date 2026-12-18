"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogout() {
    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal keluar. Coba lagi.",
      );
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <span role="alert" className="hidden max-w-40 text-xs text-danger sm:block">
          {error}
        </span>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleLogout}
        disabled={pending}
      >
        <LogOut aria-hidden="true" />
        <span className="hidden sm:inline">{pending ? "Keluar…" : "Keluar"}</span>
        <span className="sr-only sm:hidden">Keluar</span>
      </Button>
    </div>
  );
}

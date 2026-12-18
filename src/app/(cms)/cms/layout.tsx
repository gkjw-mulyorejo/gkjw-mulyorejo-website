import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireCmsPageSession } from "@/lib/auth/page-session";
import { BrandMark } from "@/components/layout/brand-mark";
import { LogoutButton } from "@/components/layout/logout-button";

export const instant = false;

export const metadata: Metadata = {
  title: {
    default: "CMS",
    template: "%s — CMS GKJW Jemaat Mulyorejo",
  },
};

export default async function CmsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireCmsPageSession();

  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted">
      <a
        href="#konten-utama"
        className="sr-only rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Lewati ke konten utama
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <BrandMark href="/cms/dashboard" />
            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-border sm:block"
            />
            <span className="hidden truncate text-sm font-medium text-text-muted sm:block">
              Sistem Manajemen Jemaat
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="max-w-48 truncate text-sm font-medium text-text">
                {session.user.fullName}
              </p>
              <p className="truncate text-xs text-text-muted">
                @{session.user.username}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main
        id="konten-utama"
        className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
      >
        <div className="mx-auto w-full max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
}

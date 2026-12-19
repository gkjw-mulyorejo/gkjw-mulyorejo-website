"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { LogoutButton } from "@/components/layout/logout-button";
import { cn } from "@/lib/utils";
import {
  cmsNavSections,
  filterCmsNav,
  type CmsNavSection,
} from "./cms-nav";

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({
  sections,
  pathname,
  onNavigate,
}: {
  sections: CmsNavSection[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Navigasi CMS" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {sections.map((section) => (
        <div key={section.label}>
          <p className="px-3 pb-2 text-xs font-medium text-text-muted">
            {section.label}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors",
                      active
                        ? "bg-accent/10 font-medium text-accent"
                        : "text-text hover:bg-surface-muted",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function CmsShell({
  permissions,
  user,
  children,
}: {
  permissions: string[];
  user: { fullName: string; username: string };
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const sections = filterCmsNav(cmsNavSections, permissions);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }

    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  function closeDrawer() {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  }

  return (
    <div className="min-h-dvh bg-surface-muted">
      <a
        href="#konten-utama"
        className="sr-only rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Lewati ke konten utama
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
          <BrandMark href="/cms/dashboard" />
        </div>
        <SidebarNav sections={sections} pathname={pathname} />
      </aside>

      {drawerOpen ? (
        <div className="lg:hidden">
          <div
            aria-hidden="true"
            onClick={closeDrawer}
            className="fixed inset-0 z-40 bg-brand-charcoal/40"
          />
          <div
            id="cms-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu CMS"
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85%] flex-col border-r border-border bg-surface"
          >
            <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <BrandMark href="/cms/dashboard" />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeDrawer}
                aria-label="Tutup menu"
                className="inline-flex size-10 items-center justify-center rounded-control text-text hover:bg-surface-muted"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <SidebarNav
              sections={sections}
              pathname={pathname}
              onNavigate={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-h-dvh flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-surface">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka menu"
                aria-expanded={drawerOpen}
                aria-controls="cms-drawer"
                className="inline-flex size-10 items-center justify-center rounded-control text-text hover:bg-surface-muted lg:hidden"
              >
                <Menu aria-hidden="true" className="size-5" />
              </button>
              <span className="truncate text-sm font-medium text-text-muted lg:hidden">
                CMS Jemaat
              </span>
              <span className="hidden text-sm font-medium text-text-muted lg:block">
                Sistem Manajemen Jemaat
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden min-w-0 text-right sm:block">
                <p className="max-w-48 truncate text-sm font-medium text-text">
                  {user.fullName}
                </p>
                <p className="truncate text-xs text-text-muted">
                  @{user.username}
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
    </div>
  );
}

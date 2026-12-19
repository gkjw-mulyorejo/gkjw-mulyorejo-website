"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = {
  id: string;
  label: string;
  url: string;
  target: string;
  children: Array<{
    id: string;
    label: string;
    url: string;
    target: string;
  }>;
};

function isActivePath(pathname: string, url: string): boolean {
  if (url === "/") return pathname === "/";
  return pathname === url || pathname.startsWith(`${url}/`);
}

export function PublicHeader({
  churchName,
  logoUrl,
  logoAltText,
  items,
}: {
  churchName: string;
  logoUrl: string | null;
  logoAltText: string | null;
  items: NavItem[];
}) {
  const pathname = usePathname() ?? "/";
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenuId(null);
        setMobileOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface shadow-[0_1px_2px_rgba(36,36,36,0.04)]">
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-20">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-3 rounded-control"
        >
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt={logoAltText ?? churchName}
              width={36}
              height={36}
              className="size-9 object-contain"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-control bg-accent font-display text-lg leading-none text-accent-foreground"
            >
              G
            </span>
          )}
          <span className="flex max-w-[190px] flex-col">
            <span className="text-sm font-semibold leading-tight tracking-[0.1em] text-text">
              {churchName}
            </span>
            <span className="mt-0.5 text-[11px] leading-tight text-text-muted">
              Bersekutu, Melayani, Bersaksi
            </span>
          </span>
        </Link>

        <nav
          ref={navRef}
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 lg:flex"
        >
          {items.map((item) => {
            const active = isActivePath(pathname, item.url);

            if (item.children.length === 0) {
              return (
                <Link
                  key={item.id}
                  href={item.url}
                  aria-current={active ? "page" : undefined}
                  target={item.target === "BLANK" ? "_blank" : undefined}
                  rel={item.target === "BLANK" ? "noopener noreferrer" : undefined}
                  className={cn(
                    "relative rounded-control px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-muted hover:text-text",
                    active ? "text-accent" : "text-text-muted",
                  )}
                >
                  {item.label}
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-accent"
                    />
                  ) : null}
                </Link>
              );
            }

            const open = openMenuId === item.id;
            const dropdownId = `menu-${item.id}`;

            return (
              <div key={item.id} className="relative">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={dropdownId}
                  onClick={() => setOpenMenuId(open ? null : item.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-control px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-muted hover:text-text",
                    active ? "text-accent" : "text-text-muted",
                  )}
                >
                  {item.label}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 transition-transform",
                      open ? "rotate-180" : "",
                    )}
                  />
                </button>
                {open ? (
                  <ul
                    id={dropdownId}
                    className="absolute left-0 top-full z-50 mt-2 min-w-48 rounded-card border border-border bg-surface p-2 shadow-overlay"
                  >
                    {item.children.map((child) => {
                      const childActive = isActivePath(pathname, child.url);

                      return (
                        <li key={child.id}>
                          <Link
                            href={child.url}
                            aria-current={childActive ? "page" : undefined}
                            target={
                              child.target === "BLANK" ? "_blank" : undefined
                            }
                            rel={
                              child.target === "BLANK"
                                ? "noopener noreferrer"
                                : undefined
                            }
                            onClick={() => setOpenMenuId(null)}
                            className={cn(
                              "block rounded-control px-3 py-2 text-sm hover:bg-surface-muted",
                              childActive
                                ? "font-medium text-accent"
                                : "text-text",
                            )}
                          >
                            {child.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
          <Link
            href="/kontak"
            className="ml-2 inline-flex h-10 items-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent/90"
          >
            Hubungi Kami
          </Link>
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Buka menu navigasi"
          aria-expanded={mobileOpen}
          className="inline-flex size-10 items-center justify-center rounded-control border border-border text-text lg:hidden"
        >
          <Menu aria-hidden="true" className="size-5" />
        </button>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col overflow-y-auto bg-surface p-5 shadow-overlay"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-text">
                {churchName}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu navigasi"
                className="inline-flex size-10 items-center justify-center rounded-control border border-border text-text"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <nav aria-label="Navigasi mobile" className="mt-6 flex flex-col">
              {items.map((item) => {
                const active = isActivePath(pathname, item.url);

                return (
                  <div key={item.id} className="border-b border-border py-2">
                    <Link
                      href={item.url}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "block min-h-11 py-2 text-base font-medium",
                        active ? "text-accent" : "text-text",
                      )}
                    >
                      {item.label}
                    </Link>
                    {item.children.length > 0 ? (
                      <ul className="mt-1 space-y-1 pl-3">
                        {item.children.map((child) => (
                          <li key={child.id}>
                            <Link
                              href={child.url}
                              onClick={() => setMobileOpen(false)}
                              className="block min-h-11 py-2 text-sm text-text-muted hover:text-text"
                            >
                              {child.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </nav>
            <Link
              href="/kontak"
              onClick={() => setMobileOpen(false)}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-medium text-accent-foreground"
            >
              Hubungi Kami
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";

export type PublicAnnouncement = {
  id: string;
  message: string;
  linkLabel: string | null;
  linkUrl: string | null;
  linkType: string | null;
};

const STORAGE_KEY = "gkjw_announcement_dismissed";
const dismissListeners = new Set<() => void>();

function subscribeDismissed(callback: () => void) {
  window.addEventListener("storage", callback);
  dismissListeners.add(callback);

  return () => {
    window.removeEventListener("storage", callback);
    dismissListeners.delete(callback);
  };
}

function getDismissedSnapshot(): string | null {
  return window.sessionStorage.getItem(STORAGE_KEY);
}

function getDismissedServerSnapshot(): string | null {
  return null;
}

function dismissAnnouncement(id: string) {
  window.sessionStorage.setItem(STORAGE_KEY, id);
  for (const listener of dismissListeners) {
    listener();
  }
}

export function AnnouncementBar({
  announcements,
}: {
  announcements: PublicAnnouncement[];
}) {
  const dismissedId = useSyncExternalStore(
    subscribeDismissed,
    getDismissedSnapshot,
    getDismissedServerSnapshot,
  );
  const [index, setIndex] = useState(0);

  const visible = announcements.filter((item) => item.id !== dismissedId);
  const multiple = visible.length > 1;

  useEffect(() => {
    if (!multiple) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % visible.length);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [multiple, visible.length]);

  if (visible.length === 0) return null;

  const item = visible[index % visible.length];

  if (!item) return null;

  function dismiss() {
    dismissAnnouncement(item.id);
    setIndex(0);
  }

  const external = item.linkType === "EXTERNAL";

  return (
    <div className="bg-accent text-accent-foreground">
      <div className="container-page flex min-h-10 items-center justify-center gap-3 py-2 text-center text-sm">
        <p>
          {item.message}
          {item.linkUrl ? (
            <>
              {" "}
              {external ? (
                <a
                  href={item.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-2"
                >
                  {item.linkLabel ?? "Selengkapnya"}
                </a>
              ) : (
                <Link
                  href={item.linkUrl}
                  className="font-semibold underline underline-offset-2"
                >
                  {item.linkLabel ?? "Selengkapnya"}
                </Link>
              )}
            </>
          ) : null}
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Tutup pengumuman"
          className="-my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-control hover:bg-white/15"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}

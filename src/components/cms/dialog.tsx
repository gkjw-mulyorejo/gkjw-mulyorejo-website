"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export function Dialog({
  open,
  title,
  description,
  busy = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-[560px] rounded-card border border-border bg-surface p-0 text-text shadow-overlay backdrop:bg-brand-charcoal/40"
    >
      <div className="space-y-1.5 px-6 pt-6">
        <h2
          id={titleId}
          className="text-xl font-semibold leading-7 text-text"
        >
          {title}
        </h2>
        {description ? (
          <p
            id={descriptionId}
            className="text-sm leading-6 text-text-muted"
          >
            {description}
          </p>
        ) : null}
      </div>
      <div className="px-6 py-6">{children}</div>
    </dialog>
  );
}

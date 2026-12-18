import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-text transition-colors placeholder:text-text-muted/80 focus-visible:border-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70 aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}

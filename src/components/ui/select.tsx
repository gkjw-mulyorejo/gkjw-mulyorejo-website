import * as React from "react";
import { cn } from "@/lib/utils";

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "flex h-10 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-text transition-colors focus-visible:border-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70 aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}

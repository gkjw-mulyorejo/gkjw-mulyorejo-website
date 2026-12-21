import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-24 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm leading-6 text-text transition-colors placeholder:text-text-muted/80 focus-visible:border-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70 aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}

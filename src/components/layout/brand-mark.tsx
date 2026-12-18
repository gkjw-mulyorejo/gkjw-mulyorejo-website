import Link from "next/link";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  href?: string;
  variant?: "default" | "inverse";
  className?: string;
};

export function BrandMark({
  href = "/",
  variant = "default",
  className,
}: BrandMarkProps) {
  const inverse = variant === "inverse";

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-3 rounded-control text-left",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-control font-display text-lg leading-none",
          inverse
            ? "bg-brand-cream text-brand-darkbrown"
            : "bg-accent text-accent-foreground",
        )}
      >
        G
      </span>
      <span className="flex flex-col">
        <span
          className={cn(
            "text-sm font-semibold leading-tight tracking-[0.16em]",
            inverse ? "text-brand-white" : "text-text",
          )}
        >
          GKJW
        </span>
        <span
          className={cn(
            "mt-0.5 text-xs leading-tight",
            inverse ? "text-brand-cream/80" : "text-text-muted",
          )}
        >
          Jemaat Mulyorejo
        </span>
      </span>
    </Link>
  );
}

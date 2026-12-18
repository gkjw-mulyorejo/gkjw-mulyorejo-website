import { CurrentYear } from "@/components/shared/current-year";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="container-page flex flex-col gap-2 py-8 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          © <CurrentYear /> GKJW Jemaat Mulyorejo
        </p>
        <p>Bersekutu, Melayani, Bersaksi.</p>
      </div>
    </footer>
  );
}

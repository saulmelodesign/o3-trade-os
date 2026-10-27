import { SidebarTrigger } from "@/components/ui/sidebar";

// Barra mínima: só o botão do menu e o título da página (sem busca).
export function AppHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="flex h-12 items-center gap-3 px-4 md:px-6">
      <SidebarTrigger />
      <div className="min-w-0">
        <h1 className="truncate text-sm font-semibold leading-tight">{title}</h1>
        {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
    </header>
  );
}

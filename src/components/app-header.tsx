import type * as React from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";

// Título da seção (sem barra de pesquisa). No celular inclui o botão do menu.
export function AppHeader({ title, subtitle, meta }: { title: string; subtitle?: string; meta?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-3 pt-5 md:px-6">
      <SidebarTrigger className="bg-card shadow-sm md:hidden" />
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {meta && <div className="mt-0.5 text-xs text-muted-foreground">{meta}</div>}
        {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  );
}

import { SidebarTrigger } from "@/components/ui/sidebar";

// Sem barra superior: só um botão flutuante para abrir o menu no celular.
export function AppHeader(_props: { title: string; subtitle?: string }) {
  return (
    <div className="fixed left-2 top-2 z-30 md:hidden">
      <SidebarTrigger className="bg-card shadow-sm" />
    </div>
  );
}

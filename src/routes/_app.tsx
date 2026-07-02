import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_app")({
  ssr: false,
  beforeLoad: async () => {
    // getSession() lê do localStorage sem ida ao servidor — evita race
    // de hidratação que redirecionava usuários logados para /auth.
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth" });
  },
  component: AppLayout,
});

// MODO DE TESTE: autenticação desabilitada para permitir navegação livre
// em todas as páginas. Reative o gate de auth antes de publicar.
function AppLayout() {
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-[image:var(--gradient-subtle)]">
        <AppSidebar />
        <div className="flex flex-1 flex-col">
          <Outlet />
        </div>
      </div>
    </SidebarProvider>
  );
}

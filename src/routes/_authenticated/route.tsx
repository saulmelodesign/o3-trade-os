import { createFileRoute, Navigate, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { isSellerRole, sellerCanOpen } from "@/lib/seller-access";
import { supabase } from "@/integrations/supabase/client";
import { TenantProvider, useTenant } from "@/hooks/use-tenant";
import { RevenueShell } from "@/components/revenue/shell";
import { ErrorState, LoadingState } from "@/components/revenue/states";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { email: data.user.email ?? null };
  },
  component: Layout,
});

function Layout() {
  const { email } = Route.useRouteContext();
  return (
    <TenantProvider>
      <RevenueShell email={email}>
        <TenantGate />
      </RevenueShell>
    </TenantProvider>
  );
}

function TenantGate() {
  const { tenant, loading, error } = useTenant();
  if (loading) return <LoadingState />;
  if (error) return <div className="p-6"><ErrorState message={error} /></div>;
  if (!tenant)
    return (
      <div className="mx-auto max-w-lg p-10 text-center">
        <h1 className="text-lg font-semibold">Sem empresa vinculada</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sua conta ainda não foi associada a nenhuma empresa. Peça a um administrador para convidá-lo.</p>
      </div>
    );
  return <SellerGuard role={tenant.role}><Outlet key={tenant.id} /></SellerGuard>;
}

// Vendedor só abre Conversas; links diretos voltam para lá com aviso (o servidor também nega).
function SellerGuard({ role, children }: { role: string; children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const blocked = isSellerRole(role) && !sellerCanOpen(path);
  useEffect(() => { if (blocked) toast.info("Seu acesso é apenas a Conversas"); }, [blocked]);
  if (blocked) return <Navigate to="/conversas" replace />;
  return <>{children}</>;
}

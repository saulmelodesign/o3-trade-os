import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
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
  return <Outlet key={tenant.id} />;
}

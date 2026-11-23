// Atualiza insights dos grupos monitorados 2x ao dia (8h e 18h de Brasília).
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/group-insights")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { refreshTenantGroupInsights } = await import("@/lib/revenue.server");
        const { data: tenants } = await supabaseAdmin.from("tenants").select("id");
        const results: { tenant: string; updated?: number; error?: string }[] = [];
        for (const t of tenants ?? []) {
          try { results.push({ tenant: t.id, ...(await refreshTenantGroupInsights(supabaseAdmin, t.id)) }); }
          catch (e) { results.push({ tenant: t.id, error: e instanceof Error ? e.message : String(e) }); }
        }
        return Response.json({ ok: true, results });
      },
    },
  },
});

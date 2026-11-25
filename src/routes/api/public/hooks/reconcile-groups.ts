// Reconcilia a lista de participantes de todos os grupos (remove quem saiu).
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/reconcile-groups")({
  server: {
    handlers: {
      GET: async () => new Response("reconcile groups online", { status: 200 }),
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { revalidateGroupMembersImpl } = await import("@/lib/whatsapp-groups.server");
          const { data: groups } = await supabaseAdmin.from("whatsapp_groups").select("group_id, name");
          const results: unknown[] = [];
          for (const g of (groups ?? []) as { group_id: string; name: string }[]) {
            try {
              const r = await revalidateGroupMembersImpl(g.group_id);
              results.push({ group: g.name, ...r });
            } catch (e) {
              results.push({ group: g.name, error: e instanceof Error ? e.message : String(e) });
            }
          }
          return Response.json({ ok: true, results });
        } catch (e) {
          return Response.json(
            { ok: false, error: e instanceof Error ? e.message : String(e) },
            { status: 500 },
          );
        }
      },
    },
  },
});

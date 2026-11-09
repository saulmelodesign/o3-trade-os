// Aprendizado diário dos playbooks dos grupos de Suporte.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/learn-playbooks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { learnGroupPlaybookImpl } = await import("@/lib/group-playbook.server");
        const { data: groups } = await supabaseAdmin.from("whatsapp_groups").select("group_id").eq("category", "suporte");
        const results: unknown[] = [];
        for (const g of groups ?? []) {
          try {
            results.push({ group: g.group_id, ...(await learnGroupPlaybookImpl(g.group_id)) });
          } catch (e) {
            results.push({ group: g.group_id, error: e instanceof Error ? e.message : String(e) });
          }
        }
        return Response.json({ ok: true, results });
      },
    },
  },
});

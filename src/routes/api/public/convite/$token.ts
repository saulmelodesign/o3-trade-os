import { createFileRoute } from "@tanstack/react-router";

// Download do .ics por link opaco. Não exige conta externa.
export const Route = createFileRoute("/api/public/convite/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = params.token.replace(/\.ics$/, "");
        if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Link inválido", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: ap } = await supabaseAdmin.from("appointments").select("id,version,starts_at,ends_at,title,description,location,meeting_url,status,updated_at,token_expires_at").eq("public_token", token).maybeSingle();
        if (!ap || (ap.token_expires_at && new Date(ap.token_expires_at).getTime() < Date.now())) return new Response("Convite expirado ou inexistente", { status: 404 });
        const { icsForAppointment } = await import("@/lib/invites.server");
        return new Response(icsForAppointment(ap as any), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="convite.ics"', "Cache-Control": "no-store" } });
      },
    },
  },
});

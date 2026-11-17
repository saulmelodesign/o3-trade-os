// Link rastreado opaco: registra o redirect (não prova identidade de quem abriu).
import { createFileRoute } from "@tanstack/react-router";

const BOT = /bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|telegram/i;

export const Route = createFileRoute("/r/$token")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!/^[a-f0-9]{16,48}$/.test(params.token)) return new Response("Link inválido", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: l } = await supabaseAdmin.from("tracked_links").select("*").eq("token", params.token).maybeSingle();
        if (!l || l.revoked) return new Response("Link indisponível", { status: 404 });
        const ua = request.headers.get("user-agent") ?? "";
        await supabaseAdmin.from("track_events").insert({ tenant_id: l.tenant_id, kind: "redirect", link_id: l.id, account_id: l.account_id, page_id: l.page_id, is_bot: BOT.test(ua) });
        const origin = new URL(request.url).origin;
        const dest = new URL(l.destination, origin);
        for (const [k, v] of Object.entries((l.utm ?? {}) as Record<string, string>)) dest.searchParams.set(k, v);
        dest.searchParams.set("ref", params.token.slice(0, 12));
        return new Response(null, { status: 302, headers: { Location: dest.toString(), "Cache-Control": "no-store" } });
      },
    },
  },
});

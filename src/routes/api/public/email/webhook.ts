// Webhook do Resend: assinatura svix verificada sobre o corpo bruto; eventos deduplicados pelo id externo.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/email/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["RESEND_WEBHOOK_SECRET"];
        if (!secret) return new Response("not configured", { status: 503 });
        const body = await request.text();
        const { verifySvix, mapResendEvent, nextEmailStatus } = await import("@/lib/email-core");
        const h = { id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature") };
        if (!(await verifySvix(secret, h, body))) return new Response("invalid signature", { status: 401 });
        let evt: { type?: string; data?: { email_id?: string; to?: string[] } };
        try { evt = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const providerId = evt.data?.email_id ?? null;
        const { data: rec } = providerId ? await db.from("email_recipients").select("id,tenant_id,status,email,opened_at,clicked_at").eq("provider_id", providerId).maybeSingle() : { data: null };
        const ins = await db.from("email_events").insert({ provider_event_id: h.id!, type: String(evt.type ?? "desconhecido").slice(0, 60), provider_id: providerId, email: rec?.email ?? evt.data?.to?.[0] ?? null, tenant_id: rec?.tenant_id ?? null, payload: { type: evt.type } });
        if (ins.error?.code === "23505") {
          const { data: previous, error: lookupError } = await db.from("email_events").select("processed_at").eq("provider_event_id", h.id!).maybeSingle();
          if (lookupError) return new Response("storage unavailable", { status: 503 });
          if (previous?.processed_at || !rec) return new Response("ok", { status: 200 });
        }
        // repetido e ainda não processado cai aqui e é reprocessado; qualquer outra falha pede nova tentativa
        if (ins.error && ins.error.code !== "23505") return new Response("storage unavailable", { status: 503 });
        if (rec) {
          const m = mapResendEvent(String(evt.type));
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
          if (m.status) patch.status = nextEmailStatus(rec.status, m.status);
          const now = new Date().toISOString();
          // abertura e clique são sinais (pixel pode ser bloqueado); guardamos o primeiro de cada
          if (evt.type === "email.opened" && !rec.opened_at) patch.opened_at = now;
          if (evt.type === "email.clicked") { if (!rec.clicked_at) patch.clicked_at = now; if (!rec.opened_at) patch.opened_at = now; }
          const update = await db.from("email_recipients").update(patch as never).eq("id", rec.id);
          if (update.error) return new Response("storage unavailable", { status: 503 });
          if (m.suppress) {
            const suppression = await db.from("email_suppressions").upsert({ tenant_id: rec.tenant_id, email: rec.email.toLowerCase(), reason: m.suppress, source: "resend" }, { onConflict: "tenant_id,email" });
            if (suppression.error) return new Response("storage unavailable", { status: 503 });
          }
          await db.from("email_events").update({ processed_at: new Date().toISOString() }).eq("provider_event_id", h.id!);
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});

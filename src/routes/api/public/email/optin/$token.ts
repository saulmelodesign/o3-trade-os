// Confirmação dupla do aceite de marketing: token opaco do próprio e-mail de pedido. GET mostra, POST registra.
import { createFileRoute } from "@tanstack/react-router";

const page = (title: string, body: string) => new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:Arial,sans-serif;background:#f4f6fc;color:#263958;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:16px"><main style="background:#fff;border-radius:20px;padding:32px;max-width:440px;text-align:center"><div style="background:#2859eb;color:#fff;border-radius:14px;padding:14px;font-weight:700;letter-spacing:-.5px;font-size:22px;margin-bottom:20px">O3 Trade</div><h1 style="font-size:20px;color:#183c8e">${title}</h1>${body}</main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

async function find(token: string) {
  if (!/^[0-9a-f]{20,64}$/.test(token)) return null;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("email_recipients").select("tenant_id,contact_id,email").eq("unsubscribe_token", token).eq("purpose", "pedido_aceite").maybeSingle();
  return data?.contact_id ? { db, rec: data as { tenant_id: string; contact_id: string; email: string } } : null;
}

export const Route = createFileRoute("/api/public/email/optin/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const f = await find(params.token);
        if (!f) return page("Link inválido", "<p>Este link não é válido ou expirou.</p>");
        return page("Receber novidades da O3 Trade?", `<p style="line-height:1.7">Confirme para receber conteúdos, convites e novidades por e-mail. Você pode sair quando quiser pelo link no fim de cada e-mail.</p><form method="post"><button style="background:#2859eb;color:#fff;border:0;border-radius:12px;padding:13px 22px;font-weight:700;cursor:pointer">Sim, quero receber</button></form>`);
      },
      POST: async ({ params }) => {
        const f = await find(params.token);
        if (!f) return page("Link inválido", "<p>Este link não é válido.</p>");
        const { db, rec } = f;
        const { data: sup } = await db.from("email_suppressions").select("reason").eq("tenant_id", rec.tenant_id).eq("email", rec.email.toLowerCase()).maybeSingle();
        if (sup && sup.reason !== "descadastro") return page("Não foi possível confirmar", "<p>Este endereço está bloqueado para envios.</p>");
        if (sup) await db.from("email_suppressions").delete().eq("tenant_id", rec.tenant_id).eq("email", rec.email.toLowerCase()).eq("reason", "descadastro");
        const now = new Date().toISOString();
        await db.from("contact_preferences").upsert({ tenant_id: rec.tenant_id, contact_id: rec.contact_id, channel: "email", purpose: "marketing", status: "opt_in", source: `confirmação por e-mail (${rec.email})`, evidence_at: now, updated_at: now }, { onConflict: "tenant_id,contact_id,channel,purpose" });
        await db.from("contacts").update({ opted_out_at: null }).eq("id", rec.contact_id).eq("tenant_id", rec.tenant_id);
        return page("Prontinho!", "<p>Seu aceite foi registrado. Obrigado!</p>");
      },
    },
  },
});

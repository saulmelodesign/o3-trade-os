// Descadastro por token escopado ao envio: não expõe cadastro; GET confirma, POST efetiva (inclui one-click).
import { createFileRoute } from "@tanstack/react-router";

const page = (title: string, body: string) => new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:Arial,sans-serif;background:#f7f9fc;color:#18253d;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><main style="background:#fff;border:1px solid #e7ecf4;border-radius:14px;padding:32px;max-width:420px;text-align:center"><h1 style="font-size:20px">${title}</h1>${body}</main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

async function find(token: string) {
  if (!/^[0-9a-f]{20,64}$/.test(token)) return null;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("email_recipients").select("tenant_id,contact_id,email").eq("unsubscribe_token", token).maybeSingle();
  return data ? { db, rec: data } : null;
}

export const Route = createFileRoute("/api/public/email/unsubscribe/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const f = await find(params.token);
        if (!f) return page("Link inválido", "<p>Este link de descadastro não é válido ou expirou.</p>");
        return page("Parar de receber e-mails?", `<p>Você deixará de receber nossos e-mails de marketing. Avisos de operação (como confirmação de reunião) continuam.</p><form method="post"><button style="background:#2859ef;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-weight:600;cursor:pointer">Confirmar descadastro</button></form>`);
      },
      POST: async ({ params }) => {
        const f = await find(params.token);
        if (!f) return page("Link inválido", "<p>Este link de descadastro não é válido.</p>");
        const { db, rec } = f;
        await db.from("email_suppressions").upsert({ tenant_id: rec.tenant_id, email: rec.email.toLowerCase(), reason: "descadastro", source: "link" }, { onConflict: "tenant_id,email", ignoreDuplicates: true });
        await db.from("email_recipients").update({ unsubscribed_at: new Date().toISOString() }).eq("unsubscribe_token", params.token).is("unsubscribed_at", null);
        if (rec.contact_id) await db.from("contact_preferences").upsert({ tenant_id: rec.tenant_id, contact_id: rec.contact_id, channel: "email", purpose: "marketing", status: "opt_out", source: "link de descadastro", evidence_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "tenant_id,contact_id,channel,purpose" });
        return page("Descadastro feito", "<p>Pronto. Você não receberá mais nossos e-mails de marketing.</p>");
      },
    },
  },
});

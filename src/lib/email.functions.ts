import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  EMAIL_ADMIN_ROLES, EMAIL_TEST_FROM, EMAIL_TEST_HTML, EMAIL_TEST_SUBJECT, EMAIL_TEST_TEXT, EMAIL_TEST_TO,
  assertAllowedRecipient, rateLimitError, validAttemptKey,
} from "./email-core";

const UUID = /^[0-9a-f-]{36}$/i;

export const lastEmailTests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: String(i?.tenantId ?? "") }))
  .handler(async ({ data, context }) => {
    if (!UUID.test(data.tenantId)) throw new Error("Empresa inválida");
    const { data: rows } = await context.supabase.from("email_test_sends")
      .select("id,status,provider_id,error,created_at").eq("tenant_id", data.tenantId)
      .order("created_at", { ascending: false }).limit(5);
    return { from: EMAIL_TEST_FROM, to: EMAIL_TEST_TO, configured: !!process.env["RESEND_API_KEY"], rows: rows ?? [] };
  });

// O cliente envia apenas empresa + chave da tentativa. from/to/cc/bcc são fixos no servidor.
export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; attemptKey: string; to?: string }) => ({
    tenantId: String(i?.tenantId ?? ""),
    attemptKey: validAttemptKey(i?.attemptKey),
    to: assertAllowedRecipient(i?.to ?? EMAIL_TEST_TO),
  }))
  .handler(async ({ data, context }) => {
    if (!UUID.test(data.tenantId)) throw new Error("Empresa inválida");
    const { data: ok, error: roleErr } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: EMAIL_ADMIN_ROLES });
    if (roleErr || !ok) throw new Error("Apenas administradores podem enviar o teste");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const existing = await supabaseAdmin.from("email_test_sends").select("status,provider_id,error,created_at")
      .eq("tenant_id", data.tenantId).eq("attempt_key", data.attemptKey).maybeSingle();
    if (existing.data) return { ...existing.data, duplicate: true };

    const { data: recent } = await supabaseAdmin.from("email_test_sends").select("created_at")
      .eq("tenant_id", data.tenantId).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    const limit = rateLimitError((recent ?? []).map((r) => new Date(r.created_at).getTime()), Date.now());
    if (limit) throw new Error(limit);

    const ins = await supabaseAdmin.from("email_test_sends").insert({
      tenant_id: data.tenantId, user_id: context.userId, attempt_key: data.attemptKey, recipient: data.to,
    }).select("id,created_at").single();
    if (ins.error) {
      if (ins.error.code === "23505") throw new Error("Esta tentativa já foi registrada");
      throw new Error("Não foi possível registrar o teste");
    }

    const finish = async (patch: { status: string; provider_id?: string; error?: string }) => {
      await supabaseAdmin.from("email_test_sends").update(patch).eq("id", ins.data.id);
      return { ...patch, created_at: ins.data.created_at, duplicate: false };
    };

    const lovableKey = process.env["LOVABLE_API_KEY"];
    const resendKey = process.env["RESEND_API_KEY"];
    if (!lovableKey || !resendKey) return finish({ status: "error", error: "Conexão Resend não configurada no servidor" });

    try {
      const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${lovableKey}`,
          "X-Connection-Api-Key": resendKey,
          "Idempotency-Key": `azify-test-${data.tenantId}-${data.attemptKey}`,
        },
        body: JSON.stringify({ from: EMAIL_TEST_FROM, to: [EMAIL_TEST_TO], subject: EMAIL_TEST_SUBJECT, html: EMAIL_TEST_HTML, text: EMAIL_TEST_TEXT }),
      });
      const body = await res.text();
      if (!res.ok) {
        let msg = body.slice(0, 300);
        try { const j = JSON.parse(body); msg = j.message || j.error || msg; } catch { /* texto */ }
        console.error(`Resend teste recusado [${res.status}]`);
        return finish({ status: "error", error: `Resend recusou (${res.status}): ${msg}` });
      }
      const id = (JSON.parse(body) as { id?: string }).id;
      if (!id) return finish({ status: "error", error: "Resend não retornou ID do envio" });
      return finish({ status: "accepted", provider_id: id });
    } catch {
      return finish({ status: "error", error: "Falha de rede ao falar com o Resend" });
    }
  });

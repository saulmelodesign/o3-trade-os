// Admin-only Z-API configuration: view/save the instance id + webhook URL,
// and probe the current connection status. Secret tokens live in Lovable
// Cloud secrets — this page only exposes non-secret metadata.

import { createServerFn } from "@tanstack/react-start";
import { previewAdminAuth } from "@/lib/preview-auth-middleware";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function assertAdminMaster(context: { supabase: any; userId: string; previewAdmin?: boolean }) {
  if (context.previewAdmin) return;
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin_master",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin_master role required");
}

export const getZapiSettings = createServerFn({ method: "GET" })
  .middleware([previewAdminAuth])
  .handler(async ({ context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const { data } = await sb
      .from("zapi_settings")
      .select("id, instance_id, webhook_url, status, last_checked_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      settings: data,
      instanceIdFromSecret: Boolean(process.env.ZAPI_INSTANCE_ID),
      tokenFromSecret: Boolean(process.env.ZAPI_TOKEN),
      clientTokenFromSecret: Boolean(process.env.ZAPI_CLIENT_TOKEN),
    };
  });

export const saveZapiSettings = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        instance_id: z.string().min(1).nullable().optional(),
        webhook_url: z.string().url().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const { data: existing } = await sb
      .from("zapi_settings")
      .select("id")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      const { error } = await sb.from("zapi_settings").update(data).eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from("zapi_settings").insert(data);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const probeZapiStatus = createServerFn({ method: "POST" })
  .middleware([previewAdminAuth])
  .handler(async ({ context }) => {
    await assertAdminMaster(context);
    const instanceId = process.env.ZAPI_INSTANCE_ID;
    const token = process.env.ZAPI_TOKEN;
    const clientToken = process.env.ZAPI_CLIENT_TOKEN;
    if (!instanceId || !token) {
      return { ok: false, connected: false, error: "Secrets ZAPI_INSTANCE_ID/ZAPI_TOKEN não configurados" };
    }
    try {
      const res = await fetch(`https://api.z-api.io/instances/${instanceId}/token/${token}/status`, {
        headers: clientToken ? { "Client-Token": clientToken } : {},
      });
      const body = await res.text();
      let parsed: any = null;
      try { parsed = JSON.parse(body); } catch { /* raw text */ }
      const connected = Boolean(parsed?.connected ?? parsed?.session);
      const sb = await admin();
      const { data: existing } = await sb
        .from("zapi_settings")
        .select("id")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const payload = {
        status: connected ? "connected" : "disconnected",
        last_checked_at: new Date().toISOString(),
      };
      if (existing?.id) await sb.from("zapi_settings").update(payload).eq("id", existing.id);
      else await sb.from("zapi_settings").insert(payload);
      return { ok: res.ok, connected, raw: parsed ?? body };
    } catch (e: any) {
      return { ok: false, connected: false, error: e?.message ?? String(e) };
    }
  });

export const listRecentCreditUsage = createServerFn({ method: "GET" })
  .middleware([previewAdminAuth])
  .handler(async ({ context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const { data } = await sb
      .from("credit_usage")
      .select("id, user_id, action_type, credits_used, reference_type, reference_id, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    const total = (data ?? []).reduce((acc, r: any) => acc + Number(r.credits_used ?? 0), 0);
    return { items: data ?? [], total };
  });

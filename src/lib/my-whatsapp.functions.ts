import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { qrRenewBlocked } from "./seller-access";

type Ctx = { supabase: any; userId: string };
const UUID = /^[0-9a-f-]{36}$/i;

// A conexão é sempre resolvida pela sessão + membership; o navegador nunca escolhe instance/owner.
async function myConnection(sb: any, tenantId: string) {
  if (!UUID.test(tenantId)) throw new Error("Empresa inválida");
  const { data: mine } = await sb.rpc("my_membership", { _tenant: tenantId });
  if (!mine) throw new Error("Sem acesso a esta empresa");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: integ } = await supabaseAdmin.from("integrations").select("id,tenant_id,status,paused,phone,last_qr_at,last_error,is_central").eq("tenant_id", tenantId).eq("owner_membership_id", mine).maybeSingle();
  return { db: supabaseAdmin, integ, membershipId: mine as string };
}

export const getMyWhatsapp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => i)
  .handler(async ({ data, context }) => {
    const { db, integ } = await myConnection((context as Ctx).supabase, data.tenantId);
    if (!integ) return { assigned: false as const };
    const { loadCreds, instStatus, instDevice } = await import("./zapi-instance.server");
    const c = await loadCreds(db, integ.id);
    if (!c) return { assigned: false as const };
    const r = await instStatus(c).catch(() => null);
    const connected = !!r?.data?.connected;
    let phone = integ.phone as string | null;
    if (connected && !phone) { const d = await instDevice(c).catch(() => null); phone = d?.data?.phone ?? null; }
    await db.from("integrations").update({ status: connected ? "conectado" : "desconectado", paused: !connected, phone, last_error: connected ? null : r?.data?.error ?? (r ? null : "Provedor indisponível") }).eq("id", integ.id);
    return { assigned: true as const, connected, phone, providerReachable: !!r?.ok, detail: connected ? null : r?.data?.error ?? null };
  });

export const refreshMyQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => i)
  .handler(async ({ data, context }) => {
    const { db, integ } = await myConnection((context as Ctx).supabase, data.tenantId);
    if (!integ) throw new Error("Instância não atribuída. Peça ao administrador.");
    if (qrRenewBlocked(integ.last_qr_at, Date.now())) throw new Error("Aguarde alguns segundos para gerar outro QR");
    const { loadCreds, instQr } = await import("./zapi-instance.server");
    const c = await loadCreds(db, integ.id);
    if (!c) throw new Error("Instância não atribuída. Peça ao administrador.");
    await db.from("integrations").update({ last_qr_at: new Date().toISOString() }).eq("id", integ.id);
    const r = await instQr(c);
    if (r.data?.connected) return { connected: true, image: null };
    const img = r.data?.value;
    if (!r.ok || !img || !img.startsWith("data:image/")) throw new Error(`O provedor não devolveu um QR (${r.status})`);
    return { connected: false, image: img };
  });

export const disconnectMyWhatsapp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; confirm: true }) => { if (i.confirm !== true) throw new Error("Confirmação necessária"); return i; })
  .handler(async ({ data, context }) => {
    const { db, integ } = await myConnection((context as Ctx).supabase, data.tenantId);
    if (!integ) throw new Error("Instância não atribuída");
    const { loadCreds, instDisconnect } = await import("./zapi-instance.server");
    const c = await loadCreds(db, integ.id);
    if (!c) throw new Error("Instância não atribuída");
    const r = await instDisconnect(c);
    if (!r.ok) throw new Error(`O provedor recusou (${r.status})`);
    await db.from("integrations").update({ status: "desconectado", paused: true }).eq("id", integ.id);
    return { ok: true };
  });

// ---------- Master: atribuir instâncias aos vendedores ----------
async function admin(sb: any, tenantId: string) {
  if (!UUID.test(tenantId)) throw new Error("Empresa inválida");
  const { data } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin"] });
  if (!data) throw new Error("Só o administrador atribui instâncias");
}

export const listSellerConnections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => i)
  .handler(async ({ data, context }) => {
    await admin((context as Ctx).supabase, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: ms } = await db.from("memberships").select("id,user_id,role,status").eq("tenant_id", data.tenantId).eq("status", "active");
    const { data: ints } = await db.from("integrations").select("id,owner_membership_id,status,phone,instance_id").eq("tenant_id", data.tenantId).not("owner_membership_id", "is", null);
    const out = [];
    for (const m of ms ?? []) {
      const { data: u } = await db.auth.admin.getUserById(m.user_id);
      const i = (ints ?? []).find((x: any) => x.owner_membership_id === m.id);
      out.push({ membershipId: m.id, role: m.role, email: u?.user?.email ?? "—", connection: i ? { id: i.id, status: i.status, phone: i.phone, instanceHint: String(i.instance_id ?? "").slice(-4) } : null });
    }
    return out;
  });

export const assignSellerInstance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; membershipId: string; instanceId: string; token: string; clientToken: string }) => {
    if (!UUID.test(i.membershipId)) throw new Error("Usuário inválido");
    for (const v of [i.instanceId, i.token, i.clientToken]) if (!/^[A-Za-z0-9]{8,80}$/.test(String(v ?? "").trim())) throw new Error("Credencial em formato inválido");
    return { ...i, instanceId: i.instanceId.trim(), token: i.token.trim(), clientToken: i.clientToken.trim() };
  })
  .handler(async ({ data, context }) => {
    await admin((context as Ctx).supabase, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: m } = await db.from("memberships").select("id").eq("id", data.membershipId).eq("tenant_id", data.tenantId).maybeSingle();
    if (!m) throw new Error("Usuário não pertence a esta empresa");
    const { data: taken } = await db.from("integrations").select("id,owner_membership_id,is_central").eq("provider", "zapi").eq("instance_id", data.instanceId).maybeSingle();
    if (taken && (taken.is_central || taken.owner_membership_id !== data.membershipId)) throw new Error("Esta instância já está em uso por outra conexão");
    const centralId = process.env.ZAPI_INSTANCE_ID ?? "";
    if (centralId.includes(data.instanceId)) throw new Error("A instância central da Gabi não pode ser atribuída a vendedor");
    const { data: existing } = await db.from("integrations").select("id,webhook_secret").eq("owner_membership_id", data.membershipId).maybeSingle();
    let integ = existing;
    if (!integ) {
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const { data: ins, error } = await db.from("integrations").insert({ tenant_id: data.tenantId, provider: "zapi", mode: "real", status: "desconectado", paused: true, instance_id: data.instanceId, owner_membership_id: data.membershipId, is_central: false, ai_enabled: false, webhook_secret: secret }).select("id,webhook_secret").single();
      if (error) throw new Error(error.code === "23505" ? "Instância ou vendedor já possui conexão" : error.message);
      integ = ins;
    } else {
      await db.from("integrations").update({ instance_id: data.instanceId, phone: null }).eq("id", integ.id);
    }
    await db.from("integration_credentials").upsert({ integration_id: integ!.id, tenant_id: data.tenantId, instance_token: data.token, client_token: data.clientToken, updated_at: new Date().toISOString() });
    const { instSetWebhooks } = await import("./zapi-instance.server");
    const { publicBase } = await import("./invites.server");
    const wh = await instSetWebhooks({ instanceId: data.instanceId, token: data.token, clientToken: data.clientToken }, `${publicBase()}/api/public/revenue/webhook/${integ!.webhook_secret}`).catch(() => null);
    return { ok: true, webhookConfigured: !!wh?.ok };
  });

export const unassignSellerInstance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; integrationId: string }) => { if (!UUID.test(i.integrationId)) throw new Error("Conexão inválida"); return i; })
  .handler(async ({ data, context }) => {
    await admin((context as Ctx).supabase, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.from("integrations").delete().eq("id", data.integrationId).eq("tenant_id", data.tenantId).eq("is_central", false);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

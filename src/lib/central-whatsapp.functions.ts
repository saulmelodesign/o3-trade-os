import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { qrRenewBlocked } from "./seller-access";

const input = z.object({ tenantId: z.string().regex(/^[0-9a-f-]{36}$/i) });
type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient };

async function central(context: unknown, tenantId: string) {
  const sb = (context as Ctx).supabase;
  const { data: admin, error: roleError } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin"] });
  if (roleError || !admin) throw new Error("Somente o administrador conecta o número da Gabi");
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: tenant, error: tenantError } = await db.from("tenants").select("slug,is_demo").eq("id", tenantId).single();
  // As credenciais Z-API do servidor valem para uma única empresa: a de CENTRAL_TENANT_SLUG, se definido; nunca a demo.
  const owner = process.env.CENTRAL_TENANT_SLUG?.trim();
  if (tenantError || !tenant || tenant.is_demo || (owner && tenant.slug !== owner)) throw new Error("A instância central do WhatsApp pertence a outra empresa");
  const { data: integration, error } = await db.from("integrations")
    .select("id,mode,status,phone,last_qr_at,last_error")
    .eq("tenant_id", tenantId).eq("is_central", true).order("created_at").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!integration) throw new Error("Configure a instância central do WhatsApp primeiro");
  return { db, integration };
}

function configured() {
  return !!(process.env.ZAPI_INSTANCE_ID && process.env.ZAPI_TOKEN && process.env.ZAPI_CLIENT_TOKEN);
}

async function liveStatus(db: Awaited<ReturnType<typeof central>>["db"], integration: Awaited<ReturnType<typeof central>>["integration"]) {
  if (!configured()) return { configured: false, reachable: false, connected: false, phone: integration.phone, detail: "Credenciais Z-API ausentes no servidor" };
  const { getInstanceStatus, getInstanceDevice } = await import("./zapi.server");
  try {
    const result = await getInstanceStatus();
    if (!result.ok || typeof result.data?.connected !== "boolean") {
      return { configured: true, reachable: false, connected: false, phone: integration.phone, detail: `Z-API indisponível (${result.status})` };
    }
    const connected = result.data.connected;
    let phone = integration.phone;
    if (connected) {
      const device = await getInstanceDevice().catch(() => null);
      phone = device?.ok ? device.data?.phone ?? phone : phone;
    }
    await db.from("integrations").update({
      mode: connected ? "real" : integration.mode,
      status: connected ? "conectado" : integration.mode === "demo" ? "demo" : "desconectado",
      paused: !connected,
      phone,
      last_error: connected ? null : "Instância desconectada",
    }).eq("id", integration.id);
    return { configured: true, reachable: true, connected, phone, detail: connected ? null : "Aguardando leitura do QR Code" };
  } catch {
    return { configured: true, reachable: false, connected: false, phone: integration.phone, detail: "Não foi possível consultar a Z-API agora" };
  }
}

export const centralWhatsappStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => input.parse(i))
  .handler(async ({ data, context }) => {
    const { db, integration } = await central(context, data.tenantId);
    return liveStatus(db, integration);
  });

export const centralWhatsappQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => input.parse(i))
  .handler(async ({ data, context }) => {
    const { db, integration } = await central(context, data.tenantId);
    if (!configured()) throw new Error("Configure ID, token e Client-Token da instância central no servidor");
    const status = await liveStatus(db, integration);
    if (status.connected) return { connected: true, image: null as string | null };
    if (qrRenewBlocked(integration.last_qr_at, Date.now())) throw new Error("Aguarde 15 segundos para atualizar o QR Code");
    const { getInstanceQr } = await import("./zapi.server");
    const result = await getInstanceQr();
    if (result.data?.connected) return { connected: true, image: null as string | null };
    if (!result.ok) throw new Error(`Z-API não gerou o QR Code (${result.status})`);
    const value = result.data?.value;
    if (!value || value.length > 2_000_000) throw new Error("Z-API devolveu um QR Code inválido");
    const image = value.startsWith("data:image/png;base64,") ? value : /^[A-Za-z0-9+/=]+$/.test(value) ? `data:image/png;base64,${value}` : null;
    if (!image) throw new Error("Formato do QR Code não reconhecido");
    await db.from("integrations").update({ last_qr_at: new Date().toISOString() }).eq("id", integration.id);
    return { connected: false, image };
  });

// Remove o número da Gabi: desconecta o celular da instância central e esquece o número salvo.
export const centralWhatsappDisconnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => input.extend({ confirm: z.literal(true) }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, integration } = await central(context, data.tenantId);
    if (!configured()) throw new Error("Configure ID, token e Client-Token da instância central no servidor");
    const { disconnectInstance } = await import("./zapi.server");
    const result = await disconnectInstance();
    if (!result.ok) throw new Error(`A Z-API recusou a desconexão (${result.status})`);
    const { error } = await db.from("integrations").update({
      status: integration.mode === "demo" ? "demo" : "desconectado",
      paused: true,
      phone: null,
      last_error: "Número removido",
    }).eq("id", integration.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanAlertSettings } from "./alerts-core";

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Empresa inválida");

/** Contadores do menu: conversas esperando resposta (RLS limita vendedores às suas) e grupos de suporte sem resposta. */
export const navCounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: member } = await sb.rpc("is_tenant_member", { _tenant: data.tenantId });
    if (!member) return { conversas: 0, suporte: 0 };
    const { count } = await sb.from("conversations").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenantId).eq("is_group", false).eq("awaiting_reply", true);
    const { data: seller } = await sb.rpc("is_seller", { _tenant: data.tenantId });
    if (seller) return { conversas: count ?? 0, suporte: 0 };
    const [act, cats, convs] = await Promise.all([
      (sb.rpc as unknown as (fn: string, a: { _tenant: string }) => Promise<{ data: { chat_key: string; last_received_at: string | null; monitored: boolean }[] | null }>)("support_group_activity", { _tenant: data.tenantId }),
      sb.from("community_groups").select("chat_key").eq("tenant_id", data.tenantId).eq("category", "suporte"),
      sb.from("conversations").select("chat_key,last_message_at").eq("tenant_id", data.tenantId).eq("is_group", true).limit(500),
    ]);
    const support = new Set((cats.data ?? []).map((c) => c.chat_key));
    const lastAt = new Map((convs.data ?? []).map((c) => [c.chat_key, c.last_message_at]));
    // última mensagem do grupo é a última recebida = cliente esperando a equipe
    const suporte = (act.data ?? []).filter((g) => g.monitored && support.has(g.chat_key) && g.last_received_at && lastAt.get(g.chat_key) && Math.abs(new Date(lastAt.get(g.chat_key)!).getTime() - new Date(g.last_received_at).getTime()) < 2000).length;
    return { conversas: count ?? 0, suporte };
  });

export const getAlertSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
    const { data: t } = await context.supabase.from("tenants").select("settings").eq("id", data.tenantId).single();
    return cleanAlertSettings((t?.settings as { alerts?: unknown } | null)?.alerts);
  });

export const saveAlertSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, alerts: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
    const alerts = cleanAlertSettings(data.alerts);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: t } = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    const { error } = await db.from("tenants").update({ settings: { ...((t?.settings as Record<string, unknown> | null) ?? {}), alerts } as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return alerts;
  });

/** Prévia: manda agora o resumo do dia para admins e gestores (mesmo conteúdo do envio das 8h). */
export const sendDigestNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { sendDigest } = await import("./alerts.server");
    const { processEmailQueue } = await import("./email.server");
    // chave com horário: a prévia não bloqueia o envio automático do dia
    const queued = await sendDigest(db as never, data.tenantId, new Date(), `agora-${Date.now()}`);
    await processEmailQueue(10).catch(() => null);
    return { queued };
  });

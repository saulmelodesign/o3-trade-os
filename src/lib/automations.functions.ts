import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanFlow, flowProblems, type AutomationFlow } from "./automations-core";
import { idSchema } from "./ids";

// Fluxos ficam em tenants.settings.communicationAutomationDrafts (rascunhos e "em revisão"; nada envia sozinho ainda).
const KEY = "communicationAutomationDrafts";

async function checkAccess(context: unknown, tenantId: string, manage = false) {
  const sb = (context as { supabase: import("@supabase/supabase-js").SupabaseClient }).supabase;
  const [{ data: member }, { data: seller }] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }), sb.rpc("is_seller", { _tenant: tenantId }),
  ]);
  if (!member || seller) throw new Error("Sem acesso a Automações");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores editam automações");
  }
}

/** Lê e converte rascunhos antigos (um e-mail de texto) para o formato de etapas. */
function savedFlows(settings: Record<string, unknown>): AutomationFlow[] {
  const raw = settings[KEY];
  return Array.isArray(raw) ? raw.map(cleanFlow).filter((x): x is AutomationFlow => !!x) : [];
}

async function readSettings(tenantId: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: tenant, error } = await db.from("tenants").select("settings").eq("id", tenantId).single();
  if (error) throw new Error(error.message);
  return { db, settings: (tenant.settings as Record<string, unknown> | null) ?? {} };
}

export const listAutomationDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema }).parse(i))
  .handler(async ({ data, context }) => {
    await checkAccess(context, data.tenantId);
    const { settings } = await readSettings(data.tenantId);
    return savedFlows(settings);
  });

export const saveAutomationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, flow: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    await checkAccess(context, data.tenantId, true);
    const flow = cleanFlow(data.flow);
    if (!flow) throw new Error("Fluxo inválido");
    if (flow.status === "em_revisao") {
      const problems = flowProblems(flow);
      if (problems.length) throw new Error(problems[0]);
    }
    const { db, settings } = await readSettings(data.tenantId);
    const flows = savedFlows(settings);
    if (flows.length >= 30 && !flows.some((d) => d.id === flow.id)) throw new Error("Limite de 30 fluxos");
    const saved: AutomationFlow = { ...flow, updatedAt: new Date().toISOString() };
    const next = flows.some((d) => d.id === saved.id) ? flows.map((d) => (d.id === saved.id ? saved : d)) : [...flows, saved];
    const atomic = await db.rpc("change_automation_draft", { _tenant: data.tenantId, _flow: saved, _delete: false });
    if (!atomic.error) return saved;
    if (!["PGRST202", "42883"].includes(atomic.error.code)) throw new Error(atomic.error.message);
    // Compatibilidade enquanto a migração 0027 não estiver aplicada.
    const { error } = await db.from("tenants").update({ settings: { ...settings, [KEY]: next } as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return saved;
  });

export const deleteAutomationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: z.string().max(80) }).parse(i))
  .handler(async ({ data, context }) => {
    await checkAccess(context, data.tenantId, true);
    const { db, settings } = await readSettings(data.tenantId);
    const next = savedFlows(settings).filter((d) => d.id !== data.id);
    const atomic = await db.rpc("change_automation_draft", { _tenant: data.tenantId, _flow: { id: data.id }, _delete: true });
    if (!atomic.error) return { ok: true };
    if (!["PGRST202", "42883"].includes(atomic.error.code)) throw new Error(atomic.error.message);
    const { error } = await db.from("tenants").update({ settings: { ...settings, [KEY]: next } as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

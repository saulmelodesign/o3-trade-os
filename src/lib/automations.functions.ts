import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AUTOMATION_MODELS, type AutomationDraft } from "./automations-core";
import { idSchema } from "./ids";

const uuid = idSchema;
const draftSchema = z.object({
  id: z.string().max(80), modelKey: z.string().max(40), name: z.string().trim().min(1).max(120),
  delay: z.number().int().min(0).max(365), unit: z.string().max(30),
  subject: z.string().trim().min(1).max(250), body: z.string().trim().min(1).max(12000),
  threshold: z.number().int().min(1).max(100000000).nullable(),
  status: z.enum(["rascunho", "em_revisao"]), updatedAt: z.string().max(40),
});

async function checkAccess(context: unknown, tenantId: string) {
  const sb = (context as { supabase: import("@supabase/supabase-js").SupabaseClient }).supabase;
  const [{ data: member }, { data: seller }] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }), sb.rpc("is_seller", { _tenant: tenantId }),
  ]);
  if (!member || seller) throw new Error("Sem acesso a Automações");
}

function savedDrafts(settings: Record<string, unknown>): AutomationDraft[] {
  const raw = settings.communicationAutomationDrafts;
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => draftSchema.safeParse(x)).filter((x) => x.success).map((x) => x.data as AutomationDraft);
}

export const listAutomationDrafts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await checkAccess(context, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: tenant, error } = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    if (error) throw new Error(error.message);
    return savedDrafts((tenant.settings as Record<string, unknown> | null) ?? {});
  });

export const saveAutomationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, draft: draftSchema }).parse(i))
  .handler(async ({ data, context }) => {
    await checkAccess(context, data.tenantId);
    const model = AUTOMATION_MODELS.find((m) => m.key === data.draft.modelKey);
    if (!model) throw new Error("Modelo desconhecido");
    if (model.key === "pix" && data.draft.status === "em_revisao") throw new Error("Conecte os eventos de Pix antes de solicitar a revisão");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: tenant, error: readError } = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    if (readError) throw new Error(readError.message);
    const settings = (tenant.settings as Record<string, unknown> | null) ?? {};
    const drafts = savedDrafts(settings);
    if (drafts.length >= 30 && !drafts.some((d) => d.id === data.draft.id)) throw new Error("Limite de 30 rascunhos");
    const draft: AutomationDraft = { ...data.draft, updatedAt: new Date().toISOString() };
    const next = drafts.some((d) => d.id === draft.id) ? drafts.map((d) => d.id === draft.id ? draft : d) : [...drafts, draft];
    const { error } = await db.from("tenants").update({ settings: { ...settings, communicationAutomationDrafts: next } as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return draft;
  });

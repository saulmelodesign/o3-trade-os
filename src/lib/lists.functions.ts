import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanSavedList, engagementLabel, matchesSavedList, type SavedList } from "./engagement-core";

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Empresa inválida");
type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient };

async function staff(context: unknown, tenantId: string, manage = false) {
  const sb = (context as Ctx).supabase;
  const { data: member } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenantId });
  if (!member || seller) throw new Error("Sem acesso");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
  }
}

/** Listas salvas com quantos leads cada uma tem agora. */
export const listSavedLists = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId);
    const { tenantSavedLists, savedListMembers } = await import("./engagement.server");
    const lists = await tenantSavedLists(null, data.tenantId);
    const members = await savedListMembers(data.tenantId, lists);
    return lists.map((l) => ({ ...l, count: members.get(l.id)?.size ?? 0 }));
  });

/** Prévia ao montar a lista: quantos entram e alguns nomes, sem salvar. */
export const previewSavedList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, list: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId);
    const l = cleanSavedList({ ...data.list, name: "prévia" });
    if (!l) return { count: 0, sample: [] as string[] };
    const { leadEngagement } = await import("./engagement.server");
    const all = await leadEngagement(data.tenantId);
    const now = Date.now();
    const ids = [...all.values()].filter((e) => matchesSavedList(e.facts, l, now)).map((e) => e.facts.id);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: names } = ids.length ? await db.from("contacts").select("name").eq("tenant_id", data.tenantId).in("id", ids.slice(0, 5)) : { data: [] };
    return { count: ids.length, sample: (names ?? []).map((n) => n.name as string) };
  });

async function writeLists(tenantId: string, mutate: (ls: SavedList[]) => SavedList[]) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: t } = await db.from("tenants").select("settings").eq("id", tenantId).single();
  const settings = (t?.settings as Record<string, unknown> | null) ?? {};
  const lists = mutate(Array.isArray(settings.lists) ? (settings.lists as SavedList[]) : []);
  const { error } = await db.from("tenants").update({ settings: { ...settings, lists } as never }).eq("id", tenantId);
  if (error) throw new Error(error.message);
  return lists;
}

export const saveSavedList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, list: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId, true);
    const l = cleanSavedList(data.list);
    if (!l) throw new Error("Dê um nome para a lista");
    if (!l.conditions.length) throw new Error("Adicione ao menos uma condição");
    await writeLists(data.tenantId, (ls) => { if (ls.length >= 50 && !ls.some((x) => x.id === l.id)) throw new Error("Limite de 50 listas"); return ls.some((x) => x.id === l.id) ? ls.map((x) => (x.id === l.id ? l : x)) : [...ls, l]; });
    return l;
  });

export const deleteSavedList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, id: z.string().max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId, true);
    await writeLists(data.tenantId, (ls) => ls.filter((x) => x.id !== data.id));
    return { ok: true };
  });

/** Engajamento dos leads informados (lista do CRM e ficha do lead). */
export const leadEngagementFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: uuid, ids: z.array(z.string().regex(/^[0-9a-f-]{36}$/i)).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId);
    if (!data.ids.length) return {} as Record<string, { score: number; label: string; tone: string; parts: Record<string, number>; lastOpenAt: string | null; lastClickAt: string | null; pages: string[]; forms: string[] }>;
    const { leadEngagement } = await import("./engagement.server");
    const m = await leadEngagement(data.tenantId, data.ids);
    return Object.fromEntries([...m.values()].map((e) => { const t = engagementLabel(e.score); return [e.facts.id, { score: e.score, label: t.label, tone: t.tone, parts: e.parts, lastOpenAt: e.facts.lastOpenAt, lastClickAt: e.facts.lastClickAt, pages: e.facts.pages.slice(0, 8), forms: [...new Set(e.facts.forms)].slice(0, 5) }]; }));
  });

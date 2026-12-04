import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { idSchema } from "./ids";
import { normalizeEmail, normalizePhone } from "./crm-core";
import {
  NATIVE_PROPERTIES, PRESET_PROPERTIES, PRESET_VERSION, cleanPropertyValue, domainFrom, fold, lifecycleKey,
  missingForStage, onlyDigits, slugKey, ufFrom, validCnpj, type CrmEntity, type PropertyType,
} from "./crm-properties-core";

// Propriedades do CRM (painel estilo HubSpot): definição dos campos, valores por registro,
// campos nativos editáveis no mesmo painel e regra de campos exigidos por etapa do negócio.

type DB = SupabaseClient<Database>;
export type PropertyField = {
  id: string; tenant_id: string; entity_type: CrmEntity; internal_name: string; label: string; multiple: boolean; required: boolean;
  archived: boolean; created_at: string; field_type: PropertyType; group_name: string; position: number; description: string | null;
  required_stage_ids: string[]; source_label: string | null; read_only: boolean;
};
export type PropertyOption = { id: string; tenant_id: string; crm_field_id: string | null; internal_name: string; label: string; position: number; in_forms: boolean; archived: boolean };
type ValueRow = { tenant_id: string; field_id: string; record_id: string; value: string[]; updated_at: string };
type T<R> = { Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] };
type PDB = { public: { Tables: { crm_select_fields: T<PropertyField>; select_field_options: T<PropertyOption>; crm_select_values: T<ValueRow> }; Views: Record<string, never>; Functions: Record<string, never>; Enums: Record<string, never>; CompositeTypes: Record<string, never> } };

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const pdb = async () => (await admin()) as unknown as SupabaseClient<PDB>;
const raw = async () => (await admin()) as unknown as SupabaseClient;
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
const entityOf = (x: unknown): CrmEntity => { if (x !== "contact" && x !== "company" && x !== "deal") throw new Error("Tipo de registro inválido"); return x; };
const TABLE: Record<CrmEntity, "contacts" | "companies" | "deals"> = { contact: "contacts", company: "companies", deal: "deals" };

async function access(sb: DB, tenantId: string, manager = false) {
  const [m, s, r] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }),
    sb.rpc("is_seller", { _tenant: tenantId }),
    manager ? sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] }) : Promise.resolve({ data: true, error: null }),
  ]);
  if (m.error || !m.data || s.data) throw new Error("Sem acesso ao CRM desta empresa");
  if (manager && (r.error || !r.data)) throw new Error("Somente administradores e gestores configuram propriedades");
}

async function recordExists(tenantId: string, entity: CrmEntity, id: string) {
  const r = await (await raw()).from(TABLE[entity]).select("id").eq("tenant_id", tenantId).eq("id", id).maybeSingle();
  fail(r.error);
  if (!r.data) throw new Error("Registro não encontrado nesta empresa");
}

/** Instala ou completa os campos da planilha do HubSpot sem duplicar (chaves fixas). */
export async function ensureCrmPresets(tenantId: string) {
  const a = await admin();
  const t = await a.from("tenants").select("settings").eq("id", tenantId).single(); fail(t.error);
  const settings = (t.data?.settings ?? {}) as Record<string, unknown>;
  if (Number(settings.crmPropertiesPreset ?? 0) >= PRESET_VERSION) return;
  const db = await pdb();
  const [existing, stages] = await Promise.all([
    db.from("crm_select_fields").select("*").eq("tenant_id", tenantId),
    a.from("stages").select("id,name").eq("tenant_id", tenantId),
  ]);
  fail(existing.error); fail(stages.error);
  const stageIds = (names?: string[]) => (stages.data ?? []).filter((s) => names?.some((n) => fold(n) === fold(s.name))).map((s) => s.id);
  let pos = 0;
  for (const p of PRESET_PROPERTIES) {
    pos += 10;
    const found = existing.data?.find((f) => f.entity_type === p.entity && f.internal_name === p.key);
    const base = { field_type: p.type, group_name: p.group, position: pos, source_label: p.hubspot ?? null, read_only: !!p.readOnly };
    let id = found?.id;
    if (found) {
      const r = await db.from("crm_select_fields").update({ ...base, field_type: found.field_type === "select" && p.type !== "multiselect" ? found.field_type : base.field_type, multiple: p.type === "multiselect" }).eq("id", found.id); fail(r.error);
    } else {
      const r = await db.from("crm_select_fields").insert({ tenant_id: tenantId, entity_type: p.entity, internal_name: p.key, label: p.label.slice(0, 120), description: p.description ?? null, multiple: p.type === "multiselect", required_stage_ids: stageIds(p.requiredIn), ...base }).select("id").single();
      if (r.error) throw new Error(`Não foi possível criar a propriedade "${p.label}": ${r.error.message}`);
      id = r.data!.id;
    }
    if (p.options?.length && id) {
      const cur = await db.from("select_field_options").select("internal_name,label,position").eq("crm_field_id", id); fail(cur.error);
      const have = cur.data ?? [];
      let next = have.reduce((m, o) => Math.max(m, o.position), -1) + 1;
      const rows = p.options.filter((o) => !have.some((h) => fold(h.label) === fold(o))).map((o) => ({ tenant_id: tenantId, crm_field_id: id!, internal_name: uniqueKey(slugKey(o), have.map((h) => h.internal_name)), label: o, position: next++ }));
      for (const r of rows) have.push({ internal_name: r.internal_name, label: r.label, position: r.position });
      if (rows.length) { const r = await db.from("select_field_options").insert(rows); fail(r.error); }
    }
  }
  const u = await a.from("tenants").update({ settings: { ...settings, crmPropertiesPreset: PRESET_VERSION } as never }).eq("id", tenantId); fail(u.error);
}
function uniqueKey(k: string, taken: string[]) { let s = k.slice(0, 110) || "opcao", i = 2; while (taken.includes(s)) s = `${k.slice(0, 105)}_${i++}`; return s; }

async function loadFields(tenantId: string, entity: CrmEntity) {
  const db = await pdb();
  const f = await db.from("crm_select_fields").select("*").eq("tenant_id", tenantId).eq("entity_type", entity).order("position").order("created_at"); fail(f.error);
  const ids = (f.data ?? []).map((x) => x.id);
  const o = ids.length ? await db.from("select_field_options").select("*").eq("tenant_id", tenantId).in("crm_field_id", ids).order("position") : { data: [] as PropertyOption[], error: null };
  fail(o.error);
  return { fields: f.data ?? [], options: o.data ?? [] };
}
const defOf = (f: PropertyField, options: PropertyOption[]) => ({ label: f.label, type: f.field_type, options: options.filter((o) => o.crm_field_id === f.id) });

/** Campos (com opções) e, se houver registro, os valores dele. Negócio traz também as datas de entrada em cada etapa. */
export const getRecordProperties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), entity: entityOf(i.entity), recordId: i.recordId ? idSchema.parse(i.recordId) : null }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    if (data.recordId) await recordExists(data.tenantId, data.entity, data.recordId);
    const { fields, options } = await loadFields(data.tenantId, data.entity);
    let values: Record<string, string[]> = {};
    let stageDates: { stage_id: string; name: string; position: number; entered_at: string | null }[] = [];
    if (data.recordId) {
      const v = await (await pdb()).from("crm_select_values").select("field_id,value").eq("tenant_id", data.tenantId).eq("record_id", data.recordId); fail(v.error);
      values = Object.fromEntries((v.data ?? []).map((r) => [r.field_id, r.value]));
      if (data.entity === "deal") {
        const a = await admin();
        const d = await a.from("deals").select("pipeline_id").eq("tenant_id", data.tenantId).eq("id", data.recordId).single(); fail(d.error);
        const [st, h] = await Promise.all([
          a.from("stages").select("id,name,position").eq("tenant_id", data.tenantId).eq("pipeline_id", d.data!.pipeline_id!).order("position"),
          a.from("deal_stage_history").select("to_stage_id,changed_at").eq("tenant_id", data.tenantId).eq("deal_id", data.recordId).order("changed_at"),
        ]);
        fail(st.error); fail(h.error);
        stageDates = (st.data ?? []).map((s) => ({ stage_id: s.id, name: s.name, position: s.position, entered_at: h.data?.find((x) => x.to_stage_id === s.id)?.changed_at ?? null }));
      }
    }
    return { fields, options, values, stageDates };
  });

/** Grava o valor de uma propriedade personalizada (validado pelo tipo do campo). */
export const saveRecordProperty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), recordId: idSchema.parse(i.recordId), fieldId: idSchema.parse(i.fieldId), value: i.value as unknown }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const db = await pdb();
    const f = await db.from("crm_select_fields").select("*").eq("tenant_id", data.tenantId).eq("id", data.fieldId).single(); fail(f.error);
    const field = f.data!;
    if (field.archived) throw new Error("Propriedade arquivada");
    if (field.read_only) throw new Error("Propriedade somente leitura (vem da importação)");
    await recordExists(data.tenantId, field.entity_type, data.recordId);
    const opts = await db.from("select_field_options").select("*").eq("crm_field_id", field.id); fail(opts.error);
    const prev = await db.from("crm_select_values").select("value").eq("tenant_id", data.tenantId).eq("field_id", field.id).eq("record_id", data.recordId).maybeSingle(); fail(prev.error);
    const def = { label: field.label, type: field.field_type, options: (opts.data ?? []).filter((o) => !o.archived || prev.data?.value.includes(o.internal_name)) };
    const value = cleanPropertyValue(def, data.value);
    if (!value.length) {
      if (field.required) throw new Error(`${field.label}: preenchimento obrigatório`);
      const r = await db.from("crm_select_values").delete().eq("tenant_id", data.tenantId).eq("field_id", field.id).eq("record_id", data.recordId); fail(r.error);
    } else {
      const r = await db.from("crm_select_values").upsert({ tenant_id: data.tenantId, field_id: field.id, record_id: data.recordId, value, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,field_id,record_id" }); fail(r.error);
    }
    await (await admin()).from("activities").insert({ tenant_id: data.tenantId, kind: "property", actor_id: context.userId, description: `${field.label} atualizado`, ...(field.entity_type === "deal" ? { deal_id: data.recordId } : field.entity_type === "contact" ? { contact_id: data.recordId } : {}) });
    return { value };
  });

/** Edita um campo nativo do contato ou da empresa pelo painel (o negócio usa updateDeal). */
export const saveNativeProperty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), entity: entityOf(i.entity), recordId: idSchema.parse(i.recordId), key: String(i.key ?? ""), value: i.value == null ? "" : String(i.value).trim() }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const def = NATIVE_PROPERTIES[data.entity].find((n) => n.key === data.key);
    if (!def || def.readOnly || data.entity === "deal") throw new Error("Campo não editável aqui");
    const v = data.value;
    const now = new Date().toISOString();
    if (data.entity === "company") {
      const patch: Record<string, unknown> = { updated_at: now };
      switch (data.key) {
        case "name": if (!v) throw new Error("Informe o nome da empresa"); patch.name = v.slice(0, 200); break;
        case "domain": if (v && !domainFrom(v)) throw new Error("URL do site inválida"); patch.domain = v ? domainFrom(v) : null; break;
        case "segment": patch.segment = v || null; break;
        case "cnpj": { const d = onlyDigits(v); if (v && !validCnpj(d)) throw new Error("CNPJ inválido"); patch.cnpj = v ? d : null; break; }
        case "legal_name": patch.legal_name = v.slice(0, 300) || null; break;
        case "city": patch.city = v.slice(0, 120) || null; break;
        case "state": { const uf = ufFrom(v); if (v && !uf) throw new Error("Use a sigla do estado (ex.: SP)"); patch.state = uf; break; }
        case "employees": { const n = v ? Number(v) : null; if (n !== null && (!Number.isInteger(n) || n < 0)) throw new Error("Número de funcionários inválido"); patch.employees = n; break; }
        case "description": patch.description = v.slice(0, 10000) || null; break;
        default: throw new Error("Campo não editável aqui");
      }
      const r = await (sb as unknown as SupabaseClient).from("companies").update(patch).eq("tenant_id", data.tenantId).eq("id", data.recordId).select("id").single(); fail(r.error);
      return { ok: true };
    }
    // contato
    if (["email", "phone", "whatsapp"].includes(data.key)) {
      const channel = data.key === "email" ? "email" : data.key === "whatsapp" ? "whatsapp" : "phone";
      const value = !v ? null : channel === "email" ? normalizeEmail(v) : normalizePhone(v);
      if (v && !value) throw new Error(channel === "email" ? "E-mail inválido" : "Telefone inválido");
      if (value) {
        const other = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).eq("channel", channel).eq("normalized_value", value).maybeSingle();
        if (other.data && other.data.contact_id !== data.recordId) throw new Error(`Este ${channel === "email" ? "e-mail" : "telefone"} já pertence a outro lead. Use "Unificar lead".`);
        if (other.data) return { ok: true };
      }
      const del = await sb.from("contact_identities").delete().eq("tenant_id", data.tenantId).eq("contact_id", data.recordId).eq("channel", channel); fail(del.error);
      if (value) { const ins = await sb.from("contact_identities").insert({ tenant_id: data.tenantId, contact_id: data.recordId, channel, normalized_value: value }); fail(ins.error); }
      return { ok: true };
    }
    const patch: Record<string, unknown> = { updated_at: now };
    switch (data.key) {
      case "name": if (!v) throw new Error("Informe o nome"); patch.name = v.slice(0, 200); break;
      case "role": patch.role = v.slice(0, 200) || null; break;
      case "lifecycle": { const k = lifecycleKey(v); if (!k) throw new Error("Fase do ciclo de vida inválida"); patch.lifecycle = k; break; }
      case "score": { const n = Number(v || 0); if (!Number.isInteger(n)) throw new Error("Pontuação inválida"); patch.score = n; break; }
      case "opted_out": patch.opted_out_at = v === "true" ? now : null; break;
      case "owner_id": {
        if (v) { idSchema.parse(v); const m = await sb.from("memberships").select("id").eq("tenant_id", data.tenantId).eq("user_id", v).eq("status", "active").maybeSingle(); if (!m.data) throw new Error("Escolha um usuário ativo desta empresa"); }
        patch.owner_id = v || null; break;
      }
      default: throw new Error("Campo não editável aqui");
    }
    const r = await (sb as unknown as SupabaseClient).from("contacts").update(patch).eq("tenant_id", data.tenantId).eq("id", data.recordId).select("id").single(); fail(r.error);
    return { ok: true };
  });

/** Campos exigidos pela etapa de destino que ainda estão vazios neste negócio. */
export async function dealStageMissing(tenantId: string, dealId: string, stageId: string) {
  const db = await pdb();
  const f = await db.from("crm_select_fields").select("id,label,required_stage_ids,archived,field_type").eq("tenant_id", tenantId).eq("entity_type", "deal").contains("required_stage_ids", [stageId]); fail(f.error);
  if (!f.data?.length) return [];
  const v = await db.from("crm_select_values").select("field_id,value").eq("tenant_id", tenantId).eq("record_id", dealId).in("field_id", f.data.map((x) => x.id)); fail(v.error);
  return missingForStage(f.data as never, Object.fromEntries((v.data ?? []).map((r) => [r.field_id, r.value])), stageId);
}

export const checkDealStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), dealId: idSchema.parse(i.dealId), stageId: idSchema.parse(i.stageId) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    return { missing: (await dealStageMissing(data.tenantId, data.dealId, data.stageId)).map((f) => f.id) };
  });

/** Criar ou editar a definição de uma propriedade (Configurações → Propriedades). */
export const savePropertyDefinition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId), id: i.id ? idSchema.parse(i.id) : null, entity: entityOf(i.entity),
    label: String(i.label ?? "").trim().slice(0, 120), type: String(i.type ?? "text") as PropertyType, group: String(i.group ?? "").trim().slice(0, 80) || "Informações adicionais",
    description: String(i.description ?? "").trim().slice(0, 500) || null, position: Number.isFinite(Number(i.position)) ? Math.trunc(Number(i.position)) : null,
    requiredStageIds: Array.isArray(i.requiredStageIds) ? i.requiredStageIds.map((x) => idSchema.parse(x)) : [],
    archived: i.archived === true, options: Array.isArray(i.options) ? i.options.map((x) => String(x).trim()).filter(Boolean).slice(0, 100) : [],
  }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    if (!data.label) throw new Error("Informe o nome da propriedade");
    const types: PropertyType[] = ["text", "textarea", "number", "currency", "date", "datetime", "boolean", "phone", "email", "url", "cnpj", "select", "multiselect"];
    if (!types.includes(data.type)) throw new Error("Tipo de campo inválido");
    const db = await pdb();
    if (data.requiredStageIds.length) {
      if (data.entity !== "deal") throw new Error("Só negócios têm etapas");
      const st = await (await admin()).from("stages").select("id").eq("tenant_id", data.tenantId).in("id", data.requiredStageIds); fail(st.error);
      if ((st.data ?? []).length !== data.requiredStageIds.length) throw new Error("Etapa inválida");
    }
    const row = { label: data.label, group_name: data.group, description: data.description, required_stage_ids: data.requiredStageIds, archived: data.archived, ...(data.position !== null ? { position: data.position } : {}) };
    if (data.id) {
      const cur = await db.from("crm_select_fields").select("*").eq("tenant_id", data.tenantId).eq("id", data.id).single(); fail(cur.error);
      if (cur.data!.entity_type !== data.entity) throw new Error("Tipo de registro inválido");
      // O tipo só muda entre tipos compatíveis com o valor gravado (texto ↔ texto longo, seleção única → múltipla).
      const okChange = cur.data!.field_type === data.type || (["text", "textarea"].includes(cur.data!.field_type) && ["text", "textarea"].includes(data.type)) || (cur.data!.field_type === "select" && data.type === "multiselect");
      if (!okChange) throw new Error("Não dá para trocar o tipo desta propriedade; crie outra");
      const r = await db.from("crm_select_fields").update({ ...row, field_type: data.type, multiple: data.type === "multiselect" }).eq("id", data.id).select("*").single(); fail(r.error);
      return r.data!;
    }
    if (["select", "multiselect"].includes(data.type) && !data.options.length) throw new Error("Informe pelo menos uma opção");
    const taken = await db.from("crm_select_fields").select("internal_name").eq("tenant_id", data.tenantId).eq("entity_type", data.entity); fail(taken.error);
    const key = uniqueKey(slugKey(data.label), (taken.data ?? []).map((x) => x.internal_name)).slice(0, 64);
    const r = await db.from("crm_select_fields").insert({ tenant_id: data.tenantId, entity_type: data.entity, internal_name: key, field_type: data.type, multiple: data.type === "multiselect", position: data.position ?? 5000, ...row }).select("*").single(); fail(r.error);
    if (data.options.length && ["select", "multiselect"].includes(data.type)) {
      const keys: string[] = [];
      const o = await db.from("select_field_options").insert(data.options.map((label, position) => { const k = uniqueKey(slugKey(label), keys); keys.push(k); return { tenant_id: data.tenantId, crm_field_id: r.data!.id, internal_name: k, label, position }; })); fail(o.error);
    }
    return r.data!;
  });

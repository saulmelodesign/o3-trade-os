import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { combineSelectValues } from "./select-fields-core";

export type SelectEntity = "contact" | "company" | "deal";
export type SelectOption = { id?: string; internal_name: string; label: string; position: number; in_forms: boolean; archived: boolean; usage_count?: number };
export type SelectField = { id: string; tenant_id: string; entity_type: SelectEntity; internal_name: string; label: string; multiple: boolean; required: boolean; archived: boolean; created_at: string };
type ValueRow = { tenant_id: string; field_id: string; record_id: string; value: string[]; updated_at: string };
type OptionRow = SelectOption & { id: string; tenant_id: string; crm_field_id: string | null; process_field_id: string | null; created_at: string };
type T<R> = { Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] };
type SelectDB = { public: { Tables: { crm_select_fields: T<SelectField>; select_field_options: T<OptionRow>; crm_select_values: T<ValueRow> }; Views: Record<string, never>; Functions: { select_option_counts: { Args: { _tenant: string; _kind: string; _field: string }; Returns: { internal_name: string; usage_count: number }[] }; save_select_options: { Args: { _tenant: string; _kind: string; _field: string; _options: Json }; Returns: void } }; Enums: Record<string, never>; CompositeTypes: Record<string, never> } };
const isSelectType = (f: SelectField) => { const t = (f as SelectField & { field_type?: string }).field_type; return !t || t === "select" || t === "multiselect"; };
const db = async () => { const { supabaseAdmin } = await import("@/integrations/supabase/client.server"); return supabaseAdmin as unknown as SupabaseClient<SelectDB>; };
const userDb = (sb: SupabaseClient<Database>) => sb as unknown as SupabaseClient<SelectDB>;
const uuid = (x: unknown) => { if (typeof x !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)) throw new Error("Identificador inválido"); return x; };
const entity = (x: unknown): SelectEntity => { if (x !== "contact" && x !== "company" && x !== "deal") throw new Error("Tipo de registro inválido"); return x; };
const clean = (x: unknown, max = 120) => typeof x === "string" ? x.trim().slice(0, max) : "";
const error = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
async function access(sb: SupabaseClient<Database>, tenantId: string, manager = false) {
  const [member, seller, role] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }),
    sb.rpc("is_seller", { _tenant: tenantId }),
    manager ? sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] }) : Promise.resolve({ data: true, error: null }),
  ]);
  if (member.error || seller.error || role.error || !member.data || seller.data || !role.data) throw new Error(manager ? "Somente administradores e gestores configuram campos" : "Sem acesso aos campos desta empresa");
}
async function fieldFor(tenantId: string, fieldId: string) {
  const r = await (await db()).from("crm_select_fields").select("*").eq("tenant_id", tenantId).eq("id", fieldId).single(); error(r.error);
  return r.data!;
}
async function recordExists(tenantId: string, recordId: string, type: SelectEntity) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = type === "contact" ? await supabaseAdmin.from("contacts").select("id").eq("tenant_id", tenantId).eq("id", recordId).maybeSingle()
    : type === "company" ? await supabaseAdmin.from("companies").select("id").eq("tenant_id", tenantId).eq("id", recordId).maybeSingle()
      : await supabaseAdmin.from("deals").select("id").eq("tenant_id", tenantId).eq("id", recordId).maybeSingle();
  error(r.error);
  if (!r.data) throw new Error("Registro não encontrado nesta empresa");
}

export const getCrmSelectFields = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; entity: SelectEntity; recordId?: string }) => ({ tenantId: uuid(i.tenantId), entity: entity(i.entity), recordId: i.recordId ? uuid(i.recordId) : null }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    if (data.recordId) await recordExists(data.tenantId, data.recordId, data.entity);
    const fields = await (await db()).from("crm_select_fields").select("*").eq("tenant_id", data.tenantId).eq("entity_type", data.entity).order("created_at"); error(fields.error);
    if (fields.data) fields.data = fields.data.filter(isSelectType);
    const ids = (fields.data ?? []).map(f => f.id);
    if (!ids.length) return { fields: [] as SelectField[], options: [] as OptionRow[], values: [] as ValueRow[] };
    const [options, values] = await Promise.all([
      (await db()).from("select_field_options").select("*").eq("tenant_id", data.tenantId).in("crm_field_id", ids).order("position"),
      data.recordId ? (await db()).from("crm_select_values").select("*").eq("tenant_id", data.tenantId).eq("record_id", data.recordId).in("field_id", ids) : Promise.resolve({ data: [] as ValueRow[], error: null }),
    ]);
    error(options.error); error(values.error);
    return { fields: fields.data ?? [], options: options.data ?? [], values: values.data ?? [] };
  });

export const saveCrmSelectField = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id?: string; entity: SelectEntity; internalName?: string; label: string; multiple?: boolean; required?: boolean; archived?: boolean }) => ({
    tenantId: uuid(i.tenantId), id: i.id ? uuid(i.id) : null, entity: entity(i.entity), internalName: clean(i.internalName, 64), label: clean(i.label), multiple: !!i.multiple, required: !!i.required, archived: !!i.archived,
  }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    if (!data.label) throw new Error("Informe o rótulo do campo");
    if (data.id) {
      const old = await fieldFor(data.tenantId, data.id);
      if (old.entity_type !== data.entity) throw new Error("Tipo de campo inválido");
      const r = await (await db()).from("crm_select_fields").update({ label: data.label, required: data.required, archived: data.archived }).eq("id", data.id).eq("tenant_id", data.tenantId).select("*").single(); error(r.error);
      return r.data!;
    }
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(data.internalName)) throw new Error("Nome interno deve começar com letra e conter apenas letras minúsculas, números ou _");
    const r = await (await db()).from("crm_select_fields").insert({ tenant_id: data.tenantId, entity_type: data.entity, internal_name: data.internalName, label: data.label, multiple: data.multiple, required: data.required }).select("*").single(); error(r.error);
    return r.data!;
  });

export const getSelectOptions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; kind: "crm" | "process"; fieldId: string }) => ({ tenantId: uuid(i.tenantId), kind: i.kind === "process" ? "process" : "crm", fieldId: uuid(i.fieldId) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const column = data.kind === "crm" ? "crm_field_id" : "process_field_id";
    const [options, counts] = await Promise.all([
      userDb(context.supabase).from("select_field_options").select("*").eq("tenant_id", data.tenantId).eq(column, data.fieldId).order("position"),
      userDb(context.supabase).rpc("select_option_counts", { _tenant: data.tenantId, _kind: data.kind, _field: data.fieldId }),
    ]);
    error(options.error); error(counts.error);
    const usage = new Map((counts.data ?? []).map(x => [x.internal_name, Number(x.usage_count)]));
    return (options.data ?? []).map(x => ({ ...x, usage_count: usage.get(x.internal_name) ?? 0 }));
  });

export const saveSelectOptions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; kind: "crm" | "process"; fieldId: string; options: SelectOption[] }) => ({
    tenantId: uuid(i.tenantId), kind: i.kind === "process" ? "process" : "crm", fieldId: uuid(i.fieldId),
    options: (Array.isArray(i.options) ? i.options : []).slice(0, 101).map((x, position) => ({ internal_name: clean(x.internal_name), label: clean(x.label), position, in_forms: !!x.in_forms, archived: !!x.archived })),
  }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const r = await userDb(context.supabase).rpc("save_select_options", { _tenant: data.tenantId, _kind: data.kind, _field: data.fieldId, _options: data.options as unknown as Json }); error(r.error);
    return { ok: true };
  });

export const saveCrmSelectValue = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; fieldId: string; recordId: string; value: string[] }) => ({ tenantId: uuid(i.tenantId), fieldId: uuid(i.fieldId), recordId: uuid(i.recordId), value: Array.isArray(i.value) ? i.value.map(x => clean(x)) : [] }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const field = await fieldFor(data.tenantId, data.fieldId);
    if (field.archived) throw new Error("Campo arquivado");
    await recordExists(data.tenantId, data.recordId, field.entity_type);
    const chosen = [...new Set(data.value.filter(Boolean))];
    if (field.required && !chosen.length) throw new Error("Preenchimento obrigatório");
    if (!field.multiple && chosen.length > 1) throw new Error("Escolha apenas uma opção");
    const [options, previous] = await Promise.all([
      (await db()).from("select_field_options").select("internal_name,archived").eq("tenant_id", data.tenantId).eq("crm_field_id", field.id),
      (await db()).from("crm_select_values").select("value").eq("tenant_id", data.tenantId).eq("field_id", field.id).eq("record_id", data.recordId).maybeSingle(),
    ]);
    error(options.error); error(previous.error);
    const existing = new Set(previous.data?.value ?? []);
    if (chosen.some(v => !(options.data ?? []).some(o => o.internal_name === v && (!o.archived || existing.has(v))))) throw new Error("Opção não disponível");
    const saved = await (await db()).from("crm_select_values").upsert({ tenant_id: data.tenantId, field_id: field.id, record_id: data.recordId, value: chosen, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,field_id,record_id" }); error(saved.error);
    return { ok: true };
  });

// Called only by the public-page server functions after resolving a published page's tenant.
export async function publicContactSelectFields(tenantId: string, fieldIds: string[]) {
  if (!fieldIds.length) return [];
  const fields = await (await db()).from("crm_select_fields").select("*").eq("tenant_id", tenantId).eq("entity_type", "contact").eq("archived", false).in("id", fieldIds); error(fields.error);
  // Desde a 0026 o catálogo tem outros tipos; formulário público só usa campos de seleção.
  if (fields.data) fields.data = fields.data.filter(isSelectType);
  const ids = (fields.data ?? []).map(f => f.id);
  if (!ids.length) return [];
  const options = await (await db()).from("select_field_options").select("crm_field_id,internal_name,label,position").eq("tenant_id", tenantId).eq("in_forms", true).eq("archived", false).in("crm_field_id", ids).order("position"); error(options.error);
  return (fields.data ?? []).map(f => ({ id: f.id, label: f.label, multiple: f.multiple, required: f.required, options: (options.data ?? []).filter(o => o.crm_field_id === f.id).map(o => ({ internal_name: o.internal_name, label: o.label })) }));
}

export async function savePublicContactSelectValues(tenantId: string, contactId: string, custom: Record<string, string[]>, fields: Awaited<ReturnType<typeof publicContactSelectFields>>) {
  const rows: ValueRow[] = [];
  for (const f of fields) {
    const chosen = [...new Set((custom[f.id] ?? []).filter(Boolean))];
    if (f.required && !chosen.length) throw new Error(`Preencha ${f.label}`);
    if (!f.multiple && chosen.length > 1) throw new Error(`Escolha uma opção para ${f.label}`);
    if (chosen.some(v => !f.options.some(o => o.internal_name === v))) throw new Error(`Opção inválida em ${f.label}`);
    if (chosen.length) rows.push({ tenant_id: tenantId, field_id: f.id, record_id: contactId, value: chosen, updated_at: new Date().toISOString() });
  }
  if (rows.length) { const r = await (await db()).from("crm_select_values").upsert(rows, { onConflict: "tenant_id,field_id,record_id" }); error(r.error); }
}

// Preserve configurable lead choices when two contact records are unified.
export async function mergeContactSelectValues(tenantId: string, keepId: string, dropId: string) {
  const client = await db();
  const { data: dropped, error: readError } = await client.from("crm_select_values").select("*").eq("tenant_id", tenantId).eq("record_id", dropId);
  error(readError);
  if (!dropped?.length) return;
  const fieldIds = dropped.map(row => row.field_id);
  const [kept, fields] = await Promise.all([
    client.from("crm_select_values").select("*").eq("tenant_id", tenantId).eq("record_id", keepId).in("field_id", fieldIds),
    client.from("crm_select_fields").select("id,multiple").eq("tenant_id", tenantId).eq("entity_type", "contact").in("id", fieldIds),
  ]);
  error(kept.error); error(fields.error);
  const rows = dropped.filter(row => fields.data?.some(field => field.id === row.field_id)).map(row => {
    const current = kept.data?.find(value => value.field_id === row.field_id)?.value ?? [];
    const multiple = fields.data?.find(field => field.id === row.field_id)?.multiple;
    return { tenant_id: tenantId, field_id: row.field_id, record_id: keepId,
      value: combineSelectValues(current, row.value, !!multiple), updated_at: new Date().toISOString() };
  });
  if (rows.length) { const saved = await client.from("crm_select_values").upsert(rows, { onConflict: "tenant_id,field_id,record_id" }); error(saved.error); }
}

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import { idSchema } from "./ids";
import { normalizeEmail, normalizePhone } from "./crm-core";
import { cleanPropertyValue, domainFrom, fold, lifecycleKey, matchOption, OPT, onlyDigits, parseDateLoose, parseDateTimeLoose, parseNumberBR, slugKey, ufFrom, validCnpj, type CrmEntity } from "./crm-properties-core";
import { ASSOC_ID_KEYS, ASSOC_KEYS, ownerName, splitIds, stageHistory } from "./hubspot-import-core";
import { ensureCrmPresets, type PropertyField, type PropertyOption } from "./crm-properties.functions";

// Importador do HubSpot (Configurações → Importar do HubSpot). Cada lote chega já lido no navegador
// (cabeçalho → valor) com o mapeamento de colunas. Grava por hubspot_id (reimportar atualiza),
// liga empresa/contato/negócio pelos IDs do HubSpot e resolve ligações pendentes quando o outro lado chega.

type Row = Record<string, string>;
export type ImportResult = { index: number; action: "criar" | "atualizar" | "erro"; id?: string; name?: string; warnings: string[]; error?: string };
type Ctx = {
  t: string; db: SupabaseClient; dry: boolean; userId: string;
  fields: PropertyField[]; options: PropertyOption[]; ownerMap: Record<string, string>;
  stages: { id: string; name: string; pipeline_id: string; is_won: boolean; is_lost: boolean }[]; pipelines: { id: string; name: string; is_default: boolean }[];
};

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

async function managerAccess(sb: SupabaseClient, tenantId: string) {
  const [m, s, r] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: tenantId }), sb.rpc("is_seller", { _tenant: tenantId }),
    sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] }),
  ]);
  if (m.error || !m.data || s.data || r.error || !r.data) throw new Error("Somente administradores e gestores importam dados");
}

/** Dados de apoio para a tela: campos, etapas e usuários ativos (para o de-para de proprietários). */
export const importContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), entity: (["contact", "company", "deal"].includes(String(i.entity)) ? i.entity : "contact") as CrmEntity }))
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    const { supabaseAdmin: a } = await import("@/integrations/supabase/client.server");
    const db = a as unknown as SupabaseClient;
    const [f, st, m] = await Promise.all([
      db.from("crm_select_fields").select("id,label,source_label,archived,field_type,internal_name").eq("tenant_id", data.tenantId).eq("entity_type", data.entity).order("position"),
      db.from("stages").select("id,name,pipeline_id,position,pipeline:pipelines(name)").eq("tenant_id", data.tenantId).order("position"),
      a.from("memberships").select("user_id").eq("tenant_id", data.tenantId).eq("status", "active"),
    ]);
    fail(f.error); fail(st.error); fail(m.error);
    const ids = (m.data ?? []).map((x) => x.user_id);
    const p = ids.length ? await a.from("profiles").select("id,display_name,email").in("id", ids) : { data: [] as { id: string; display_name: string | null; email: string | null }[], error: null };
    return {
      fields: (f.data ?? []) as { id: string; label: string; source_label: string | null; archived: boolean; field_type: string; internal_name: string }[],
      stages: ((st.data ?? []) as unknown as { id: string; name: string; pipeline_id: string; pipeline: { name: string } | { name: string }[] | null }[]).map((x) => ({ id: x.id, name: x.name, pipeline_id: x.pipeline_id, pipeline: (Array.isArray(x.pipeline) ? x.pipeline[0]?.name : x.pipeline?.name) ?? null })),
      users: (p.data ?? []).map((u) => ({ id: u.id, name: u.display_name || u.email || u.id.slice(0, 8), email: u.email })),
    };
  });

export const importHubspotRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => {
    const rows = Array.isArray(i.rows) ? (i.rows as unknown[]).slice(0, 60).map((r) => Object.fromEntries(Object.entries((r ?? {}) as Record<string, unknown>).map(([k, v]) => [String(k).slice(0, 400), String(v ?? "").slice(0, 20000)]))) : [];
    const mapping = Object.fromEntries(Object.entries((i.mapping ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
    const ownerMap = Object.fromEntries(Object.entries((i.ownerMap ?? {}) as Record<string, unknown>).map(([k, v]) => [k, v ? idSchema.parse(v) : ""]));
    return { tenantId: idSchema.parse(i.tenantId), entity: (["contact", "company", "deal"].includes(String(i.entity)) ? i.entity : "contact") as CrmEntity, rows, mapping, ownerMap, dryRun: i.dryRun !== false, start: Math.max(0, Number(i.start) || 0) };
  })
  .handler(async ({ data, context }) => {
    await managerAccess(context.supabase as unknown as SupabaseClient, data.tenantId);
    await ensureCrmPresets(data.tenantId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as SupabaseClient;
    const t = data.tenantId;
    const [f, o, st, pp, mem] = await Promise.all([
      db.from("crm_select_fields").select("*").eq("tenant_id", t).eq("entity_type", data.entity),
      db.from("select_field_options").select("*").eq("tenant_id", t).not("crm_field_id", "is", null),
      db.from("stages").select("id,name,pipeline_id,is_won,is_lost,position").eq("tenant_id", t).order("position"),
      db.from("pipelines").select("id,name,is_default").eq("tenant_id", t),
      db.from("memberships").select("user_id").eq("tenant_id", t).eq("status", "active"),
    ]);
    fail(f.error); fail(o.error); fail(st.error); fail(pp.error); fail(mem.error);
    const active = new Set((mem.data ?? []).map((x: { user_id: string }) => x.user_id));
    for (const v of Object.values(data.ownerMap)) if (v && !active.has(v)) throw new Error("Proprietário escolhido não é um usuário ativo desta empresa");
    const ctx: Ctx = { t, db, dry: data.dryRun, userId: context.userId, fields: f.data ?? [], options: o.data ?? [], ownerMap: data.ownerMap, stages: st.data ?? [], pipelines: pp.data ?? [] };
    const results: ImportResult[] = [];
    for (let i = 0; i < data.rows.length; i++) {
      const index = data.start + i;
      const warnings: string[] = [];
      try {
        const r = data.entity === "company" ? await importCompany(ctx, data.rows[i], data.mapping, warnings)
          : data.entity === "contact" ? await importContact(ctx, data.rows[i], data.mapping, warnings)
            : await importDeal(ctx, data.rows[i], data.mapping, warnings);
        results.push({ index, ...r, warnings });
      } catch (e) {
        results.push({ index, action: "erro", warnings, error: (e as Error).message });
      }
    }
    return { results };
  });

// ---------- comum ----------
function pick(row: Row, mapping: Record<string, string>) {
  const native: Record<string, string> = {};
  const props: { field: string; value: string; col: string }[] = [];
  const stageDates: { stageId: string; value: string }[] = [];
  let pipeline = "";
  for (const [col, target] of Object.entries(mapping)) {
    const v = (row[col] ?? "").trim();
    if (!v || target === "skip") continue;
    if (target.startsWith("native:")) native[target.slice(7)] = v;
    else if (target.startsWith("prop:")) props.push({ field: target.slice(5), value: v, col });
    else if (target.startsWith("stage:")) stageDates.push({ stageId: target.slice(6), value: v });
    else if (target === "pipeline") pipeline = v;
  }
  return { native, props, stageDates, pipeline };
}

function owner(ctx: Ctx, raw: string | undefined, warnings: string[]) {
  if (!raw) return undefined;
  const key = Object.keys(ctx.ownerMap).find((k) => fold(k) === fold(raw) || fold(ownerName(k)) === fold(ownerName(raw)));
  if (key === undefined) { warnings.push(`Proprietário "${raw}" sem correspondência: fica sem dono`); return null; }
  return ctx.ownerMap[key] || null;
}

/** Valores das propriedades: valida, cria opções que faltam e devolve as linhas a gravar. */
async function propValues(ctx: Ctx, props: { field: string; value: string }[], warnings: string[]) {
  const out: { field: PropertyField; value: string[] }[] = [];
  for (const p of props) {
    const field = ctx.fields.find((x) => x.id === p.field);
    if (!field) continue;
    if (ASSOC_ID_KEYS.has(field.internal_name)) { const ids = splitIds(p.value); if (ids.length) out.push({ field, value: ids }); continue; }
    let opts = ctx.options.filter((x) => x.crm_field_id === field.id);
    if (field.field_type === "select" || field.field_type === "multiselect") {
      const parts = field.field_type === "multiselect" ? p.value.split(";").map((x) => x.trim()).filter(Boolean) : [p.value];
      for (const part of parts) {
        if (opts.some((x) => fold(x.label) === fold(part) || fold(x.internal_name) === fold(part))) continue;
        warnings.push(`Opção nova em ${field.label}: "${part}"`);
        if (!ctx.dry) {
          const pos = opts.reduce((m, x) => Math.max(m, x.position), -1) + 1;
          let key = slugKey(part).slice(0, 110) || "opcao"; let n = 2; while (opts.some((x) => x.internal_name === key)) key = `${slugKey(part).slice(0, 100)}_${n++}`;
          const ins = await ctx.db.from("select_field_options").insert({ tenant_id: ctx.t, crm_field_id: field.id, internal_name: key, label: part.slice(0, 120), position: pos }).select("*").single(); fail(ins.error);
          ctx.options.push(ins.data as PropertyOption);
        } else ctx.options.push({ id: `dry-${part}`, tenant_id: ctx.t, crm_field_id: field.id, internal_name: slugKey(part), label: part, position: 999, in_forms: true, archived: false });
        opts = ctx.options.filter((x) => x.crm_field_id === field.id);
      }
    }
    try { const v = cleanPropertyValue({ label: field.label, type: field.field_type, options: opts }, p.value, { lenient: true }); if (v.length) out.push({ field, value: v }); }
    catch (e) { warnings.push((e as Error).message); }
  }
  return out;
}

async function writeProps(ctx: Ctx, recordId: string, vals: { field: PropertyField; value: string[] }[]) {
  if (ctx.dry || !vals.length) return;
  const r = await ctx.db.from("crm_select_values").upsert(vals.map((v) => ({ tenant_id: ctx.t, field_id: v.field.id, record_id: recordId, value: v.value, updated_at: new Date().toISOString() })), { onConflict: "tenant_id,field_id,record_id" }); fail(r.error);
}

async function fieldOf(ctx: Ctx, entity: CrmEntity, key: string) {
  const r = await ctx.db.from("crm_select_fields").select("id").eq("tenant_id", ctx.t).eq("entity_type", entity).eq("internal_name", key).maybeSingle(); fail(r.error);
  return (r.data as { id: string } | null)?.id ?? null;
}
async function byHubspot(ctx: Ctx, table: string, ids: string[]) {
  if (!ids.length) return [] as { id: string; hubspot_id: string }[];
  const r = await ctx.db.from(table).select("id,hubspot_id").eq("tenant_id", ctx.t).in("hubspot_id", ids); fail(r.error);
  return (r.data ?? []) as { id: string; hubspot_id: string }[];
}

// ---------- empresas ----------
async function importCompany(ctx: Ctx, row: Row, mapping: Record<string, string>, warnings: string[]) {
  const { native: n, props } = pick(row, mapping);
  const hub = n.hubspot_id && /^\d+$/.test(n.hubspot_id) ? n.hubspot_id : null;
  const domain = domainFrom(n.domain);
  let cnpj: string | null = n.cnpj ? onlyDigits(n.cnpj) : null;
  if (cnpj && !validCnpj(cnpj)) { warnings.push(`CNPJ inválido ignorado (${n.cnpj})`); cnpj = null; }
  const state = n.state ? ufFrom(n.state) : null;
  if (n.state && !state) warnings.push(`Estado "${n.state}" não é uma UF do Brasil: ignorado`);
  const name = (n.name || domain || "").slice(0, 200);
  if (!name) throw new Error("Sem nome da empresa nem domínio");
  let existing: { id: string } | null = null;
  if (hub) existing = (await byHubspot(ctx, "companies", [hub]))[0] ?? null;
  if (!existing && domain) { const r = await ctx.db.from("companies").select("id").eq("tenant_id", ctx.t).ilike("domain", domain).limit(1).maybeSingle(); existing = r.data as { id: string } | null; }
  if (!existing && cnpj) { const r = await ctx.db.from("companies").select("id").eq("tenant_id", ctx.t).eq("cnpj", cnpj).limit(1).maybeSingle(); existing = r.data as { id: string } | null; }
  const segment = n.segment ? matchOption(OPT.segmento, n.segment) ?? n.segment : undefined;
  const rowData: Record<string, unknown> = {
    name, ...(hub ? { hubspot_id: hub } : {}), ...(domain ? { domain } : {}), ...(segment ? { segment } : {}), ...(cnpj ? { cnpj } : {}),
    ...(n.legal_name ? { legal_name: n.legal_name.slice(0, 300) } : {}), ...(n.city ? { city: n.city.slice(0, 120) } : {}), ...(state ? { state } : {}),
    ...(n.employees && parseNumberBR(n.employees) !== null ? { employees: Math.round(parseNumberBR(n.employees)!) } : {}),
    ...(n.description ? { description: n.description.slice(0, 10000) } : {}), updated_at: new Date().toISOString(),
  };
  const created = n.created_at ? parseDateTimeLoose(n.created_at) : null;
  const vals = await propValues(ctx, props, warnings);
  if (ctx.dry) return { action: existing ? "atualizar" as const : "criar" as const, id: existing?.id, name };
  let id = existing?.id;
  if (id) { const r = await ctx.db.from("companies").update(rowData).eq("id", id); fail(r.error); }
  else { const r = await ctx.db.from("companies").insert({ tenant_id: ctx.t, ...rowData, ...(created ? { created_at: created } : {}) }).select("id").single(); fail(r.error); id = (r.data as { id: string }).id; }
  await writeProps(ctx, id!, vals);
  if (hub) await resolvePendingCompany(ctx, id!, hub);
  return { action: existing ? "atualizar" as const : "criar" as const, id, name };
}

/** Contatos e negócios importados antes desta empresa ganham a ligação agora. */
async function resolvePendingCompany(ctx: Ctx, companyId: string, hub: string) {
  for (const [entity, key, table] of [["contact", ASSOC_KEYS.contact.companyIds, "contacts"], ["deal", ASSOC_KEYS.deal.companyId, "deals"]] as const) {
    const fid = await fieldOf(ctx, entity, key);
    if (!fid) continue;
    const v = await ctx.db.from("crm_select_values").select("record_id").eq("tenant_id", ctx.t).eq("field_id", fid).contains("value", [hub]); fail(v.error);
    const ids = (v.data ?? []).map((x: { record_id: string }) => x.record_id);
    if (ids.length) { const u = await ctx.db.from(table).update({ company_id: companyId }).eq("tenant_id", ctx.t).in("id", ids).is("company_id", null); fail(u.error); }
  }
}

// ---------- contatos ----------
async function importContact(ctx: Ctx, row: Row, mapping: Record<string, string>, warnings: string[]) {
  const { native: n, props } = pick(row, mapping);
  const hub = n.hubspot_id && /^\d+$/.test(n.hubspot_id) ? n.hubspot_id : null;
  const surname = props.find((p) => ctx.fields.find((f) => f.id === p.field)?.internal_name === "sobrenome")?.value ?? "";
  const email = n.email ? normalizeEmail(n.email) : null;
  if (n.email && !email) warnings.push(`E-mail inválido ignorado (${n.email})`);
  const phone = n.phone ? normalizePhone(n.phone) : null;
  const whats = n.whatsapp ? normalizePhone(n.whatsapp) : null;
  const name = [n.name, surname && surname !== "." ? surname : ""].filter(Boolean).join(" ").trim().slice(0, 200) || email || (phone ? `+${phone}` : "") || "Contato sem nome";
  let existing: { id: string } | null = null;
  if (hub) existing = (await byHubspot(ctx, "contacts", [hub]))[0] ?? null;
  for (const [ch, v] of [["email", email], ["phone", phone]] as const) {
    if (existing || !v) continue;
    const r = await ctx.db.from("contact_identities").select("contact_id").eq("tenant_id", ctx.t).eq("channel", ch).eq("normalized_value", v).maybeSingle();
    if (r.data) existing = { id: (r.data as { contact_id: string }).contact_id };
  }
  const lifecycle = n.lifecycle ? lifecycleKey(n.lifecycle) : null;
  if (n.lifecycle && !lifecycle) warnings.push(`Fase do ciclo de vida "${n.lifecycle}" desconhecida: fica Lead`);
  const ownerId = owner(ctx, n.owner_id, warnings);
  const score = n.score ? parseNumberBR(n.score) : null;
  const rowData: Record<string, unknown> = {
    name, ...(hub ? { hubspot_id: hub } : {}), ...(n.role ? { role: n.role.slice(0, 200) } : {}), ...(lifecycle ? { lifecycle } : {}),
    ...(ownerId !== undefined ? { owner_id: ownerId } : {}), ...(score !== null ? { score: Math.round(score) } : {}),
    ...(n.opted_out && ["true", "sim", "1"].includes(fold(n.opted_out)) ? { opted_out_at: new Date().toISOString() } : {}),
    updated_at: new Date().toISOString(),
  };
  const created = n.created_at ? parseDateTimeLoose(n.created_at) : null;
  const vals = await propValues(ctx, props, warnings);
  // Empresa principal pelo ID do HubSpot; sem ID, pelo nome.
  const compIds = vals.find((v) => v.field.internal_name === ASSOC_KEYS.contact.companyIds)?.value ?? [];
  const compName = vals.find((v) => v.field.internal_name === ASSOC_KEYS.contact.companyName)?.value[0] ?? vals.find((v) => v.field.internal_name === "nome_da_empresa")?.value[0];
  let companyId: string | null = null;
  if (compIds.length) { companyId = (await byHubspot(ctx, "companies", compIds.slice(0, 1)))[0]?.id ?? null; if (!companyId) warnings.push(`Empresa ${compIds[0]} ainda não importada: a ligação entra quando ela chegar`); }
  if (!companyId && !compIds.length && compName) {
    const r = await ctx.db.from("companies").select("id").eq("tenant_id", ctx.t).ilike("name", compName.replace(/[%_]/g, "")).limit(1).maybeSingle();
    companyId = (r.data as { id: string } | null)?.id ?? null;
    if (!companyId && !ctx.dry) { const c = await ctx.db.from("companies").insert({ tenant_id: ctx.t, name: compName.slice(0, 200) }).select("id").single(); fail(c.error); companyId = (c.data as { id: string }).id; }
  }
  if (ctx.dry) return { action: existing ? "atualizar" as const : "criar" as const, id: existing?.id, name };
  let id = existing?.id;
  if (id) { const r = await ctx.db.from("contacts").update({ ...rowData, ...(companyId ? { company_id: companyId } : {}) }).eq("id", id); fail(r.error); }
  else { const r = await ctx.db.from("contacts").insert({ tenant_id: ctx.t, source_first: "Importação HubSpot", ...rowData, ...(companyId ? { company_id: companyId } : {}), ...(created ? { created_at: created } : {}) }).select("id").single(); fail(r.error); id = (r.data as { id: string }).id; }
  for (const [channel, v] of [["email", email], ["phone", phone], ["whatsapp", whats]] as const) {
    if (!v) continue;
    const other = await ctx.db.from("contact_identities").select("contact_id").eq("tenant_id", ctx.t).eq("channel", channel).eq("normalized_value", v).maybeSingle();
    const owner = (other.data as { contact_id: string } | null)?.contact_id;
    if (owner && owner !== id) { warnings.push(`${channel === "email" ? "E-mail" : "Telefone"} ${v} já pertence a outro contato: não ligado`); continue; }
    if (!owner) { const ins = await ctx.db.from("contact_identities").insert({ tenant_id: ctx.t, contact_id: id, channel, normalized_value: v }); fail(ins.error); }
  }
  await writeProps(ctx, id!, vals);
  if (hub) await resolvePendingContact(ctx, id!, hub);
  return { action: existing ? "atualizar" as const : "criar" as const, id, name };
}

/** Negócios importados antes deste contato ganham a ligação agora. */
async function resolvePendingContact(ctx: Ctx, contactId: string, hub: string) {
  const fid = await fieldOf(ctx, "deal", ASSOC_KEYS.deal.contactIds);
  if (!fid) return;
  const v = await ctx.db.from("crm_select_values").select("record_id,value").eq("tenant_id", ctx.t).eq("field_id", fid).contains("value", [hub]); fail(v.error);
  for (const r of (v.data ?? []) as { record_id: string; value: string[] }[]) {
    const isPrimary = r.value[0] === hub;
    const ex = await ctx.db.from("deal_contacts").select("contact_id").eq("tenant_id", ctx.t).eq("deal_id", r.record_id).eq("contact_id", contactId).maybeSingle();
    if (!ex.data) { const ins = await ctx.db.from("deal_contacts").insert({ tenant_id: ctx.t, deal_id: r.record_id, contact_id: contactId, is_primary: isPrimary }); fail(ins.error); }
    if (isPrimary) { const u = await ctx.db.from("deals").update({ primary_contact_id: contactId }).eq("tenant_id", ctx.t).eq("id", r.record_id).is("primary_contact_id", null); fail(u.error); }
  }
}

// ---------- negócios ----------
async function importDeal(ctx: Ctx, row: Row, mapping: Record<string, string>, warnings: string[]) {
  const { native: n, props, stageDates, pipeline } = pick(row, mapping);
  const hub = n.hubspot_id && /^\d+$/.test(n.hubspot_id) ? n.hubspot_id : null;
  const title = (n.title ?? "").slice(0, 200);
  if (!title) throw new Error("Sem nome do negócio");
  const pipe = (pipeline && ctx.pipelines.find((p) => fold(p.name) === fold(pipeline))) || ctx.pipelines.find((p) => p.is_default) || ctx.pipelines[0];
  if (!pipe) throw new Error("Nenhum pipeline configurado");
  const stage = n.stage_id ? ctx.stages.find((s) => s.pipeline_id === pipe.id && fold(s.name) === fold(n.stage_id)) : ctx.stages.find((s) => s.pipeline_id === pipe.id);
  if (!stage) throw new Error(`Etapa "${n.stage_id}" não existe no pipeline ${pipe.name}`);
  type Existing = { id: string; stage_id: string };
  let existing: Existing | null = null;
  if (hub) { const r = await ctx.db.from("deals").select("id,stage_id").eq("tenant_id", ctx.t).eq("hubspot_id", hub).maybeSingle(); fail(r.error); existing = (r.data as Existing | null) ?? null; }
  const ownerId = owner(ctx, n.owner_id, warnings);
  let ownerLabel: string | null = null;
  if (ownerId) { const p = await ctx.db.from("profiles").select("display_name,email").eq("id", ownerId).maybeSingle(); ownerLabel = (p.data as { display_name: string | null; email: string | null } | null)?.display_name ?? null; }
  const num = (v?: string) => (v ? parseNumberBR(v) : null);
  const mrr = num(n.mrr_amount), setup = num(n.setup_amount);
  const close = n.expected_close_at ? parseDateLoose(n.expected_close_at) : null;
  const created = n.created_at ? parseDateTimeLoose(n.created_at) : null;
  const closed = stage.is_won || stage.is_lost;
  const loss = n.loss_reason ? matchOption(OPT.motivoPerdido, n.loss_reason) ?? n.loss_reason : null;
  const source = n.source ? matchOption(OPT.origem, n.source) ?? n.source : null;
  const vals = await propValues(ctx, props, warnings);
  const contactHubs = vals.find((v) => v.field.internal_name === ASSOC_KEYS.deal.contactIds)?.value ?? [];
  const companyHub = vals.find((v) => v.field.internal_name === ASSOC_KEYS.deal.companyId)?.value[0];
  const contacts = await byHubspot(ctx, "contacts", contactHubs);
  const company = companyHub ? (await byHubspot(ctx, "companies", [companyHub]))[0] : undefined;
  const missingC = contactHubs.filter((h) => !contacts.some((c) => c.hubspot_id === h));
  if (missingC.length) warnings.push(`${missingC.length} contato(s) ainda não importado(s): a ligação entra quando chegarem`);
  if (companyHub && !company) warnings.push(`Empresa ${companyHub} ainda não importada: a ligação entra quando ela chegar`);
  const primary = contactHubs.map((h) => contacts.find((c) => c.hubspot_id === h)).find(Boolean);
  const rowData: Record<string, unknown> = {
    title, pipeline_id: pipe.id, stage_id: stage.id, ...(hub ? { hubspot_id: hub } : {}),
    ...(mrr !== null ? { mrr_amount: mrr, amount: mrr } : {}), ...(setup !== null ? { setup_amount: setup } : {}),
    ...(close ? (closed ? { closed_at: close, expected_close_at: close } : { expected_close_at: close }) : {}),
    ...(ownerId !== undefined ? { owner_id: ownerId, owner_name: ownerLabel } : {}), ...(source ? { source } : {}), ...(loss ? { loss_reason: loss } : {}),
    ...(company ? { company_id: company.id } : {}), ...(primary ? { primary_contact_id: primary.id } : {}), updated_at: new Date().toISOString(),
  };
  if (ctx.dry) return { action: existing ? "atualizar" as const : "criar" as const, id: existing?.id, name: title };
  let id = existing?.id;
  if (id) { const r = await ctx.db.from("deals").update(rowData).eq("id", id); fail(r.error); }
  else { const r = await ctx.db.from("deals").insert({ tenant_id: ctx.t, currency: "BRL", ...rowData, ...(created ? { created_at: created } : {}) }).select("id").single(); fail(r.error); id = (r.data as { id: string }).id; }
  for (const [i, c] of contactHubs.map((h) => contacts.find((x) => x.hubspot_id === h)).filter((x): x is { id: string; hubspot_id: string } => !!x).entries()) {
    const ex = await ctx.db.from("deal_contacts").select("contact_id").eq("tenant_id", ctx.t).eq("deal_id", id).eq("contact_id", c.id).maybeSingle();
    if (!ex.data) { const ins = await ctx.db.from("deal_contacts").insert({ tenant_id: ctx.t, deal_id: id, contact_id: c.id, is_primary: i === 0 }); fail(ins.error); }
  }
  await writeProps(ctx, id!, vals);
  // Histórico de etapas pelas datas "Date entered" do HubSpot (substitui o registro automático da carga).
  // Só as datas das etapas do pipeline deste negócio (o arquivo traz colunas de todos os pipelines).
  const entries = stageDates.map((s) => ({ stageId: s.stageId, at: parseDateTimeLoose(s.value) ?? "" })).filter((e) => e.at && ctx.stages.some((s) => s.id === e.stageId && s.pipeline_id === pipe.id));
  if (entries.length) {
    const hist = stageHistory(entries, stage.id, created ?? new Date().toISOString());
    const del = await ctx.db.from("deal_stage_history").delete().eq("tenant_id", ctx.t).eq("deal_id", id); fail(del.error);
    const statusOf = (sid: string | null) => { const s = ctx.stages.find((x) => x.id === sid); return !s ? null : s.is_won ? "ganho" : s.is_lost ? "perdido" : "aberto"; };
    const ins = await ctx.db.from("deal_stage_history").insert(hist.map((h) => ({ tenant_id: ctx.t, deal_id: id, from_stage_id: h.from, to_stage_id: h.to, from_status: statusOf(h.from), to_status: statusOf(h.to), changed_at: h.at, actor_id: ctx.userId })));
    fail(ins.error);
  }
  return { action: existing ? "atualizar" as const : "criar" as const, id, name: title };
}

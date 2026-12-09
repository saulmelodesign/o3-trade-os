import {initialRevenue,moneyTotals} from "./crm-display";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  ACTIVE_MEETING_STATUSES,
  isAddressComplete,
  missingAddressFields,
  normalizeEmail,
  normalizePhone,
  periodSince,
  type AddressFields,
  type Period,
} from "./crm-core";
import { contactFunnel, dailySeries, GOOD_FIT_SCORE, sdrQuickAddError } from "./mvp-insights";

import { numberOrNull } from "./process-core";

type DB = SupabaseClient<Database>;
const PAGE = 20;

async function assertMember(sb: DB, tenantId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) throw new Error("Empresa inválida");
  const { data, error } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (error || !data) throw new Error("Sem acesso a esta empresa");
}

/** undefined = não mexe; "" ou null = limpa (vazio ≠ zero). */
function optMoney(v: unknown): number | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const n = Number(v);
  return numberOrNull(n);
}

function str(v: unknown, max = 500): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

type Scope = { tenantId: string; period?: Period; companyId?: string | null;sort:string;archived:boolean;pipelineId:string|null };
function scopeInput(i: unknown): Scope {
  const o = (i ?? {}) as Record<string, unknown>;
  const period = (["all", "7d", "30d", "90d"].includes(o.period as string) ? o.period : "all") as Period;
  return { tenantId: str(o.tenantId, 64), period, companyId: o.companyId ? str(o.companyId, 64) : null,sort:['name_asc','name_desc','oldest','amount_desc'].includes(String(o.sort))?String(o.sort):'newest',archived:o.archived===true,pipelineId:str(o.pipelineId,64)||null };
}

// Escopos compartilhados: o painel e as listas usam exatamente estas consultas.
function leadsQuery(sb: DB, s: Scope, opts: { count: "exact"; head?: boolean }) {
  let q = sb.from("contacts").select("id,name,role,score,source_last,created_at,company:companies(id,name)", opts).eq("tenant_id", s.tenantId);
  q=s.archived?q.not('archived_at','is',null):q.is('archived_at',null);
  const since = periodSince(s.period ?? "all");
  if (since) q = q.gte("created_at", since);
  if (s.companyId) q = q.eq("company_id", s.companyId);
  return q;
}
async function openStageIds(sb: DB, tenantId: string) {
  const { data } = await sb.from("stages").select("id").eq("tenant_id", tenantId).eq("is_closed", false);
  return (data ?? []).map((r) => r.id);
}
function dealsQuery(sb: DB, s: Scope, stageIds: string[] | null) {
  let q = sb
    .from("deals")
    .select("id,title,amount,setup_amount,mrr_amount,pipeline_id,owner_id,currency,owner_name,expected_close_at,next_step,created_at,updated_at,source,loss_reason,stage_id,stage:stages(id,name,slug,position,is_won,is_lost),contact:contacts!deals_tenant_id_primary_contact_id_fkey(id,name),company:companies(id,name)", { count: "exact" })
    .eq("tenant_id", s.tenantId);
  const since = periodSince(s.period ?? "all");
  if (since) q = q.gte("created_at", since);
  if (s.companyId) q = q.eq("company_id", s.companyId);
  if (stageIds) q = q.in("stage_id", stageIds.length ? stageIds : ["00000000-0000-0000-0000-000000000000"]);
  return q;
}
function meetingsQuery(sb: DB, s: Scope) {
  let q = sb
    .from("meetings")
    .select("id,title,starts_at,duration_min,status,owner_name,created_at,contact:contacts(id,name,company_id)", { count: "exact" })
    .eq("tenant_id", s.tenantId)
    .in("status", [...ACTIVE_MEETING_STATUSES]);
  const since = periodSince(s.period ?? "all");
  if (since) q = q.gte("created_at", since);
  return q;
}

export const listMyTenants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("memberships")
      .select("role,status,tenant:tenants(id,name,slug,is_demo)")
      .eq("user_id", context.userId)
      .eq("status", "active");
    if (error) throw new Error(error.message);
    return (data ?? [])
      .filter((m) => m.tenant)
      .map((m) => ({ role: m.role, ...(m.tenant as { id: string; name: string; slug: string; is_demo: boolean }) }));
  });

export const getDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeInput)
  .handler(async ({ data: s, context }) => {
    const sb = context.supabase;
    await assertMember(sb, s.tenantId);
    let stageDeals = sb.from("deals")
      .select("amount,setup_amount,mrr_amount,stage_id,stage:stages(name,position,is_closed)")
      .eq("tenant_id", s.tenantId);
    const since = periodSince(s.period ?? "all");
    if (since) stageDeals = stageDeals.gte("created_at", since);
    if (s.companyId) stageDeals = stageDeals.eq("company_id", s.companyId);
    const [leads, meetings, metrics] = await Promise.all([
      leadsQuery(sb, s, { count: "exact", head: true }),
      meetingsQuery(sb, s).order("starts_at", { ascending: true }).limit(5),
      // A função do banco aceita NULL em _since/_company; os tipos gerados não
      // expressam essa nulidade, então o payload é tipado uma única vez aqui.
      sb.rpc("dashboard_deal_metrics", {
        _tenant: s.tenantId,
        _since: since ?? null,
        _company: s.companyId && /^[0-9a-f-]{36}$/i.test(s.companyId) ? s.companyId : null,
      } as { _tenant: string; _since: string; _company: string }),
    ]);
    for (const result of [leads, meetings]) if (result.error) throw new Error(result.error.message);
    let dealMetrics: { openDeals: { count: number; amount: number | null; setup: number | null; mrr: number | null }; stages: { name: string; position: number; count: number; amount: number }[] };
    if (!metrics.error && metrics.data) {
      dealMetrics = metrics.data as typeof dealMetrics;
    } else {
      if (metrics.error && !["PGRST202", "42883"].includes(metrics.error.code)) throw new Error(metrics.error.message);
      // Compatibilidade enquanto a migração 0027 não estiver aplicada.
      const deals = await stageDeals;
      if (deals.error) throw new Error(deals.error.message);
      const openRows = (deals.data ?? []).filter((d) => (d.stage as { is_closed?: boolean } | null)?.is_closed === false);
      const stageMap = new Map<string, { name: string; position: number; count: number; amount: number }>();
      for (const d of deals.data ?? []) {
        const st = d.stage as { name: string; position: number } | null;
        if (!st) continue;
        const e = stageMap.get(d.stage_id) ?? { name: st.name, position: st.position, count: 0, amount: 0 };
        e.count++;
        e.amount += initialRevenue(d) ?? 0;
        stageMap.set(d.stage_id, e);
      }
      const totals = moneyTotals(openRows);
      dealMetrics = { openDeals: { count: openRows.length, amount: totals.initial, setup: totals.setup, mrr: totals.mrr }, stages: [...stageMap.values()].sort((a, b) => a.position - b.position) };
    }
    return {
      leads: leads.count ?? 0,
      openDeals: dealMetrics.openDeals,
      meetings: meetings.count ?? 0,
      stages: dealMetrics.stages,
      upcoming: (meetings.data ?? []).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5),
    };
  });

export const listLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ({ ...scopeInput(i), q: str((i as { q?: string })?.q, 100), page: Math.max(0, Number((i as { page?: number })?.page) || 0) }))
  .handler(async ({ data: s, context }) => {
    const sb = context.supabase;
    await assertMember(sb, s.tenantId);
    let q = leadsQuery(sb, s, { count: "exact" }).order(s.sort.startsWith('name_')?'name':'created_at',{ascending:s.sort==='name_asc'||s.sort==='oldest'}).order('id').range(s.page * PAGE, s.page * PAGE + PAGE - 1);
    if (s.q) q = q.ilike("name", `%${s.q.replace(/[%_,()]/g, "")}%`);
    const { data, count, error } = await q;
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0, pageSize: PAGE };
  });

export const listDeals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ({ ...scopeInput(i), status: (i as { status?: string })?.status === "open" ? "open" : "all", q: str((i as { q?: string })?.q, 100) }))
  .handler(async ({ data: s, context }) => {
    const sb = context.supabase;
    await assertMember(sb, s.tenantId);
    const pipes=await sb.from('pipelines').select('id,name,is_default').eq('tenant_id',s.tenantId).order('is_default',{ascending:false}).order('created_at');
    if(pipes.error)throw new Error(pipes.error.message);
    const { chooseCrmPipeline } = await import("./crm-pipeline");
    const pipelineId = chooseCrmPipeline(pipes.data ?? [], s.pipelineId);
    const stageIds = s.status === "open" ? await openStageIds(sb, s.tenantId) : null;
    let q = dealsQuery(sb, s, stageIds).order(s.sort.startsWith('name_')?'title':s.sort==='amount_desc'?'amount':'created_at',{ascending:s.sort==='name_asc'||s.sort==='oldest'}).order('id').limit(500);
    if(pipelineId)q=q.eq('pipeline_id',pipelineId);
    if (s.q) q = q.ilike("title", `%${s.q.replace(/[%_,()]/g, "")}%`);
    const [{ data, count, error }, stages] = await Promise.all([
      q,
      sb.from("stages").select("id,name,slug,position,is_closed,is_won,is_lost,pipeline_id").eq("tenant_id", s.tenantId).eq('pipeline_id',pipelineId??'00000000-0000-0000-0000-000000000000').order("position").order('id'),
    ]);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    return { rows, total: count ?? 0, amount: rows.reduce((a, d) => a + Number(d.amount), 0), stages: stages.data ?? [],pipelines:pipes.data??[],pipelineId, compliance: await complianceByDeal(sb, s.tenantId, rows.map((d) => d.id)) };
  });

type ComplianceCase = { id: string; deal_id: string; stage_key: string; status: string; definition_id: string; updated_at: string };
/**
 * Situação do compliance por oportunidade, para o card continuar no pipe de vendas mostrando a análise.
 * Sem acesso ao processo (RLS), a oportunidade só não mostra o selo.
 */
async function complianceByDeal(sb: DB, tenantId: string, dealIds: string[]) {
  const out: Record<string, { caseId: string; stage: string; status: string }> = {};
  if (!dealIds.length) return out;
  const db = sb as unknown as SupabaseClient;
  const defs = await db.from("process_definitions").select("id,stages").eq("tenant_id", tenantId).eq("kind", "compliance");
  if (defs.error || !defs.data?.length) return out;
  const labels = new Map<string, string>();
  for (const d of defs.data as { id: string; stages: { key: string; label: string }[] }[]) for (const st of d.stages ?? []) labels.set(d.id + ":" + st.key, st.label);
  for (let i = 0; i < dealIds.length; i += 150) {
    const r = await db.from("process_cases").select("id,deal_id,stage_key,status,definition_id,updated_at").eq("tenant_id", tenantId).in("definition_id", defs.data.map((d) => d.id)).in("deal_id", dealIds.slice(i, i + 150)).order("updated_at", { ascending: true });
    if (r.error) return out;
    for (const c of (r.data ?? []) as ComplianceCase[]) out[c.deal_id] = { caseId: c.id, stage: labels.get(c.definition_id + ":" + c.stage_key) ?? c.stage_key, status: c.status };
  }
  return out;
}

export const listMeetings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeInput)
  .handler(async ({ data: s, context }) => {
    await assertMember(context.supabase, s.tenantId);
    const { data, count, error } = await meetingsQuery(context.supabase, s).order("starts_at");
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
  });

export const listCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeInput)
  .handler(async ({ data: s, context }) => {
    await assertMember(context.supabase, s.tenantId);
    const { data, error } = await context.supabase
      .from("companies")
      .select("id,name,domain,segment,contacts(id,name)")
      .eq("tenant_id", s.tenantId)
      .order(s.sort==='newest'||s.sort==='oldest'?'created_at':'name',{ascending:s.sort==='oldest'||s.sort==='name_asc'}).order('id');
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    const { data: c, error } = await sb
      .from("contacts")
      .select("*,company:companies(id,name,domain,segment),identities:contact_identities(id,channel,normalized_value,verification_state),address:contact_delivery_addresses(*)")
      .eq("tenant_id", data.tenantId)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!c) return null;
    const [notes, tasks, deals, abm, conversions, convs] = await Promise.all([
      sb.from("notes").select("id,body,created_at,deal_id").eq("tenant_id", data.tenantId).eq("contact_id", data.id).order("created_at", { ascending: false }),
      sb.from("tasks").select("id,title,due_at,done,assignee_id,contact_id,deal_id,created_at,contact:contacts(id,name),deal:deals(id,title)").eq("tenant_id", data.tenantId).eq("contact_id", data.id).is("process_case_id", null).order("created_at", { ascending: false }),
      sb.from("deal_contacts").select("is_primary,deal:deals(id,title,amount,mrr_amount,status,expected_close_at,stage:stages(name))").eq("tenant_id", data.tenantId).eq("contact_id", data.id),
      sb.from("abm_accounts").select("id,wave,cluster,phase").eq("tenant_id", data.tenantId).eq("primary_contact_id", data.id),
      sb.from("form_submissions").select("id,created_at,origin,data,source").eq("tenant_id", data.tenantId).eq("contact_id", data.id).order("created_at", { ascending: false }).limit(20),
      sb.from("conversations").select("id,last_message_at").eq("tenant_id", data.tenantId).eq("contact_id", data.id).eq("is_group", false).order("last_message_at", { ascending: false }).limit(1),
    ]);
    const address = Array.isArray(c.address) ? c.address[0] ?? null : c.address;
    return { ...c, address, notes: notes.data ?? [], tasks: tasks.data ?? [], deals: deals.data ?? [], abm: abm.data ?? [], conversions: conversions.data ?? [], conversationId: convs.data?.[0]?.id ?? null };
  });

export const getLeadWhatsappAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64) }))
  .handler(async ({ data, context }) => {
    await assertMember(context.supabase, data.tenantId);
    const { data: contact, error } = await context.supabase
      .from("contacts")
      .select("id,identities:contact_identities(channel,normalized_value)")
      .eq("tenant_id", data.tenantId)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!contact) return null;
    const identities = contact.identities ?? [];
    const phone = normalizePhone(identities.find((i) => i.channel === "whatsapp")?.normalized_value
      ?? identities.find((i) => i.channel === "phone")?.normalized_value);
    if (!phone) return null;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cached } = await supabaseAdmin.from("whatsapp_contact_identity")
      .select("avatar_url,last_attempt_at").eq("phone", phone).maybeSingle();
    const fresh = cached?.last_attempt_at && Date.now() - new Date(cached.last_attempt_at).getTime() < 24 * 60 * 60 * 1000;
    if (fresh) return cached.avatar_url;

    try {
      const { getProfilePicture } = await import("./zapi.server");
      const result = await getProfilePicture(phone);
      if (!result.ok) return cached?.avatar_url ?? null;
      const link = /^https?:\/\//i.test(result.data?.link ?? "") ? result.data!.link! : null;
      const now = new Date().toISOString();
      if (cached) {
        await supabaseAdmin.from("whatsapp_contact_identity")
          .update({ avatar_url: link, last_attempt_at: now }).eq("phone", phone);
      } else {
        await supabaseAdmin.from("whatsapp_contact_identity")
          .insert({ phone, avatar_url: link, last_attempt_at: now });
      }
      return link;
    } catch {
      // A ficha continua utilizável quando a instância está desconectada.
      return cached?.avatar_url ?? null;
    }
  });

async function findOrCreateCompany(sb: DB, tenantId: string, name: string) {
  if (!name) return null;
  const { data: found } = await sb.from("companies").select("id").eq("tenant_id", tenantId).ilike("name", name.replace(/[%_]/g, "")).maybeSingle();
  if (found) return found.id;
  const { data, error } = await sb.from("companies").insert({ tenant_id: tenantId, name }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

export const createLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: str(i.tenantId, 64),
    name: str(i.name, 200),
    role: str(i.role, 200),
    companyName: str(i.companyName, 200),
    phone: str(i.phone, 40),
    email: str(i.email, 200),
    source: str(i.source, 100),
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (!data.name) throw new Error("Informe o nome");
    const phone = normalizePhone(data.phone);
    const email = normalizeEmail(data.email);
    if (data.phone && !phone) throw new Error("Telefone inválido");
    if (data.email && !email) throw new Error("E-mail inválido");
    // Identidade confiável já existente = mesmo lead. Nunca deduplica por nome ou empresa.
    const ids = [phone && { channel: "phone", v: phone }, email && { channel: "email", v: email }].filter(Boolean) as { channel: string; v: string }[];
    for (const idt of ids) {
      const { data: hit } = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).eq("channel", idt.channel).eq("normalized_value", idt.v).maybeSingle();
      if (hit) return { id: hit.contact_id, existing: true };
    }
    const companyId = await findOrCreateCompany(sb, data.tenantId, data.companyName);
    const { data: c, error } = await sb
      .from("contacts")
      .insert({ tenant_id: data.tenantId, name: data.name, role: data.role || null, company_id: companyId, source_first: data.source || "Cadastro manual", source_last: data.source || "Cadastro manual", owner_id: context.userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (ids.length) {
      const { error: e2 } = await sb.from("contact_identities").insert(ids.map((x) => ({ tenant_id: data.tenantId, contact_id: c.id, channel: x.channel, normalized_value: x.v })));
      if (e2) throw new Error(e2.message);
    }
    await sb.from("activities").insert({ tenant_id: data.tenantId, contact_id: c.id, kind: "lead_created", description: "Lead cadastrado", actor_id: context.userId });
    return { id: c.id, existing: false };
  });

export const updateLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), name: str(i.name, 200), role: str(i.role, 200), companyName: str(i.companyName, 200), email: str(i.email, 200), phone: str(i.phone, 40),ownerId:i.ownerId===undefined?undefined:str(i.ownerId,64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (!data.name) throw new Error("Informe o nome");
    const email = data.email ? normalizeEmail(data.email) : null;
    if (data.email && !email) throw new Error("E-mail inválido");
    const phone = data.phone ? normalizePhone(data.phone) : null;
    if (data.phone && !phone) throw new Error("Telefone inválido");
    if(data.ownerId!==undefined){const m=await sb.from("memberships").select("id").eq("tenant_id",data.tenantId).eq("user_id",data.ownerId).eq("status","active").maybeSingle();if(m.error||!m.data)throw new Error("Escolha um usuário ativo desta empresa como responsável");}
    const companyId = await findOrCreateCompany(sb, data.tenantId, data.companyName);
    const { error } = await sb.from("contacts").update({ name: data.name, role: data.role || null, company_id: companyId,...(data.ownerId!==undefined?{owner_id:data.ownerId}:{}), updated_at: new Date().toISOString() }).eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    for (const [channel, value] of [["email", email], ["phone", phone]] as const) {
      if (!value) continue;
      const { data: other } = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).eq("channel", channel).eq("normalized_value", value).maybeSingle();
      if (other && other.contact_id !== data.id) throw new Error(`Este ${channel === "email" ? "e-mail" : "telefone"} já pertence a outro lead. Use "Unificar lead".`);
      if (!other) { const { error: e2 } = await sb.from("contact_identities").insert({ tenant_id: data.tenantId, contact_id: data.id, channel, normalized_value: value }); if (e2) throw new Error(e2.message); }
    }
    return { ok: true };
  });

/** Leads parecidos (mesmo nome, telefone com/sem 9 ou e-mail) + busca livre, para unificar. */
export const findMergeCandidates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), q: str(i.q, 100) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    const { data: me } = await sb.from("contacts").select("name,identities:contact_identities(channel,normalized_value)").eq("tenant_id", data.tenantId).eq("id", data.id).maybeSingle();
    if (!me) throw new Error("Lead não encontrado");
    const vals = new Set<string>();
    for (const i of me.identities ?? []) {
      vals.add(i.normalized_value);
      const p = i.normalized_value;
      if (/^55\d{2}9\d{8}$/.test(p)) vals.add(p.slice(0, 4) + p.slice(5));
      if (/^55\d{2}[6-9]\d{7}$/.test(p)) vals.add(p.slice(0, 4) + "9" + p.slice(4));
    }
    const ids = new Set<string>();
    if (vals.size) { const { data: m } = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).in("normalized_value", [...vals]); m?.forEach((r) => ids.add(r.contact_id)); }
    const first = (me.name ?? "").split(/\s+/)[0]?.replace(/[%_]/g, "");
    const term = (data.q || first || "").replace(/[%_,()]/g, "");
    let q = sb.from("contacts").select("id,name,source_first,created_at,identities:contact_identities(channel,normalized_value)").eq("tenant_id", data.tenantId).neq("id", data.id).limit(20);
    if (data.q) {
      const { data: idn } = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).ilike("normalized_value", `%${term.replace(/\D/g, "") || term}%`).limit(20);
      const extra = (idn ?? []).map((r) => r.contact_id);
      q = extra.length ? q.or(`name.ilike.%${term}%,id.in.(${extra.join(",")})`) : q.ilike("name", `%${term}%`);
    } else if (ids.size || term) {
      const idList = [...ids].filter((x) => x !== data.id);
      q = idList.length ? q.or(`name.ilike.${term}%,id.in.(${idList.join(",")})`) : q.ilike("name", `${term}%`);
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => ({ ...r, strong: ids.has(r.id) }));
  });

const MERGE_TABLES = ["abm_shipments", "abm_stakeholders", "activities", "appointments", "campaign_recipients", "conversations", "enrollments", "event_registrations", "form_submissions", "meetings", "notes", "qualification_results", "tasks", "tickets"] as const;

/** Unifica dois leads: tudo do lead removido passa para o mantido (conversas, conversões, oportunidades, notas...). */
export const mergeLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), keepId: str(i.keepId, 64), dropId: str(i.dropId, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (data.keepId === data.dropId) throw new Error("Escolha outro lead");
    const { data: both } = await sb.from("contacts").select("*").eq("tenant_id", data.tenantId).in("id", [data.keepId, data.dropId]);
    const keep = both?.find((c) => c.id === data.keepId), drop = both?.find((c) => c.id === data.dropId);
    if (!keep || !drop) throw new Error("Lead não encontrado nesta empresa");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const t = data.tenantId;
    for (const table of MERGE_TABLES) await db.from(table).update({ contact_id: keep.id } as never).eq("tenant_id", t).eq("contact_id", drop.id);
    await db.from("deals").update({ primary_contact_id: keep.id }).eq("tenant_id", t).eq("primary_contact_id", drop.id);
    await db.from("abm_accounts").update({ primary_contact_id: keep.id }).eq("tenant_id", t).eq("primary_contact_id", drop.id);
    // vínculos de oportunidade: move os que não duplicam
    const { data: keepLinks } = await db.from("deal_contacts").select("deal_id").eq("contact_id", keep.id);
    const have = new Set((keepLinks ?? []).map((l) => l.deal_id));
    const { data: dropLinks } = await db.from("deal_contacts").select("deal_id").eq("contact_id", drop.id);
    for (const l of dropLinks ?? []) {
      if (have.has(l.deal_id)) await db.from("deal_contacts").delete().eq("deal_id", l.deal_id).eq("contact_id", drop.id);
      else await db.from("deal_contacts").update({ contact_id: keep.id }).eq("deal_id", l.deal_id).eq("contact_id", drop.id);
    }
    await db.from("contact_identities").update({ contact_id: keep.id }).eq("tenant_id", t).eq("contact_id", drop.id);
    const { data: addr } = await db.from("contact_delivery_addresses").select("id").eq("contact_id", keep.id).maybeSingle();
    if (addr) await db.from("contact_delivery_addresses").delete().eq("contact_id", drop.id);
    else await db.from("contact_delivery_addresses").update({ contact_id: keep.id }).eq("contact_id", drop.id);
    const numeric = (n: string | null) => !n || /^\+?[\d\s()-]+$/.test(n);
    const lastConv = [keep.last_conversion_at, drop.last_conversion_at].filter(Boolean).sort().pop() ?? null;
    await db.from("contacts").update({
      name: numeric(keep.name) && !numeric(drop.name) ? drop.name : keep.name,
      role: keep.role ?? drop.role, company_id: keep.company_id ?? drop.company_id,
      source_first: [keep, drop].sort((a, b) => a.created_at.localeCompare(b.created_at))[0].source_first ?? keep.source_first,
      source_last: (drop.last_conversion_at ?? "") > (keep.last_conversion_at ?? "") ? drop.source_last : keep.source_last,
      score: Math.max(keep.score ?? 0, drop.score ?? 0), last_conversion_at: lastConv, updated_at: new Date().toISOString(),
    }).eq("id", keep.id);
    const { mergeContactSelectValues } = await import("./select-fields.functions");
    await mergeContactSelectValues(t, keep.id, drop.id);
    const { error } = await db.from("contacts").delete().eq("id", drop.id).eq("tenant_id", t);
    if (error) throw new Error("Não foi possível remover o lead duplicado: " + error.message);
    return { ok: true, keepId: keep.id };
  });

export const saveAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => {
    const a = (i.address ?? {}) as Record<string, unknown>;
    const fields: AddressFields = {};
    for (const k of ["recipient", "postal_code", "street", "number", "complement", "district", "city", "state", "country", "instructions"] as const) fields[k] = str(a[k], 300) || null;
    return { tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64), confirm: i.confirm === true, address: fields };
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (data.confirm && !isAddressComplete(data.address)) {
      return { ok: false as const, missing: missingAddressFields(data.address) };
    }
    const { data: prev } = await sb.from("contact_delivery_addresses").select("version").eq("contact_id", data.contactId).eq("tenant_id", data.tenantId).maybeSingle();
    const row = {
      ...data.address,
      tenant_id: data.tenantId,
      contact_id: data.contactId,
      confirmation_status: data.confirm ? "confirmed" : "draft",
      confirmed_at: data.confirm ? new Date().toISOString() : null,
      confirmed_by: data.confirm ? context.userId : null,
      version: (prev?.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
    };
    const { error } = await sb.from("contact_delivery_addresses").upsert(row, { onConflict: "contact_id" });
    if (error) throw new Error(error.message);
    return { ok: true as const, missing: [] };
  });

export const addNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64) || null, dealId: str(i.dealId, 64) || null, companyId: str(i.companyId, 64) || null, body: str(i.body, 5000) }))
  .handler(async ({ data, context }) => {
    await assertMember(context.supabase, data.tenantId);
    if (!data.body) throw new Error("Escreva a anotação");
    if (data.companyId) { const { data: co } = await context.supabase.from("companies").select("id").eq("tenant_id", data.tenantId).eq("id", data.companyId).maybeSingle(); if (!co) throw new Error("Empresa não encontrada"); }
    const { error } = await context.supabase.from("notes").insert({ tenant_id: data.tenantId, contact_id: data.contactId, deal_id: data.dealId, body: data.body, author_id: context.userId, ...(data.companyId ? { company_id: data.companyId } : {}) } as never);
    if (error) throw new Error(error.message);
    await context.supabase.from("activities").insert({ tenant_id: data.tenantId, contact_id: data.contactId, deal_id: data.dealId, kind: "note", description: "Anotação adicionada", actor_id: context.userId });
    return { ok: true };
  });

export const addTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64) || null, dealId: str(i.dealId, 64) || null, title: str(i.title, 300), dueAt: str(i.dueAt, 40) || null }))
  .handler(async ({ data, context }) => {
    await assertMember(context.supabase, data.tenantId);
    if (!data.title) throw new Error("Descreva a tarefa");
    const { error } = await context.supabase.from("tasks").insert({ tenant_id: data.tenantId, contact_id: data.contactId, deal_id: data.dealId, title: data.title, due_at: data.dueAt, assignee_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), done: i.done === true }))
  .handler(async ({ data, context }) => {
    await assertMember(context.supabase, data.tenantId);
    const { error } = await context.supabase.from("tasks").update({ done: data.done }).eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    const { data: d, error } = await sb
      .from("deals")
      .select("*,stage:stages(id,name,slug,is_won,is_lost),company:companies(id,name,domain,segment),primary:contacts!deals_tenant_id_primary_contact_id_fkey(id,name,role,score,identities:contact_identities(channel,normalized_value),address:contact_delivery_addresses(confirmation_status,city,state))")
      .eq("tenant_id", data.tenantId)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!d) return null;
    const [contacts, notes, tasks, acts, stages] = await Promise.all([
      sb.from("deal_contacts").select("is_primary,buying_role,contact:contacts(id,name,role)").eq("tenant_id", data.tenantId).eq("deal_id", data.id),
      sb.from("notes").select("id,body,created_at").eq("tenant_id", data.tenantId).eq("deal_id", data.id).order("created_at", { ascending: false }),
      sb.from("tasks").select("id,title,due_at,done,assignee_id,contact_id,deal_id,created_at,contact:contacts(id,name),deal:deals(id,title)").eq("tenant_id", data.tenantId).eq("deal_id", data.id).is("process_case_id", null).order("created_at", { ascending: false }),
      sb.from("activities").select("id,kind,description,occurred_at").eq("tenant_id", data.tenantId).eq("deal_id", data.id).order("occurred_at", { ascending: false }).limit(50),
      sb.from("stages").select("id,name,position,is_lost").eq("pipeline_id", d.pipeline_id).order("position"),
    ]);
    return { ...d, contacts: contacts.data ?? [], notes: notes.data ?? [], tasks: tasks.data ?? [], activities: acts.data ?? [], stages: stages.data ?? [] };
  });

export const createDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64), title: str(i.title, 200), amount: numberOrNull(i.amount),setup:numberOrNull(i.setup),mrr:numberOrNull(i.mrr),ownerId:str(i.ownerId,64)||null,pipelineId:str(i.pipelineId,64)||null, expectedCloseAt: str(i.expectedCloseAt, 20) || null }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (!data.title || !data.contactId) throw new Error("Informe título e lead");
    const { data: c } = await sb.from("contacts").select("id,company_id").eq("tenant_id", data.tenantId).eq("id", data.contactId).maybeSingle();
    if (!c) throw new Error("Lead não encontrado");
    const ownerId=data.ownerId||context.userId;
    const {data:owner}=await sb.from('memberships').select('id').eq('tenant_id',data.tenantId).eq('user_id',ownerId).eq('status','active').maybeSingle();
    if(!owner)throw new Error('Selecione um responsável ativo nesta empresa');
    const {data:profile}=await sb.from('profiles').select('display_name,email').eq('id',ownerId).maybeSingle();
    let pipeQuery=sb.from('pipelines').select('id').eq('tenant_id',data.tenantId);
    pipeQuery=data.pipelineId?pipeQuery.eq('id',data.pipelineId):pipeQuery.eq('is_default',true);
    const {data:pipe}=await pipeQuery.maybeSingle();
    if (!pipe) throw new Error("Pipeline não configurado");
    const { data: st } = await sb.from("stages").select("id").eq("pipeline_id", pipe.id).order("position").limit(1).single();
    const { data: d, error } = await sb
      .from("deals")
      .insert({ tenant_id: data.tenantId, primary_contact_id: c.id, company_id: c.company_id, pipeline_id: pipe.id, stage_id: st!.id, title: data.title, amount: data.mrr??data.amount,setup_amount:data.setup,mrr_amount:data.mrr, expected_close_at: data.expectedCloseAt, owner_id: ownerId,owner_name:profile?.display_name||profile?.email||null })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await sb.from("deal_contacts").insert({ tenant_id: data.tenantId, deal_id: d.id, contact_id: c.id, is_primary: true });
    await sb.from("activities").insert({ tenant_id: data.tenantId, deal_id: d.id, contact_id: c.id, kind: "deal_created", description: "Oportunidade criada", actor_id: context.userId });
    return { id: d.id };
  });

export const updateDeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: str(i.tenantId, 64),
    id: str(i.id, 64),
    stageId: str(i.stageId, 64) || undefined,
    ownerId:i.ownerId===undefined?undefined:str(i.ownerId,64),
    title: typeof i.title === "string" ? str(i.title, 200) : undefined,
    amount: i.amount === undefined ? undefined : numberOrNull(i.amount),
    nextStep: typeof i.nextStep === "string" ? str(i.nextStep, 300) : undefined,
    expectedCloseAt: typeof i.expectedCloseAt === "string" ? str(i.expectedCloseAt, 20) || null : undefined,
    setup: optMoney(i.setup), mrr: optMoney(i.mrr),
    closedAt: typeof i.closedAt === "string" ? str(i.closedAt, 20) || null : undefined,
    source: typeof i.source === "string" ? str(i.source, 120) : undefined,
    priority: typeof i.priority === "string" ? (["baixa", "media", "alta"].includes(i.priority) ? i.priority : "") : undefined,
    actionPlan: typeof i.actionPlan === "string" ? str(i.actionPlan, 1000) : undefined,
    lossReason: typeof i.lossReason === "string" ? str(i.lossReason, 300) : undefined,
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    const patch: Database["public"]["Tables"]["deals"]["Update"] = { updated_at: new Date().toISOString() };
    if(data.ownerId!==undefined){const m=await sb.from('memberships').select('user_id').eq('tenant_id',data.tenantId).eq('user_id',data.ownerId).eq('status','active').single();if(m.error||!m.data)throw new Error('Escolha um responsável ativo da plataforma');const p=await sb.from('profiles').select('display_name,email').eq('id',data.ownerId).maybeSingle();patch.owner_id=data.ownerId;patch.owner_name=p.data?.display_name||p.data?.email||'Usuário da plataforma';}
    if (data.stageId) {
      // Regra de movimentação (estilo HubSpot): campos exigidos pela etapa de destino precisam estar preenchidos.
      const { dealStageMissing } = await import("./crm-properties.functions");
      const missing = await dealStageMissing(data.tenantId, data.id, data.stageId);
      if (missing.length) throw new Error(`Preencha antes de mover: ${missing.map((f) => f.label).join(", ")}`);
      patch.stage_id = data.stageId;
    }
    if (data.title !== undefined) { if (!data.title) throw new Error("Título obrigatório"); patch.title = data.title; }
    if (data.amount !== undefined) patch.amount = data.amount;
    if (data.nextStep !== undefined) patch.next_step = data.nextStep || null;
    if (data.expectedCloseAt !== undefined) patch.expected_close_at = data.expectedCloseAt;
    if (data.setup !== undefined) patch.setup_amount = data.setup;
    if (data.mrr !== undefined) {patch.mrr_amount = data.mrr;patch.amount=data.mrr;}
    if (data.closedAt !== undefined) patch.closed_at = data.closedAt;
    if (data.source !== undefined) patch.source = data.source || null;
    if (data.priority !== undefined) patch.priority = data.priority || null;
    if (data.actionPlan !== undefined) patch.action_plan = data.actionPlan || null;
    if (data.lossReason !== undefined) patch.loss_reason = data.lossReason || null;
    if (data.stageId) {
      const current=await sb.from('deals').select('pipeline_id').eq('tenant_id',data.tenantId).eq('id',data.id).single();
      const { data: target } = await sb.from("stages").select("is_lost").eq("tenant_id", data.tenantId).eq("id", data.stageId).eq('pipeline_id',current.data?.pipeline_id??'').maybeSingle();
      if (!target) throw new Error("Etapa inválida");
      if (target.is_lost) {
        const { data: cur } = await sb.from("deals").select("loss_reason").eq("tenant_id", data.tenantId).eq("id", data.id).maybeSingle();
        if (!(data.lossReason || cur?.loss_reason)) throw new Error("Informe o motivo da perda");
      }
    }
    const { error } = await sb.from("deals").update(patch).eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    if (data.stageId) {
      const { data: st } = await sb.from("stages").select("name").eq("id", data.stageId).maybeSingle();
      await sb.from("activities").insert({ tenant_id: data.tenantId, deal_id: data.id, kind: "stage_changed", description: `Etapa alterada para ${st?.name ?? "—"}`, actor_id: context.userId });
    }
    return { ok: true };
  });

export const getSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeInput)
  .handler(async ({ data: s, context }) => {
    const sb = context.supabase;
    await assertMember(sb, s.tenantId);
    const [tenant, members, stages, pipelines] = await Promise.all([
      sb.from("tenants").select("id,name,slug,is_demo,timezone,currency").eq("id", s.tenantId).single(),
      sb.from("memberships").select("id,user_id,role,status,created_at").eq("tenant_id", s.tenantId),
      sb.from("stages").select("id,name,slug,position,is_closed,is_won,is_lost,probability,pipeline_id").eq("tenant_id", s.tenantId).order("position"),
      sb.from("pipelines").select("id,name,is_default").eq("tenant_id",s.tenantId).order("is_default",{ascending:false}),
    ]);
    const ids = (members.data ?? []).map((m) => m.user_id);
    const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
    const { data: profiles } = ids.length ? await supabaseAdmin.from("profiles").select("id,display_name,email").in("id", ids) : { data: [] };
    return {
      tenant: tenant.data,
      members: (members.data ?? []).map((m) => ({ ...m, profile: (profiles ?? []).find((p) => p.id === m.user_id) ?? null })),
      stages: stages.data ?? [],pipelines:pipelines.data??[],
    };
  });

export const renameStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), name: str(i.name, 80), probability: i.probability === undefined ? undefined : Math.max(0, Math.min(100, Math.round(Number(i.probability) || 0))) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores alteram o pipeline");
    if (!data.name) throw new Error("Informe o nome");
    const { error } = await sb.from("stages").update(data.probability === undefined ? { name: data.name } : { name: data.name, probability: data.probability }).eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Blocos da Visão geral no padrão do MVP: série de 7 dias, pendências, próximas conversas e funil. */
export const getDashboardInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ({ tenantId: str((i as { tenantId?: string })?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    const t = data.tenantId;
    const allActive: Scope = { tenantId: t, sort: "newest", archived: false, pipelineId: null };
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const nowIso = new Date().toISOString();
    // conversas de grupo saem por ID (filtro simples no índice), sem a junção com conversas que custava ~300ms
    const groupConvs = await sb.from("conversations").select("id").eq("tenant_id", t).eq("is_group", true).limit(1000);
    const groupIds = (groupConvs.data ?? []).map((c) => c.id);
    const [msgs, deals7, waiting, base, fit, appts, won, scores, upcoming, openQ] = await Promise.all([
      (groupIds.length > 200
        ? sb.from("messages").select("conversation_id,created_at,conversations!inner(is_group)").eq("tenant_id", t).eq("from_me", false).eq("conversations.is_group", false).gte("created_at", since)
        : groupIds.length
        ? sb.from("messages").select("conversation_id,created_at").eq("tenant_id", t).eq("from_me", false).gte("created_at", since).not("conversation_id", "in", `(${groupIds.join(",")})`)
        : sb.from("messages").select("conversation_id,created_at").eq("tenant_id", t).eq("from_me", false).gte("created_at", since)
      ).limit(5000),
      sb.from("deals").select("created_at").eq("tenant_id", t).gte("created_at", since),
      sb.from("conversations").select("id,title,handling,last_message_at,contact:contacts(name)").eq("tenant_id", t).eq("is_group", false).in("handling", ["espera"]).order("last_message_at", { ascending: false }).limit(5),
      leadsQuery(sb, allActive, { count: "exact", head: true }),
      sb.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", t).is("archived_at", null).gte("score", GOOD_FIT_SCORE),
      sb.from("appointments").select("contact_id").eq("tenant_id", t).in("status", ["reserva", "confirmado", "realizado"]),
      sb.from("deals").select("primary_contact_id").eq("tenant_id", t).eq("status", "ganho"),
      // só pontuações acima de zero: a média divide pelo total de contatos (zeros não precisam vir)
      sb.from("contacts").select("score").eq("tenant_id", t).is("archived_at", null).gt("score", 0).limit(5000),
      sb.from("appointments").select("id,title,starts_at,status,attendance,contact:contacts(id,name,company:companies(name))").eq("tenant_id", t).in("status", ["reserva", "confirmado"]).gte("starts_at", nowIso).order("starts_at").limit(5),
      sb.from("tickets").select("id", { count: "exact", head: true }).eq("tenant_id", t).in("status", ["aberto", "reaberto"]),
    ]);
    // "Conversas" = conversas distintas com mensagem do contato no dia; "Qualificadas" = oportunidades abertas no dia.
    const seen = new Set<string>();
    const convTs: string[] = [];
    for (const m of msgs.data ?? []) { const k = `${m.conversation_id}|${m.created_at.slice(0, 10)}`; if (!seen.has(k)) { seen.add(k); convTs.push(m.created_at); } }
    const series = dailySeries({ conversas: convTs, qualificadas: (deals7.data ?? []).map((d) => d.created_at) }, 7, new Date());
    const sc = (scores.data ?? []).map((r) => Number(r.score) || 0);
    const attention = [
      ...(waiting.data ?? []).map((c) => ({ kind: "human" as const, id: c.id, title: `${(c.contact as { name?: string } | null)?.name ?? c.title ?? "Contato"} pediu atendimento humano`, hint: "Conversa na fila de atendimento" })),
      ...((openQ.count ?? 0) > 0 ? [{ kind: "ticket" as const, id: "tickets", title: `${openQ.count} ticket(s) de suporte em aberto`, hint: "Suporte" }] : []),
    ];
    return {
      avgScore: (base.count ?? 0) > 0 ? Math.round(sc.reduce((a, b) => a + b, 0) / (base.count ?? 1)) : null,
      fitCount: fit.count ?? 0,
      waitingCount: waiting.data?.length ?? 0,
      series,
      attention,
      upcoming: upcoming.data ?? [],
      funnel: contactFunnel({ base: base.count ?? 0, fit: fit.count ?? 0, meeting: new Set((appts.data ?? []).map((a) => a.contact_id)).size, client: new Set((won.data ?? []).map((d) => d.primary_contact_id)).size }),
    };
  });

/** SDR: escolhe um lead existente (por id) ou cadastra um número novo com autorização registrada. Nunca envia mensagem. */
export const sdrQuickLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64), phone: str(i.phone, 40), name: str(i.name, 200), company: str(i.company, 200), consent: i.consent === true }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertMember(sb, data.tenantId);
    if (data.contactId) {
      const { data: c } = await sb.from("contacts").select("id,name").eq("tenant_id", data.tenantId).eq("id", data.contactId).maybeSingle();
      if (!c) throw new Error("Lead não encontrado");
      return { id: c.id, existing: true };
    }
    const phone = normalizePhone(data.phone);
    if (phone) {
      const { data: hit } = await sb.from("contact_identities").select("contact_id").eq("tenant_id", data.tenantId).eq("channel", "phone").eq("normalized_value", phone).maybeSingle();
      if (hit) return { id: hit.contact_id, existing: true };
    }
    const err = sdrQuickAddError({ existing: false, consent: data.consent, hasPhone: !!phone });
    if (err) throw new Error(err);
    const companyId = await findOrCreateCompany(sb, data.tenantId, data.company);
    const { data: c, error } = await sb.from("contacts").insert({ tenant_id: data.tenantId, name: data.name || `+${phone}`, company_id: companyId, source_first: "SDR", source_last: "SDR", owner_id: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    await sb.from("contact_identities").insert({ tenant_id: data.tenantId, contact_id: c.id, channel: "phone", normalized_value: phone! });
    const now = new Date().toISOString();
    await sb.from("contact_preferences").upsert({ tenant_id: data.tenantId, contact_id: c.id, channel: "whatsapp", purpose: "marketing", status: "opt_in", source: "sdr:autorizacao_registrada", evidence_at: now, updated_at: now }, { onConflict: "tenant_id,contact_id,channel,purpose" });
    await sb.from("activities").insert({ tenant_id: data.tenantId, contact_id: c.id, kind: "lead_created", description: "Lead cadastrado no SDR (autorização de contato registrada)", actor_id: context.userId });
    return { id: c.id, existing: false };
  });

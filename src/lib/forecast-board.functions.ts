import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readReportPages } from "./report-pagination";
import { quarterOf, todayInTz } from "./forecast-core";
import {
  buildBoard,
  type BoardCase,
  type BoardContact,
  type BoardDeal,
  type BoardMove,
} from "./forecast-board-core";

type DB = SupabaseClient<Database>;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const admin = async () =>
  (await import("@/integrations/supabase/client.server"))
    .supabaseAdmin as unknown as SupabaseClient;

async function access(sb: DB, tenantId: string, manage = false) {
  if (!isId(tenantId)) throw new Error("Empresa inválida");
  const { data: member } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!member) throw new Error("Sem acesso a esta empresa");
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenantId });
  if (seller) throw new Error("Vendedores não têm acesso aos relatórios");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", {
      _tenant: tenantId,
      _roles: ["admin", "gestor"],
    });
    if (!ok) throw new Error("Somente administradores e gestores definem metas");
  }
}

async function pages<T>(
  q: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  return readReportPages<T>(async (offset, size) => {
    const r = await q(offset, offset + size - 1);
    return { rows: r.data ?? [], error: r.error?.message };
  });
}
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const boolProp = (v: unknown): boolean | null => {
  const x = Array.isArray(v) ? v[0] : v;
  return x === "true" ? true : x === "false" ? false : null;
};

/** Metas extras do painel (propostas inbound e parcerias), guardadas em tenants.settings.forecastBoard. */
type BoardSettings = {
  proposals?: number | null;
  partnerSetup?: number | null;
  partnerMrr?: number | null;
};

/** Painel "Reunião Forecast": uma população só (negócios, histórico, contatos, onboarding) e todas as séries daí. */
export const getForecastBoard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: String(i?.tenantId ?? "") }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const db = await admin();
    const t = data.tenantId;
    const tenant = await db
      .from("tenants")
      .select("timezone,currency,settings")
      .eq("id", t)
      .single();
    if (tenant.error) throw new Error(tenant.error.message);
    const tz = (tenant.data?.timezone as string) || "America/Sao_Paulo";

    type DealRow = {
      id: string;
      title: string;
      created_at: string;
      status: string;
      closed_at: string | null;
      expected_close_at: string | null;
      owner_name: string | null;
      pipeline_id: string;
      source: string | null;
      priority: string | null;
      action_plan: string | null;
      setup_amount: number | null;
      mrr_amount: number | null;
      loss_reason: string | null;
      stage: { name: string; probability: number | null; is_won: boolean; is_lost: boolean } | null;
      company: { name: string } | null;
      contact: { created_at: string } | null;
    };
    const contactsSince = new Date(Date.now() - 200 * 86400000).toISOString();
    // histórico de etapas e origem dos contatos não dependem do resto: começam já, em paralelo
    const historyP = pages<{ deal_id: string; to_stage_id: string | null; changed_at: string }>(
      (a, b) =>
        db
          .from("deal_stage_history")
          .select("deal_id,to_stage_id,changed_at")
          .eq("tenant_id", t)
          .order("changed_at")
          .order("id")
          .range(a, b) as never,
    );
    const originP = (async () => {
      // Origem do contato: propriedade "Origem do lead"; sem ela, a origem do cadastro.
      const originField = await db
        .from("crm_select_fields")
        .select("id")
        .eq("tenant_id", t)
        .eq("entity_type", "contact")
        .eq("internal_name", "origem_do_lead")
        .maybeSingle();
      const out = new Map<string, string>();
      if (!originField.data?.id) return out;
      const ov = await pages<{ record_id: string; value: unknown }>(
        (a, b) =>
          db
            .from("crm_select_values")
            .select("record_id,value")
            .eq("tenant_id", t)
            .eq("field_id", originField.data!.id)
            .order("record_id")
            .range(a, b) as never,
      );
      for (const v of ov) {
        const x = Array.isArray(v.value) ? v.value[0] : v.value;
        if (typeof x === "string") out.set(v.record_id, x);
      }
      return out;
    })();
    // se outra consulta falhar antes, evita rejeição solta (o erro real sobe pelo await)
    historyP.catch(() => {});
    originP.catch(() => {});
    const [deals, pipes, stages, contacts, fields, defs] = await Promise.all([
      pages<DealRow>(
        (a, b) =>
          db
            .from("deals")
            .select(
              "id,title,created_at,status,closed_at,expected_close_at,owner_name,pipeline_id,source,priority,action_plan,setup_amount,mrr_amount,loss_reason,stage:stages(name,probability,is_won,is_lost),company:companies(name),contact:contacts!deals_tenant_id_primary_contact_id_fkey(created_at)",
            )
            .eq("tenant_id", t)
            .order("id")
            .range(a, b) as never,
      ),
      db.from("pipelines").select("id,name").eq("tenant_id", t),
      db.from("stages").select("id,name,is_lost").eq("tenant_id", t),
      pages<{
        id: string;
        created_at: string;
        source_first: string | null;
        source_last: string | null;
      }>(
        (a, b) =>
          db
            .from("contacts")
            .select("id,created_at,source_first,source_last")
            .eq("tenant_id", t)
            .is("archived_at", null)
            // o painel só usa contatos das últimas 13 semanas e dos dois últimos trimestres
            .gte("created_at", contactsSince)
            .order("id")
            .range(a, b) as never,
      ),
      db
        .from("crm_select_fields")
        .select("id,internal_name")
        .eq("tenant_id", t)
        .eq("entity_type", "deal")
        .in("internal_name", ["oportunidade_qualificada", "no_show"]),
      db
        .from("process_definitions")
        .select("id,kind,stages")
        .eq("tenant_id", t)
        .eq("kind", "onboarding"),
    ]);
    for (const r of [pipes, stages, fields, defs]) if (r.error) throw new Error(r.error.message);

    const fieldIds = (fields.data ?? []).map((f) => f.id as string);
    const values = fieldIds.length
      ? await pages<{ field_id: string; record_id: string; value: unknown }>(
          (a, b) =>
            db
              .from("crm_select_values")
              .select("field_id,record_id,value")
              .eq("tenant_id", t)
              .in("field_id", fieldIds)
              .order("record_id")
              .range(a, b) as never,
        )
      : [];
    const fieldKey = new Map(
      (fields.data ?? []).map((f) => [f.id as string, f.internal_name as string]),
    );
    const props = new Map<string, Record<string, unknown>>();
    for (const v of values) {
      const k = fieldKey.get(v.field_id);
      if (!k) continue;
      props.set(v.record_id, { ...(props.get(v.record_id) ?? {}), [k]: v.value });
    }

    const history = await historyP;
    const stageById = new Map(
      (stages.data ?? []).map((s) => [s.id as string, s as { name: string; is_lost: boolean }]),
    );
    const moves: BoardMove[] = history.flatMap((h) => {
      const s = h.to_stage_id ? stageById.get(h.to_stage_id) : null;
      return s
        ? [
            {
              deal_id: h.deal_id,
              stage_name: s.name,
              is_lost: !!s.is_lost,
              changed_at: h.changed_at,
            },
          ]
        : [];
    });
    const pipeName = new Map((pipes.data ?? []).map((p) => [p.id as string, p.name as string]));
    const boardDeals: BoardDeal[] = deals.map((d) => ({
      id: d.id,
      title: d.title,
      created_at: d.created_at,
      status: d.status,
      closed_at: d.closed_at,
      expected_close_at: d.expected_close_at,
      owner_name: d.owner_name,
      pipeline_id: d.pipeline_id,
      pipeline_name: pipeName.get(d.pipeline_id) ?? "",
      stage_name: d.stage?.name ?? "",
      stage_probability: d.stage?.probability ?? null,
      stage_is_won: !!d.stage?.is_won,
      stage_is_lost: !!d.stage?.is_lost,
      source: d.source,
      priority: d.priority,
      action_plan: d.action_plan,
      setup_amount: num(d.setup_amount),
      mrr_amount: num(d.mrr_amount),
      company_name: d.company?.name ?? null,
      loss_reason: d.loss_reason,
      contact_created_at: d.contact?.created_at ?? null,
      qualified: boolProp(props.get(d.id)?.oportunidade_qualificada),
      no_show: boolProp(props.get(d.id)?.no_show),
    }));
    const contactOrigin = await originP;
    const boardContacts: BoardContact[] = contacts.map((c) => ({
      created_at: c.created_at,
      source:
        contactOrigin.get(c.id) ??
        c.source_first ??
        c.source_last ??
        null,
    }));

    // Implantação: casos abertos do processo de Onboarding.
    let onboarding: BoardCase[] = [];
    const def = defs.data?.[0] as
      { id: string; stages: { key: string; label: string }[] } | undefined;
    if (def) {
      const cases = await db
        .from("process_cases")
        .select("title,stage_key,created_at,company_id,values,owner_id")
        .eq("tenant_id", t)
        .eq("definition_id", def.id)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(200);
      if (cases.error) throw new Error(cases.error.message);
      const coIds = [
        ...new Set((cases.data ?? []).map((c) => c.company_id).filter(Boolean)),
      ] as string[];
      const cos = coIds.length
        ? await db.from("companies").select("id,name").eq("tenant_id", t).in("id", coIds)
        : { data: [] as { id: string; name: string }[] };
      const coName = new Map((cos.data ?? []).map((c) => [c.id, c.name]));
      const ownerIds = [
        ...new Set((cases.data ?? []).map((c) => c.owner_id).filter(Boolean)),
      ] as string[];
      const owners = ownerIds.length
        ? await db.from("profiles").select("id,display_name,email").in("id", ownerIds)
        : { data: [] as { id: string; display_name: string | null; email: string | null }[] };
      const ownerName = new Map(
        (owners.data ?? []).map((o) => [o.id, o.display_name || o.email || null]),
      );
      const label = new Map(def.stages.map((s) => [s.key, s.label]));
      onboarding = (cases.data ?? []).map((c) => {
        return {
          title: c.title as string,
          company_name: c.company_id ? (coName.get(c.company_id as string) ?? null) : null,
          stage_label: label.get(c.stage_key as string) ?? (c.stage_key as string),
          created_at: c.created_at as string,
          owner: c.owner_id ? (ownerName.get(c.owner_id as string) ?? null) : null,
          products: null,
        };
      });
    }

    // Metas: Setup/MRR = soma das metas por pessoa do trimestre (sales_goals); as demais ficam nas configurações do painel.
    const q = quarterOf(todayInTz(tz));
    const goals = await db
      .from("sales_goals")
      .select("metric,amount")
      .eq("tenant_id", t)
      .eq("year", q.year)
      .eq("quarter", q.quarter);
    if (goals.error) throw new Error(goals.error.message);
    const goalSum = (m: string) => {
      const xs = (goals.data ?? []).filter((g) => g.metric === m);
      return xs.length ? xs.reduce((s, g) => s + Number(g.amount), 0) : null;
    };
    const extra = (((tenant.data?.settings ?? {}) as Record<string, unknown>).forecastBoard ??
      {}) as BoardSettings;

    const board = buildBoard({
      tz,
      deals: boardDeals,
      moves,
      contacts: boardContacts,
      onboarding,
      goals: {
        setup: goalSum("setup"),
        mrr: goalSum("mrr"),
        proposals: extra.proposals ?? null,
        partnerSetup: extra.partnerSetup ?? null,
        partnerMrr: extra.partnerMrr ?? null,
      },
    });
    return { ...board, currency: (tenant.data?.currency as string) || "BRL" };
  });

/** Metas do painel que não são por pessoa: propostas inbound e metas de parcerias (admin/gestor). */
export const saveForecastBoardGoals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => {
    const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
    const out = {
      tenantId: String(i?.tenantId ?? ""),
      proposals: n(i.proposals),
      partnerSetup: n(i.partnerSetup),
      partnerMrr: n(i.partnerMrr),
    };
    for (const v of [out.proposals, out.partnerSetup, out.partnerMrr])
      if (v !== null && (!Number.isFinite(v) || v < 0)) throw new Error("Meta inválida");
    return out;
  })
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const db = await admin();
    const t = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    if (t.error) throw new Error(t.error.message);
    const settings = (t.data?.settings ?? {}) as Record<string, unknown>;
    const forecastBoard = {
      proposals: data.proposals,
      partnerSetup: data.partnerSetup,
      partnerMrr: data.partnerMrr,
    };
    const u = await db
      .from("tenants")
      .update({ settings: { ...settings, forecastBoard } })
      .eq("id", data.tenantId);
    if (u.error) throw new Error(u.error.message);
    return { ok: true };
  });

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  closedWithoutDate, dealAlerts, dealInPeriod, goalStats, inRange, nextQuarterOf, partialSum, periodRange,
  quarterOf, quarterRange, sourceConcentration, todayInTz, weightedForecast, type FDeal, type PeriodKind,
} from "./forecast-core";

type DB = SupabaseClient<Database>;
const s = (v: unknown, m = 64) => (typeof v === "string" ? v.trim().slice(0, m) : "");
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** Relatórios: membros não vendedores. Metas: administrador ou gestor. */
async function assertReportAccess(sb: DB, tenantId: string, manage = false) {
  if (!isId(tenantId)) throw new Error("Empresa inválida");
  const { data: member } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!member) throw new Error("Sem acesso a esta empresa");
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenantId });
  if (seller) throw new Error("Vendedores não têm acesso aos relatórios");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores definem metas");
  }
}

type Filters = { tenantId: string; period: PeriodKind; ownerId: string | null; pipelineId: string | null; source: string | null };
function filtersInput(i: unknown): Filters {
  const o = (i ?? {}) as Record<string, unknown>;
  const period = (["month", "quarter", "next_quarter"].includes(o.period as string) ? o.period : "quarter") as PeriodKind;
  const ownerId = s(o.ownerId); const pipelineId = s(o.pipelineId);
  return { tenantId: s(o.tenantId), period, ownerId: isId(ownerId) ? ownerId : null, pipelineId: isId(pipelineId) ? pipelineId : null, source: s(o.source, 120) || null };
}

export const getReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(filtersInput)
  .handler(async ({ data: f, context }) => {
    const sb = context.supabase;
    await assertReportAccess(sb, f.tenantId);
    const [tenantR, dealsR, membersR, pipesR, goalsR, declR, histR] = await Promise.all([
      sb.from("tenants").select("timezone,currency").eq("id", f.tenantId).single(),
      sb.from("deals").select("id,title,amount,currency,setup_amount,mrr_amount,status,closed_at,expected_close_at,owner_id,owner_name,pipeline_id,source,priority,action_plan,next_step,loss_reason,stage:stages(id,name,position,probability),company:companies(id,name),contact:contacts!deals_tenant_id_primary_contact_id_fkey(id,name,source_last),people:deal_contacts(contact_id)").eq("tenant_id", f.tenantId).limit(3000),
      sb.from("memberships").select("id,user_id,role,status").eq("tenant_id", f.tenantId),
      sb.from("pipelines").select("id,name").eq("tenant_id", f.tenantId),
      sb.from("sales_goals").select("membership_id,year,quarter,metric,amount").eq("tenant_id", f.tenantId),
      sb.from("forecast_submissions").select("membership_id,year,quarter,metric,amount,note,created_by,created_at").eq("tenant_id", f.tenantId).order("created_at", { ascending: false }).limit(500),
      sb.from("deal_stage_history").select("id", { count: "exact", head: true }).eq("tenant_id", f.tenantId).not("from_stage_id", "is", null),
    ]);
    if (dealsR.error) throw new Error(dealsR.error.message);
    const tz = tenantR.data?.timezone || "America/Sao_Paulo";
    const currency = tenantR.data?.currency || "BRL";
    const today = todayInTz(tz);
    const range = periodRange(f.period, today);
    const cur = quarterOf(today); const nxt = nextQuarterOf(cur.year, cur.quarter);
    const qRanges = [{ key: "este", ...quarterRange(cur.year, cur.quarter), ...cur }, { key: "proximo", ...quarterRange(nxt.year, nxt.quarter), ...nxt }];

    const memberIds = (membersR.data ?? []).map((m) => m.user_id);
    const { data: profiles } = memberIds.length ? await sb.from("profiles").select("id,display_name,email").in("id", memberIds) : { data: [] };
    const nameOf = (uid: string | null) => { const p = (profiles ?? []).find((x) => x.id === uid); return p?.display_name || p?.email || null; };

    type Row = FDeal & { title: string; ownerId: string | null; ownerName: string | null; pipelineId: string; sourceLabel: string; sourceFallback: boolean; stageName: string; stagePos: number; company: { id: string; name: string } | null; contact: { id: string; name: string } | null; nextStep: string | null; priority: string | null; actionPlan: string | null; lossReason: string | null; contactsCount: number; source: string | null };
    const all: Row[] = (dealsR.data ?? []).map((d) => {
      const st = d.stage as { name: string; position: number; probability: number | null } | null;
      const ct = d.contact as { id: string; name: string; source_last: string | null } | null;
      const src = d.source || ct?.source_last || null;
      return {
        id: d.id, title: d.title, status: d.status as FDeal["status"], amount: d.amount === null ? null : Number(d.amount),
        setup: d.setup_amount === null ? null : Number(d.setup_amount), mrr: d.mrr_amount === null ? null : Number(d.mrr_amount),
        probability: st?.probability ?? null, expected: d.expected_close_at, closed: d.closed_at,
        ownerId: d.owner_id, ownerName: nameOf(d.owner_id) || d.owner_name, pipelineId: d.pipeline_id,
        source: src, sourceLabel: src ?? "Sem origem", sourceFallback: !d.source && !!src,
        stageName: st?.name ?? "—", stagePos: st?.position ?? 0, company: d.company as Row["company"], contact: ct ? { id: ct.id, name: ct.name } : null,
        nextStep: d.next_step, priority: d.priority, actionPlan: d.action_plan, lossReason: d.loss_reason,
        contactsCount: Array.isArray(d.people) ? d.people.length : 0,
      };
    });
    // Mesma população para cards, lista, gráficos e alertas.
    const scoped = all.filter((d) => (!f.ownerId || d.ownerId === f.ownerId) && (!f.pipelineId || d.pipelineId === f.pipelineId) && (!f.source || d.sourceLabel === f.source));

    const cardsFor = (r: { start: string; end: string }) => {
      const inP = scoped.filter((d) => d.status === "aberto" && inRange(d.expected, r));
      return { count: inP.length, amount: partialSum(inP.map((d) => d.amount)), setup: partialSum(inP.map((d) => d.setup)), mrr: partialSum(inP.map((d) => d.mrr)), weighted: weightedForecast(scoped, r) };
    };
    const quarters = qRanges.map((q) => ({ key: q.key, label: q.label, start: q.start, end: q.end, ...cardsFor(q) }));

    const list = scoped.filter((d) => dealInPeriod(d, range)).sort((a, b) => (a.expected ?? a.closed ?? "").localeCompare(b.expected ?? b.closed ?? ""));
    const pending = scoped.filter(closedWithoutDate);

    // Por vendedor (período = trimestre do filtro; mês usa o trimestre corrente).
    const goalQ = f.period === "next_quarter" ? nxt : cur;
    const gr = quarterRange(goalQ.year, goalQ.quarter);
    const sellers = (membersR.data ?? []).filter((m) => m.status === "active" && (!f.ownerId || m.user_id === f.ownerId)).map((m) => {
      const mine = scoped.filter((d) => d.ownerId === m.user_id);
      const won = mine.filter((d) => d.status === "ganho" && inRange(d.closed, gr));
      const open = mine.filter((d) => d.status === "aberto" && inRange(d.expected, gr));
      const g = (metric: string) => (goalsR.data ?? []).find((x) => x.membership_id === m.id && x.year === goalQ.year && x.quarter === goalQ.quarter && x.metric === metric);
      const block = (metric: "setup" | "mrr") => {
        const wonSum = partialSum(won.map((d) => d[metric])).sum;
        const openSum = partialSum(open.map((d) => d[metric])).sum;
        const goal = g(metric)?.amount; const goalN = goal === undefined || goal === null ? null : Number(goal);
        const decl = (declR.data ?? []).find((x) => x.membership_id === m.id && x.year === goalQ.year && x.quarter === goalQ.quarter && x.metric === metric);
        return { goal: goalN, won: wonSum, open: openSum, ...goalStats(goalN, wonSum, openSum), declared: decl ? { amount: Number(decl.amount), note: decl.note, at: decl.created_at, by: nameOf(decl.created_by) } : null };
      };
      return { membershipId: m.id, userId: m.user_id, name: nameOf(m.user_id) ?? m.user_id.slice(0, 8), role: m.role, setup: block("setup"), mrr: block("mrr"), openCount: open.length, weighted: weightedForecast(mine, gr).sum };
    }).filter((x) => x.openCount > 0 || x.setup.goal !== null || x.mrr.goal !== null || x.setup.won > 0 || x.mrr.won > 0);

    const openScoped = scoped.filter((d) => d.status === "aberto");
    const byStage = new Map<string, { name: string; pos: number; count: number; amount: number }>();
    for (const d of openScoped) { const e = byStage.get(d.stageName) ?? { name: d.stageName, pos: d.stagePos, count: 0, amount: 0 }; e.count++; e.amount += d.amount ?? 0; byStage.set(d.stageName, e); }
    const bySource = new Map<string, { name: string; count: number; amount: number }>();
    for (const d of list) { const e = bySource.get(d.sourceLabel) ?? { name: d.sourceLabel, count: 0, amount: 0 }; e.count++; e.amount += d.amount ?? 0; bySource.set(d.sourceLabel, e); }
    const byLoss = new Map<string, number>();
    for (const d of list.filter((x) => x.status === "perdido")) byLoss.set(d.lossReason || "Sem motivo", (byLoss.get(d.lossReason || "Sem motivo") ?? 0) + 1);

    const alerts = scoped.map((d) => ({ id: d.id, title: d.title, kinds: dealAlerts(d, today) })).filter((a) => a.kinds.length);
    const concentration = sourceConcentration(openScoped.map((d) => d.source));

    return {
      today, tz, currency, generatedAt: new Date().toISOString(), range,
      quarters, list, pending: pending.map((d) => ({ id: d.id, title: d.title, status: d.status })),
      sellers, goalQuarter: { ...goalQ, label: gr.label },
      charts: { byStage: [...byStage.values()].sort((a, b) => a.pos - b.pos), bySource: [...bySource.values()].sort((a, b) => b.count - a.count), byLoss: [...byLoss.entries()].map(([name, count]) => ({ name, count })) },
      alerts, concentration, historyTransitions: histR.count ?? 0,
      options: {
        owners: (membersR.data ?? []).map((m) => ({ id: m.user_id, name: nameOf(m.user_id) ?? m.user_id.slice(0, 8) })),
        pipelines: pipesR.data ?? [],
        sources: [...new Set(all.map((d) => d.sourceLabel))].sort(),
      },
    };
  });

export const saveGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: s(i.tenantId), membershipId: s(i.membershipId), year: Math.trunc(Number(i.year)), quarter: Math.trunc(Number(i.quarter)),
    metric: i.metric === "mrr" ? "mrr" : "setup", amount: i.amount === null || i.amount === "" || i.amount === undefined ? null : Number(i.amount),
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertReportAccess(sb, data.tenantId, true);
    if (!isId(data.membershipId) || data.quarter < 1 || data.quarter > 4) throw new Error("Dados inválidos");
    const key = { tenant_id: data.tenantId, membership_id: data.membershipId, year: data.year, quarter: data.quarter, metric: data.metric };
    if (data.amount === null) {
      const { error } = await sb.from("sales_goals").delete().match(key);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (!Number.isFinite(data.amount) || data.amount < 0) throw new Error("Meta inválida");
    const { error } = await sb.from("sales_goals").upsert({ ...key, amount: data.amount, updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,membership_id,year,quarter,metric" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const declareForecast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId), membershipId: s(i.membershipId), year: Math.trunc(Number(i.year)), quarter: Math.trunc(Number(i.quarter)), metric: i.metric === "mrr" ? "mrr" : "setup", amount: Number(i.amount), note: s(i.note, 300) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertReportAccess(sb, data.tenantId);
    if (!isId(data.membershipId) || !Number.isFinite(data.amount) || data.amount < 0 || data.quarter < 1 || data.quarter > 4) throw new Error("Previsão inválida");
    // histórico: nunca sobrescreve, sempre nova linha com data e autor
    const { error } = await sb.from("forecast_submissions").insert({ tenant_id: data.tenantId, membership_id: data.membershipId, year: data.year, quarter: data.quarter, metric: data.metric, amount: data.amount, note: data.note || null, created_by: context.userId });
    if (error) throw new Error(error.message.includes("row-level") ? "Só o próprio responsável ou um gestor declara a previsão" : error.message);
    return { ok: true };
  });

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users, CalendarDays, TrendingUp, ArrowRight, Target, Plus, MessageCircle, LifeBuoy, ChevronRight } from "lucide-react";
import { getDashboard, getDashboardInsights } from "@/lib/crm.functions";
import { Page, PageHeading, StatGrid, Section, Badge, Initials } from "@/components/revenue/page";
import { Button } from "@/components/ui/button";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, formatBRL, type Period } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { useRows } from "@/hooks/use-rows";
import { SupportStatRow, useSupportOverview } from "@/components/revenue/support-overview";
import { getReport } from "@/lib/reports.functions";
import { goalPct, shortMoney } from "@/lib/gauge-core";

type Search = { period: Period };
export const Route = createFileRoute("/_authenticated/visao-geral")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    period: (PERIODS.some((p) => p.value === s.period) ? s.period : "all") as Period,
  }),
  head: () => ({
    meta: [
      { title: "Visão geral — Azify Revenue" },
      { name: "description", content: "Indicadores de leads, pipeline e reuniões calculados a partir do CRM." },
      { property: "og:title", content: "Visão geral — Azify Revenue" },
      { property: "og:description", content: "Indicadores de leads, pipeline e reuniões." },
    ],
  }),
  component: Overview,
});

function Overview() {
  const tenant = useActiveTenant();
  const { period } = Route.useSearch();
  const navigate = Route.useNavigate();
  const fetchDash = useServerFn(getDashboard);
  const fetchIns = useServerFn(getDashboardInsights);
  const q = useQuery({ queryKey: ["dashboard", tenant.id, period], queryFn: () => fetchDash({ data: { tenantId: tenant.id, period } }), staleTime: 60_000 });
  const ins = useQuery({ queryKey: ["dashboard-insights", tenant.id], queryFn: () => fetchIns({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const i = ins.data;
  const periodBadge = period === "all" ? "agendadas" : (PERIODS.find((p) => p.value === period)?.label ?? "").replace("Últimos", "últimos");
  return (
    <Page>
      <PageHeading
        title="Sua operação, em movimento."
        meta={<p className="mt-1 text-[13px] text-muted-foreground">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())} · Uma visão do que merece sua atenção.</p>}
        actions={<>
          <label className="flex h-10 items-center gap-2 rounded-lg border bg-card px-3 text-[13px] font-semibold">
            <CalendarDays className="h-4 w-4" />
            <select aria-label="Período" value={period} onChange={(e) => navigate({ search: { period: e.target.value as Period } })} className="bg-transparent outline-none">
              {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <Button asChild><Link to="/crm/leads" search={{ period: "all", q: "", page: 0 }}><Plus className="h-4 w-4" />Novo lead</Link></Button>
        </>}
      />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <>
          <StatGrid items={[
            { label: "Pipeline", value: shortMoney(q.data.openDeals.amount ?? 0), badge: `${q.data.openDeals.count} oport.`, icon: TrendingUp,
              progress: { value: q.data.openDeals.amount ? (q.data.openDeals.setup ?? 0) / q.data.openDeals.amount : 0, caption: `Setup ${formatBRL(q.data.openDeals.setup)} · MRR ${formatBRL(q.data.openDeals.mrr)}` },
              action: { label: "Ver pipeline", icon: "arrow", to: "/crm/oportunidades", search: { period: "all", status: "all", view: "kanban" } } },
            { label: "Leads na base", value: q.data.leads.toLocaleString("pt-BR"), badge: "contatos únicos", icon: Users, action: { label: "Novo lead", icon: "plus", to: "/crm/leads", search: { period: "all", q: "", page: 0 } } },
            { label: "Reuniões agendadas", value: q.data.meetings, badge: periodBadge, icon: CalendarDays, action: { label: "Agendar reunião", icon: "plus", to: "/agenda", search: { novo: "1" } } },
          ]} variant="soft" />
          <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
            <Section title="Conversas que avançam" subtitle="Últimos 7 dias · dados reais"
              actions={<ChartTotals data={i?.series ?? []} />}
              bodyClassName="p-0">
              <BarChart data={i?.series ?? []} />
              <div className="flex items-center justify-between border-t px-5 py-3 text-[11px] text-muted-foreground">
                <span className="flex flex-wrap gap-4"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-primary/30" />Conversas com mensagem do contato</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-primary" />Qualificadas (oportunidades abertas no dia)</span></span>
                <Link to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} className="flex items-center gap-1 font-semibold text-primary">Ver oportunidades <ArrowRight className="h-4 w-4" /></Link>
              </div>
            </Section>
            <Section title="Precisa da sua atenção" subtitle="Próximas ações sugeridas" actions={<Badge tone="orange">{i?.attention.length ?? 0} pendências</Badge>}>
              {!i?.attention.length ? <p className="text-sm text-muted-foreground">Nada pendente agora. Tudo em dia.</p> : (
                <ul className="divide-y">
                  {i.attention.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 py-3.5 first:pt-0">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${a.kind === "human" ? "bg-destructive/10 text-destructive" : "bg-accent text-primary"}`}>{a.kind === "human" ? <MessageCircle className="h-4 w-4" /> : <LifeBuoy className="h-4 w-4" />}</span>
                      <div className="min-w-0 flex-1"><p className="text-[12px] font-semibold">{a.title}</p><p className="text-[11px] text-muted-foreground">{a.hint}</p></div>
                      {a.kind === "human" ? <Link to="/conversas" className="self-center text-[12px] font-semibold text-primary">Assumir</Link> : <Link to="/suporte" className="self-center text-[12px] font-semibold text-primary">Revisar</Link>}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
          <DashGoals />
          <SupportDashRow />
          <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
            <Section title="Próximas conversas" subtitle="Horário de Brasília · America/Sao_Paulo" actions={<Link to="/agenda" search={{ period: "all" }} className="flex items-center gap-1 text-[12px] font-semibold text-primary">Ver agenda <ArrowRight className="h-4 w-4" /></Link>} bodyClassName="p-0 pt-3">
              {!i?.upcoming.length ? <p className="px-5 pb-5 text-sm text-muted-foreground">Nenhuma reunião agendada.</p> : (
                <table className="w-full text-[12px]">
                  <thead className="border-y bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Contato</th><th className="px-3 py-3 font-medium">Quando</th><th className="px-3 py-3 font-medium">Presença</th><th /></tr></thead>
                  <tbody>{i.upcoming.map((m) => { const c = m.contact as { id: string; name: string; company?: { name?: string } | null } | null; return (
                    <tr key={m.id} className="border-b last:border-0">
                      <td className="px-5 py-3"><div className="flex items-center gap-3"><Initials name={c?.name ?? "?"} /><div><p className="font-semibold">{c?.name ?? m.title}</p><p className="text-muted-foreground">{c?.company?.name ?? m.title}</p></div></div></td>
                      <td className="px-3 py-3">{new Date(m.starts_at).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" })}<br /><span className="text-muted-foreground">{new Date(m.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span></td>
                      <td className="px-3 py-3"><Badge tone={m.status === "confirmado" ? "green" : "orange"}>{m.status === "confirmado" ? "Confirmada" : "A confirmar"}</Badge></td>
                      <td className="px-3 py-3 text-right">{c && <Link to="/crm/leads/$id" params={{ id: c.id }} aria-label="Abrir lead" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border"><ChevronRight className="h-4 w-4" /></Link>}</td>
                    </tr>); })}</tbody>
                </table>
              )}
            </Section>
            <Section title="Do contato ao próximo passo" subtitle="Contatos únicos na base">
              <ul className="space-y-4">
                {(i?.funnel ?? []).map((f, idx, arr) => (
                  <li key={f.label}>
                    <div className="mb-1.5 flex justify-between text-[11px] text-muted-foreground"><span>{f.label}</span><span className="font-semibold text-foreground">{f.value}</span></div>
                    <div className="h-1.5 rounded-full bg-muted"><div className={`h-1.5 rounded-full ${idx === arr.length - 1 ? "bg-success" : idx === 0 ? "bg-primary" : idx === 1 ? "bg-primary/75" : "bg-primary/45"}`} style={{ width: `${arr[0].value ? (f.value / arr[0].value) * 100 : 0}%` }} /></div>
                  </li>
                ))}
              </ul>
              <p className="mt-5 rounded-lg bg-success/10 px-4 py-3 text-[11px] text-muted-foreground">Qualificação, agendamento e presença são etapas diferentes.</p>
            </Section>
          </div>
          <SiteConversions period={period} />
        </>
      )}
    </Page>
  );
}

type Day = { label: string; values: Record<string, number> };
function ChartTotals({ data }: { data: Day[] }) {
  const conv = data.reduce((sum, d) => sum + (d.values.conversas ?? 0), 0);
  const qual = data.reduce((sum, d) => sum + (d.values.qualificadas ?? 0), 0);
  return (
    <div className="flex items-baseline gap-1.5 text-[12px] text-muted-foreground">
      <span className="font-display text-[26px] font-semibold leading-none text-foreground tabular-nums">{conv}</span>{conv === 1 ? "conversa" : "conversas"} ·
      <span className="font-display text-[26px] font-semibold leading-none text-primary tabular-nums">{qual}</span>{qual === 1 ? "qualificada" : "qualificadas"}
    </div>
  );
}

/** Colunas com trilho listrado: barra clara = conversas, parte sólida = qualificadas; selo com o valor acima de cada barra. */
function BarChart({ data }: { data: Day[] }) {
  const peakOf = (d: Day) => Math.max(d.values.conversas ?? 0, d.values.qualificadas ?? 0);
  const max = Math.max(0, ...data.map(peakOf));
  const top = Math.max(4, Math.ceil(max / 2) * 2);
  const best = max > 0 ? data.findIndex((d) => peakOf(d) === max) : -1;
  return (
    <div className="flex gap-3 px-5 pb-4 pt-6" role="img" aria-label="Conversas e conversas qualificadas nos últimos sete dias">
      <div className="flex h-[220px] flex-col justify-between text-[10px] text-muted-foreground tabular-nums">{[top, top / 2, 0].map((k) => <span key={k}>{k}</span>)}</div>
      <div className="flex flex-1 gap-2 sm:gap-3">
        {data.map((d, idx) => {
          const c = d.values.conversas ?? 0;
          const q = d.values.qualificadas ?? 0;
          const h = (peakOf(d) / top) * 100;
          const qh = peakOf(d) ? (q / peakOf(d)) * 100 : 0;
          const isBest = idx === best;
          const isToday = idx === data.length - 1;
          const pill = peakOf(d) === 0 ? "–" : q > 0 ? `${c} · ${q} qual.` : String(c);
          return (
            <div key={d.label} className="flex min-w-0 flex-1 flex-col items-center gap-2.5">
              <div className="relative h-[220px] w-full rounded-[14px] bg-[repeating-linear-gradient(135deg,var(--muted)_0_6px,color-mix(in_oklab,var(--muted)_40%,transparent)_6px_12px)]">
                {h > 0 && (
                  <div className={`absolute inset-x-[12%] bottom-0 flex flex-col justify-end overflow-hidden rounded-xl ${isBest ? "bg-gradient-to-b from-primary/55 to-primary/20" : "bg-gradient-to-b from-primary/35 to-primary/10"}`} style={{ height: `${h}%` }}>
                    {q > 0 && <div className="bg-primary" style={{ height: `${qh}%` }} />}
                  </div>
                )}
                <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] tabular-nums ${isBest ? "bg-primary font-semibold text-primary-foreground" : "bg-card text-muted-foreground shadow-sm"}`} style={{ bottom: `calc(${h}% + 8px)` }}>{pill}</span>
              </div>
              <span className={`whitespace-nowrap text-[12px] ${isToday ? "font-semibold text-primary" : isBest ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{d.label}{isToday ? " · hoje" : ""}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const DAYS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };
type Sub = { id: string; created_at: string; contact_id: string | null; data: { form?: string; lead?: { name?: string; email?: string } }; source: { page?: string; utm?: Record<string, string>; referrer?: string }; contact?: { name: string } | null };
function originOf(s: Sub) {
  const u = s.source?.utm ?? {};
  if (u.utm_source) return `${u.utm_source}${u.utm_medium ? ` / ${u.utm_medium}` : ""}`;
  if (u.gclid) return "google / cpc";
  if (u.fbclid) return "facebook / social";
  // sem campanha: a origem é a página (URL) onde o formulário foi enviado
  try { if (s.source?.page) { const p = new URL(s.source.page); return (p.hostname.replace(/^www\./, "") + p.pathname.replace(/\/$/, "")); } } catch { /* URL inválida */ }
  try { return s.source?.referrer ? new URL(s.source.referrer).hostname.replace(/^www\./, "") : "direto"; } catch { return "direto"; }
}
function SiteConversions({ period }: { period: string }) {
  const since = DAYS[period] ? new Date(Math.floor(Date.now() / 3600_000) * 3600_000 - DAYS[period] * 86400_000).toISOString() : undefined;
  const q = useRows({ table: "form_submissions", select: "id,created_at,contact_id,data,source,contact:contacts(name)", eq: { origin: "site" }, gte: since ? { created_at: since } : undefined, order: "created_at", limit: 500 });
  const rows = (q.data?.rows ?? []) as Sub[];
  const rank = (key: (s: Sub) => string) => Object.entries(rows.reduce<Record<string, number>>((a, s) => { const k = key(s); a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const byOrigin = rank(originOf);
  const byCampaign = rank((s) => s.source?.utm?.utm_campaign ?? "sem campanha");
  return (
    <section className="mt-5 rounded-[14px] border bg-card p-5">
      <div className="mb-4 flex items-baseline justify-between"><h2 className="text-sm font-semibold">Conversões do site</h2><span className="text-2xl font-semibold">{q.data?.total ?? 0}</span></div>
      {!rows.length ? <p className="text-sm text-muted-foreground">Nenhuma conversão no período.</p> : (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr_1fr]">
          <ul className="space-y-2 text-sm">
            {rows.slice(0, 8).map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-2 border-b pb-2 last:border-0">
                <div className="min-w-0">
                  {s.contact_id ? <Link to="/crm/leads/$id" params={{ id: s.contact_id }} className="font-medium text-primary hover:underline">{s.contact?.name ?? s.data?.lead?.name ?? "Lead"}</Link> : <span className="font-medium">{s.data?.lead?.name ?? "Sem contato"}</span>}
                  <p className="truncate text-xs text-muted-foreground">{s.data?.form ?? "Formulário"} · {originOf(s)}{s.source?.utm?.utm_campaign ? ` · ${s.source.utm.utm_campaign}` : ""}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              </li>
            ))}
          </ul>
          <Rank title="Por origem" items={byOrigin} />
          <Rank title="Por campanha" items={byCampaign} />
        </div>
      )}
    </section>
  );
}
function Rank({ title, items }: { title: string; items: [string, number][] }) {
  return (
    <div><p className="mb-2 text-xs font-semibold text-muted-foreground">{title}</p>
      <ul className="space-y-1 text-sm">{items.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="text-muted-foreground">{n}</span></li>)}</ul>
    </div>
  );
}

function SupportDashRow() {
  const { q } = useSupportOverview();
  if (!q.data?.groups) return null;
  return <><p className="mb-2 font-display text-[13px] font-extrabold text-muted-foreground">Suporte</p><SupportStatRow data={q.data} link /></>;
}

/** Metas do trimestre (mesma consulta padrão de Relatórios, então reaproveita o cache). Vendedores não veem relatórios: some sem erro. */
function DashGoals() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getReport);
  const f = { period: "quarter" as const, ownerId: "", pipelineId: "", source: "", page: 0 };
  const q = useQuery({ queryKey: ["report", tenant.id, f], queryFn: () => fn({ data: { tenantId: tenant.id, ...f } }), retry: false });
  if (!q.data) return null;
  const r = q.data;
  const total = (kind: "setup" | "mrr") => {
    const goals = r.sellers.map((seller) => seller[kind].goal).filter((value): value is number => value != null);
    return { goal: goals.length ? goals.reduce((sum, value) => sum + value, 0) : null, won: r.sellers.reduce((sum, seller) => sum + (seller[kind].won ?? 0), 0) };
  };
  return (
    <section className="my-5 rounded-[14px] border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div><h2 className="font-display text-[15px] font-extrabold">Metas do trimestre</h2><p className="mt-0.5 text-[11px] text-muted-foreground">{r.goalQuarter.label} · realizado pela equipe</p></div>
        <Link to="/relatorios" className="flex items-center gap-1 text-[12px] font-semibold text-primary">Ver relatório <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {(["setup", "mrr"] as const).map((kind) => {
          const { goal, won } = total(kind);
          const pct = goalPct(won, goal);
          const label = kind === "setup" ? "Setup" : "MRR";
          return <div key={kind} className="rounded-xl border border-primary/10 bg-primary/[0.035] px-4 py-3">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-semibold text-muted-foreground">Meta de {label}</p><p className="mt-1 font-display text-[22px] font-extrabold leading-none tabular-nums">{pct == null ? "—" : `${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</p></div>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-primary shadow-sm"><Target className="h-4 w-4" /></span>
            </div>
            <div role={pct == null ? undefined : "progressbar"} aria-label={`Meta de ${label}`} aria-valuenow={pct == null ? undefined : Math.min(100, Math.round(pct))} aria-valuemin={pct == null ? undefined : 0} aria-valuemax={pct == null ? undefined : 100} className="mt-3 h-2 overflow-hidden rounded-full bg-primary/10"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }} /></div>
            <p className="mt-2 text-[11px] text-muted-foreground">{goal == null || goal <= 0 ? "Meta ainda não definida" : `${shortMoney(won, r.currency)} de ${shortMoney(goal, r.currency)}`}</p>
          </div>;
        })}
      </div>
    </section>
  );
}

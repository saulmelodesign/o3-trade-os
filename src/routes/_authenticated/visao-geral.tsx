import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users, Briefcase, CalendarCheck, ArrowRight, Sparkles } from "lucide-react";
import { getDashboard } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, formatBRL, type Period } from "@/lib/crm-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { useRows } from "@/hooks/use-rows";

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
  const q = useQuery({ queryKey: ["dashboard", tenant.id, period], queryFn: () => fetchDash({ data: { tenantId: tenant.id, period } }) });

  return (
    <div className="p-6 lg:px-8">
      <PageTitle
        title="Sua operação, em movimento."
        subtitle={`${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())} · ${tenant.name}`}
        actions={
          <select aria-label="Período" value={period} onChange={(e) => navigate({ search: { period: e.target.value as Period } })} className="h-10 rounded-lg border bg-card px-3 text-sm font-medium">
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        }
      />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <>
          <Link to="/conversas" className="mb-6 flex items-center gap-4 rounded-[14px] border border-primary/15 bg-accent/60 p-4 transition hover:border-primary/40">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm"><Sparkles className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">O próximo bom contato pode estar a uma conversa de distância.</span>
              <span className="block text-xs text-muted-foreground">{q.data.leads} leads na base · {q.data.openDeals.count} oportunidades abertas · {q.data.meetings} reuniões agendadas</span>
            </span>
            <span className="hidden items-center gap-1 text-sm font-semibold text-primary sm:flex">Abrir conversas <ArrowRight className="h-4 w-4" /></span>
          </Link>
          <div className="grid gap-4 md:grid-cols-3">
            <Link to="/crm/leads" search={{ period, q: "", page: 0 }} className="group rounded-[14px] border bg-card p-5 transition hover:border-primary/50 hover:shadow-md">
              <Kpi icon={Users} label="Leads na base" value={String(q.data.leads)} hint="contatos únicos" />
            </Link>
            <Link to="/crm/oportunidades" search={{ period, status: "open", view: "table" }} className="group rounded-[14px] border bg-card p-5 transition hover:border-primary/50 hover:shadow-md">
              <Kpi icon={Briefcase} label="Pipeline em aberto" value={formatBRL(q.data.openDeals.amount)} hint={`${q.data.openDeals.count} negócios abertos`} />
            </Link>
            <Link to="/agenda" search={{ period }} className="group rounded-[14px] border bg-card p-5 transition hover:border-primary/50 hover:shadow-md">
              <Kpi icon={CalendarCheck} label="Reuniões agendadas" value={String(q.data.meetings)} hint="agendadas ou confirmadas" />
            </Link>
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section className="rounded-[14px] border bg-card p-5">
              <h2 className="mb-4 text-sm font-semibold">Pipeline por etapa</h2>
              {q.data.stages.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma oportunidade no período.</p> : (
                <ul className="space-y-3">
                  {q.data.stages.map((s) => {
                    const max = Math.max(...q.data.stages.map((x) => x.count));
                    return (
                      <li key={s.name}>
                        <div className="mb-1 flex justify-between text-xs"><span>{s.name}</span><span className="text-muted-foreground">{s.count} · {formatBRL(s.amount)}</span></div>
                        <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(s.count / max) * 100}%` }} /></div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <section className="rounded-[14px] border bg-card p-5">
              <h2 className="mb-4 text-sm font-semibold">Próximas reuniões</h2>
              {q.data.upcoming.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma reunião agendada.</p> : (
                <ul className="space-y-3 text-sm">
                  {q.data.upcoming.map((m) => (
                    <li key={m.id}>
                      <p className="font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">{new Date(m.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {m.owner_name ?? "—"}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <SiteConversions period={period} />
        </>
      )}
    </div>
  );
}

function Kpi({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="flex items-start justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-primary"><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-3 font-display text-3xl font-extrabold tracking-tight text-foreground" data-testid={`kpi-${label}`}>{value}</p>
      <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
        <span>{hint ?? "\u00a0"}</span>
        <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:text-primary" />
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
    <section className="mt-6 rounded-[14px] border bg-card p-5">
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

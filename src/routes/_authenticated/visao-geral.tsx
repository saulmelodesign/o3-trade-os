import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users, Briefcase, CalendarCheck, ArrowRight } from "lucide-react";
import { getDashboard } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, formatBRL, type Period } from "@/lib/crm-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";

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
    <div className="mx-auto max-w-6xl p-6">
      <PageTitle
        title="Visão geral"
        subtitle={tenant.name}
        actions={
          <select aria-label="Período" value={period} onChange={(e) => navigate({ search: { period: e.target.value as Period } })} className="h-9 rounded-lg border bg-card px-3 text-sm">
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        }
      />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Link to="/crm/leads" search={{ period, q: "", page: 0 }} className="group rounded-2xl border bg-card p-5 shadow-sm transition hover:border-primary">
              <Kpi icon={Users} label="Leads na base" value={String(q.data.leads)} />
            </Link>
            <Link to="/crm/oportunidades" search={{ period, status: "open", view: "table" }} className="group rounded-2xl border bg-card p-5 shadow-sm transition hover:border-primary">
              <Kpi icon={Briefcase} label="Pipeline em aberto" value={formatBRL(q.data.openDeals.amount)} hint={`${q.data.openDeals.count} negócios abertos`} />
            </Link>
            <Link to="/agenda" search={{ period }} className="group rounded-2xl border bg-card p-5 shadow-sm transition hover:border-primary">
              <Kpi icon={CalendarCheck} label="Reuniões agendadas" value={String(q.data.meetings)} hint="agendadas ou confirmadas" />
            </Link>
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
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
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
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
        </>
      )}
    </div>
  );
}

function Kpi({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span className="flex items-center gap-2"><Icon className="h-4 w-4 text-primary" /> {label}</span>
        <ArrowRight className="h-4 w-4 opacity-0 transition group-hover:opacity-100" />
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight" data-testid={`kpi-${label}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

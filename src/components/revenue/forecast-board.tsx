import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getForecastBoard, saveForecastBoardGoals } from "@/lib/forecast-board.functions";
import type { ForecastBoard as Board, Row, Series } from "@/lib/forecast-board-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { ErrorState, LoadingState } from "./states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Paleta categórica validada (ordem fixa; nunca reciclada). */
const PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"];
const OTHER = "#9aa3b2";
const PREV = "#c4cbd6";
const GRID = "hsl(var(--border, 220 13% 91%))";
const axis = { fontSize: 10, fill: "currentColor" } as const;

type Money = (v: number | null | undefined) => string;

export function ForecastMeeting() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getForecastBoard);
  const q = useQuery({
    queryKey: ["forecast-board", tenant.id],
    queryFn: () => fn({ data: { tenantId: tenant.id } }),
    // painel pesado (todos os negócios e o histórico): vale por 5 min e não recarrega ao voltar à aba
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const [goalsOpen, setGoalsOpen] = useState(false);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState message={(q.error as Error).message} />;
  const b = q.data!;
  const money: Money = (v) =>
    v === null || v === undefined
      ? "—"
      : v.toLocaleString("pt-BR", {
          style: "currency",
          currency: b.currency,
          maximumFractionDigits: 0,
        });
  const manage = tenant.role === "admin" || tenant.role === "gestor";
  const range = `Últimas 13 semanas (${b.weekRange.from} a ${b.weekRange.to})`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border bg-card px-5 py-3 text-[12px] text-muted-foreground">
        <span>
          Período: {range} · Trimestre {b.forecast.label} · semana anterior {b.weekRange.lastWeek}
        </span>
        {manage && (
          <Button size="sm" variant="outline" onClick={() => setGoalsOpen(!goalsOpen)}>
            {goalsOpen ? "Fechar metas" : "Metas do painel"}
          </Button>
        )}
      </div>
      {goalsOpen && <GoalsEditor board={b} onDone={() => setGoalsOpen(false)} />}

      <Group title="Inbound">
        <Panel title="Inbound: novos contatos por semana" hint={range} wide>
          <WeeklyBars data={b.inbound.contacts} avg />
        </Panel>
        <Panel
          title="Inbound: novos contatos x tri anterior"
          hint={`${b.inbound.contactsQuarter.label} x ${b.inbound.contactsQuarter.prevLabel}`}
        >
          <QuarterBars data={b.inbound.contactsQuarter} />
        </Panel>
        <Panel
          title="Inbound: negócios agendados por semana"
          hint={`Negócios inbound criados no pipeline de vendas · ${range} · por proprietário`}
          wide
        >
          <WeeklyBars data={b.inbound.scheduled} avg />
        </Panel>
        <Panel
          title="Inbound: negócios criados x tri anterior"
          hint={`${b.inbound.created.label} x ${b.inbound.created.prevLabel}`}
        >
          <QuarterBars data={b.inbound.created} />
        </Panel>
        <Panel
          title="Inbound: propostas enviadas por semana"
          hint={`Entrada em “Proposta enviada” · ${range}`}
          wide
        >
          <WeeklyBars data={b.inbound.proposals} avg />
        </Panel>
        <Panel
          title="Inbound: propostas enviadas x tri anterior"
          hint={`${b.inbound.proposalsQuarter.label} x ${b.inbound.proposalsQuarter.prevLabel}`}
        >
          <QuarterBars data={b.inbound.proposalsQuarter} />
        </Panel>
        <Panel
          title="Inbound: qualificação de entrada"
          hint="Oportunidade qualificada? · negócios inbound das 13 semanas"
        >
          <Donut items={b.inbound.qualification} />
        </Panel>
        <Panel
          title="Meta de propostas inbound"
          hint={`Propostas enviadas no trimestre ${b.forecast.label}`}
        >
          <Gauge
            value={b.inbound.proposalGoal.value}
            goal={b.inbound.proposalGoal.goal}
            format={(v) => String(v)}
          />
        </Panel>
        <Panel
          title="Inbound: conversão de negócios para SQL"
          hint={`Criados no tri: ${b.inbound.sqlRate.num} chegaram a Proposta de ${b.inbound.sqlRate.den} que agendaram`}
        >
          <Gauge pct={b.inbound.sqlRate.value} />
        </Panel>
        <Panel
          title="No-show inbound"
          hint={`Criados no tri: ${b.inbound.noShow.num} de ${b.inbound.noShow.den} agendados não chegaram a Reunião realizada`}
        >
          <Gauge pct={b.inbound.noShow.value} bad />
        </Panel>
        <Panel
          title="Inbound: média de dias até a abertura do negócio"
          hint="Do cadastro do contato à criação do negócio"
          wide
        >
          <DaysLine data={b.inbound.daysToDeal} />
        </Panel>
      </Group>

      <Group title="Outbound e eventos">
        <Panel
          title="Outbound / eventos: agendamentos por semana"
          hint={`${range} · por origem`}
          wide
        >
          <WeeklyBars data={b.outbound.scheduled} />
        </Panel>
        <Panel
          title="Outbound: agendamentos x tri anterior"
          hint={`${b.outbound.scheduledQuarter.label} x ${b.outbound.scheduledQuarter.prevLabel}`}
        >
          <QuarterBars data={b.outbound.scheduledQuarter} />
        </Panel>
        <Panel
          title="Outbound: novos negócios na última semana"
          hint={`Semana de ${b.weekRange.lastWeek}`}
          wide
        >
          <DealTable
            rows={b.outbound.newLastWeek}
            money={money}
            cols={["title", "stage", "owner", "createdAt"]}
          />
        </Panel>
        <Panel
          title="Outbound: qualificados"
          hint={`${b.outbound.qualified.num} de ${b.outbound.qualified.den} negócios outbound`}
        >
          <Gauge pct={b.outbound.qualified.value} />
        </Panel>
      </Group>

      <Group title="Parcerias">
        <Panel title="Parcerias: novos negócios por semana" hint={range} wide>
          <WeeklyBars data={b.partners.newDeals} />
        </Panel>
        <Panel
          title="Parcerias: novos negócios na última semana"
          hint={`Semana de ${b.weekRange.lastWeek}`}
        >
          <DealTable rows={b.partners.newLastWeek} money={money} cols={["title", "owner"]} />
        </Panel>
        <Panel
          title="Novos parceiros no pipeline por semana"
          hint={`Pipeline Parceiros O3 Trade · ${range}`}
          wide
        >
          <WeeklyBars data={b.partners.newPartners} />
        </Panel>
        <Panel
          title="Parcerias: propostas enviadas x tri anterior"
          hint={`${b.partners.proposalsQuarter.label} x ${b.partners.proposalsQuarter.prevLabel}`}
        >
          <QuarterBars data={b.partners.proposalsQuarter} />
        </Panel>
        <Panel title="Parcerias: propostas enviadas por semana" hint={range} wide>
          <WeeklyBars data={b.partners.proposals} />
        </Panel>
      </Group>

      <Group title={`Forecast · ${b.forecast.label}`}>
        <Panel
          title="Forecast: este tri"
          hint="Negociação, Proposta aceita, Compliance e Contrato com fechamento no trimestre"
        >
          <Kpis
            items={[
              ["Setup", money(b.forecast.setup)],
              ["MRR", money(b.forecast.mrr)],
              ["Negócios", String(b.forecast.count)],
            ]}
          />
        </Panel>
        <Panel title="Forecast parcerias: este tri" hint="Origem Parcerias">
          <Kpis
            items={[
              ["Setup", money(b.forecast.partner.setup)],
              ["MRR", money(b.forecast.partner.mrr)],
              ["Negócios", String(b.forecast.partner.count)],
            ]}
          />
        </Panel>
        <Panel title="Negócios em estoque" hint="Abertos de Reunião realizada até Contrato">
          <p className="mt-4 font-display text-5xl font-extrabold tracking-tight">
            {b.stock.total}
          </p>
        </Panel>
        <Panel title="Forecast: este tri (lista)" hint={`${b.forecast.list.length} negócios`} full>
          <DealTable
            rows={b.forecast.list}
            money={money}
            cols={[
              "title",
              "closeAt",
              "owner",
              "stage",
              "setup",
              "mrr",
              "source",
              "plan",
              "priority",
            ]}
          />
        </Panel>
        <Panel title="Meta de setup" hint="Ganho no trimestre x meta somada do time">
          <Gauge
            value={b.forecast.goals.setup.value}
            goal={b.forecast.goals.setup.goal}
            format={money}
          />
        </Panel>
        <Panel title="Meta de MRR" hint="Ganho no trimestre x meta somada do time">
          <Gauge
            value={b.forecast.goals.mrr.value}
            goal={b.forecast.goals.mrr.goal}
            format={money}
          />
        </Panel>
        <Panel title="Parcerias: metas" hint="Setup e MRR ganhos com origem Parcerias">
          <div className="grid grid-cols-2 gap-2">
            <Gauge
              small
              value={b.forecast.goals.partnerSetup.value}
              goal={b.forecast.goals.partnerSetup.goal}
              format={money}
              label="Setup"
            />
            <Gauge
              small
              value={b.forecast.goals.partnerMrr.value}
              goal={b.forecast.goals.partnerMrr.goal}
              format={money}
              label="MRR"
            />
          </div>
        </Panel>
      </Group>

      <Group title="Propostas, estoque e perdas">
        <Panel
          title="Negócios com proposta x mês de entrada"
          hint="Últimos 12 meses · por origem"
          wide
        >
          <MonthBars series={b.proposalsByMonth.series} rows={b.proposalsByMonth.rows} />
        </Panel>
        <Panel title="Estoque por vendedor" hint="Reunião realizada até Contrato">
          <OwnerBars items={b.stock.byOwner} />
        </Panel>
        <Panel title="Negócios movidos para perdido por semana" hint={`${range} · por origem`} wide>
          <WeeklyBars data={b.lost.weekly} />
        </Panel>
        <Panel
          title="Perdidos na semana anterior (com proposta)"
          hint={`Semana de ${b.weekRange.lastWeek}`}
        >
          <DealTable rows={b.lost.lastWeek} money={money} cols={["title", "setup", "mrr"]} />
        </Panel>
      </Group>

      <Group title="Implantação">
        <Panel title="Clientes em implantação" hint="Casos abertos do processo de Onboarding" full>
          {!b.onboarding.length ? (
            <Empty />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Cliente</th>
                    <th className="pr-3">Empresa</th>
                    <th className="pr-3">Etapa</th>
                    <th className="pr-3">Criado em</th>
                    <th>Responsável</th>
                  </tr>
                </thead>
                <tbody>
                  {b.onboarding.map((c, k) => (
                    <tr key={k} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">
                        <Link to="/operacoes" className="text-primary hover:underline">
                          {c.title}
                        </Link>
                      </td>
                      <td className="pr-3">{c.company_name ?? "—"}</td>
                      <td className="pr-3">{c.stage_label}</td>
                      <td className="pr-3">{new Date(c.created_at).toLocaleDateString("pt-BR")}</td>
                      <td>{c.owner ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-[13px] font-extrabold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}
function Panel({
  title,
  hint,
  children,
  wide,
  full,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
  full?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[14px] border bg-card p-4",
        wide && "xl:col-span-2",
        full && "md:col-span-2 xl:col-span-3",
      )}
    >
      <h3 className="text-[13px] font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}
const Empty = () => (
  <p className="py-10 text-center text-[12px] text-muted-foreground">Sem dados no período.</p>
);

function TipBox({
  active,
  payload,
  label,
  series,
}: {
  active?: boolean;
  payload?: { dataKey: string; value: number; color?: string }[];
  label?: string;
  series?: Series;
}) {
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => p.value);
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-[11px] shadow-md">
      <p className="mb-1 font-semibold">{label}</p>
      {!items.length ? (
        <p className="text-muted-foreground">0</p>
      ) : (
        items.map((p) => (
          <p key={p.dataKey} className="flex items-center gap-1.5">
            <i className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
            {series?.find((s) => s.key === p.dataKey)?.label ?? p.dataKey}:{" "}
            <strong>{p.value}</strong>
          </p>
        ))
      )}
    </div>
  );
}
function Legend({ series }: { series: Series }) {
  if (series.length < 2) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {series.map((s, k) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <i
            className="h-2 w-2 rounded-sm"
            style={{ background: s.key === "other" ? OTHER : PALETTE[k % PALETTE.length] }}
          />
          {s.label}
        </span>
      ))}
    </div>
  );
}
const colorOf = (s: Series[number], k: number) =>
  s.key === "other" ? OTHER : PALETTE[k % PALETTE.length];

function WeeklyBars({
  data,
  avg,
}: {
  data: { series: Series; rows: Row[]; total: number; avg: number };
  avg?: boolean;
}) {
  if (!data.total) return <Empty />;
  return (
    <>
      <div className="h-52 text-muted-foreground">
        <ResponsiveContainer>
          <BarChart data={data.rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
            <XAxis
              dataKey="week"
              tick={axis}
              tickLine={false}
              axisLine={false}
              interval={0}
              angle={-35}
              textAnchor="end"
              height={40}
            />
            <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "rgba(0,0,0,0.04)" }}
              content={<TipBox series={data.series} />}
            />
            {avg && (
              <ReferenceLine
                y={data.avg}
                stroke="currentColor"
                strokeDasharray="4 4"
                label={{
                  value: `Média ${data.avg}`,
                  position: "insideTopLeft",
                  fontSize: 10,
                  fill: "currentColor",
                }}
              />
            )}
            {data.series.map((s, k) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="a"
                fill={colorOf(s, k)}
                stroke="var(--card, #fff)"
                strokeWidth={1}
                radius={k === data.series.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={28}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Legend series={data.series} />
      <p className="mt-1 text-[11px] text-muted-foreground">
        Total {data.total} · média {data.avg}/semana
      </p>
    </>
  );
}
function QuarterBars({
  data,
}: {
  data: {
    rows: { month: string; atual: number; anterior: number }[];
    current: number;
    previous: number;
    label: string;
    prevLabel: string;
  };
}) {
  if (!data.current && !data.previous) return <Empty />;
  const series: Series = [
    { key: "anterior", label: data.prevLabel },
    { key: "atual", label: data.label },
  ];
  return (
    <>
      <div className="h-52 text-muted-foreground">
        <ResponsiveContainer>
          <BarChart data={data.rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
            <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} content={<TipBox series={series} />} />
            <Bar dataKey="anterior" fill={PREV} radius={[4, 4, 0, 0]} maxBarSize={26} />
            <Bar dataKey="atual" fill={PALETTE[0]} radius={[4, 4, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-sm" style={{ background: PREV }} />
          {data.prevLabel}: <strong className="text-foreground">{data.previous}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2 w-2 rounded-sm" style={{ background: PALETTE[0] }} />
          {data.label}: <strong className="text-foreground">{data.current}</strong>
        </span>
      </div>
    </>
  );
}
function MonthBars({ series, rows }: { series: Series; rows: Row[] }) {
  if (!series.length) return <Empty />;
  return (
    <>
      <div className="h-56 text-muted-foreground">
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
            <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} content={<TipBox series={series} />} />
            {series.map((s, k) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="a"
                fill={colorOf(s, k)}
                stroke="var(--card, #fff)"
                strokeWidth={1}
                radius={k === series.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={28}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Legend series={series} />
    </>
  );
}
function DaysLine({ data }: { data: { week: string; dias: number | null; n: number }[] }) {
  if (!data.some((d) => d.dias !== null)) return <Empty />;
  return (
    <div className="h-52 text-muted-foreground">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} strokeDasharray="3 3" />
          <XAxis
            dataKey="week"
            tick={axis}
            tickLine={false}
            axisLine={false}
            interval={0}
            angle={-35}
            textAnchor="end"
            height={40}
          />
          <YAxis tick={axis} tickLine={false} axisLine={false} />
          <Tooltip
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <div className="rounded-lg border bg-card px-3 py-2 text-[11px] shadow-md">
                  <p className="font-semibold">{label}</p>
                  <p>
                    {payload[0].value ?? "—"} dias · {(payload[0].payload as { n: number }).n}{" "}
                    negócios
                  </p>
                </div>
              ) : null
            }
          />
          <Line dataKey="dias" stroke={PALETTE[0]} strokeWidth={2} dot={{ r: 4 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
function Donut({ items }: { items: { label: string; value: number }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return <Empty />;
  const colors = [PALETTE[2], PALETTE[1], OTHER];
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-40 w-40 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="label"
              innerRadius={48}
              outerRadius={70}
              paddingAngle={2}
              stroke="none"
            >
              {items.map((_, k) => (
                <Cell key={k} fill={colors[k]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: number, n: string) => [`${v} (${Math.round((v / total) * 100)}%)`, n]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-2xl font-extrabold">{total}</p>
            <p className="text-[10px] text-muted-foreground">negócios</p>
          </div>
        </div>
      </div>
      <ul className="space-y-1.5 text-[12px]">
        {items.map((i, k) => (
          <li key={i.label} className="flex items-center gap-2">
            <i className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[k] }} />
            {i.label}: <strong>{i.value}</strong>{" "}
            <span className="text-muted-foreground">({Math.round((i.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
/** Velocímetro: com meta (valor/meta) ou percentual puro. */
function Gauge({
  value,
  goal,
  pct,
  format,
  bad,
  small,
  label,
}: {
  value?: number;
  goal?: number | null;
  pct?: number | null;
  format?: (v: number) => string;
  bad?: boolean;
  small?: boolean;
  label?: string;
}) {
  const ratio =
    pct !== undefined ? (pct === null ? null : pct / 100) : goal ? (value ?? 0) / goal : null;
  const shown = ratio === null ? null : Math.max(0, Math.min(1, ratio));
  const r = 60,
    cx = 70,
    cy = 70;
  const arc = (t: number) => {
    const a = Math.PI * (1 - t);
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const [ex, ey] = arc(shown ?? 0);
  const color = bad ? (shown !== null && shown > 0.2 ? PALETTE[1] : PALETTE[2]) : PALETTE[0];
  return (
    <div className="flex flex-col items-center">
      {label && <p className="text-[11px] font-medium text-muted-foreground">{label}</p>}
      <svg
        viewBox="0 0 140 80"
        className={small ? "w-32" : "w-48"}
        role="img"
        aria-label={ratio === null ? "Sem meta definida" : `${Math.round(ratio * 1000) / 10}%`}
      >
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={PREV}
          strokeWidth={12}
          strokeLinecap="round"
          opacity={0.45}
        />
        {shown !== null && shown > 0 && (
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ex} ${ey}`}
            fill="none"
            stroke={color}
            strokeWidth={12}
            strokeLinecap="round"
          />
        )}
      </svg>
      <p
        className={cn(
          "-mt-6 font-display font-extrabold tracking-tight",
          small ? "text-lg" : "text-3xl",
        )}
      >
        {ratio === null ? "—" : `${(Math.round(ratio * 1000) / 10).toLocaleString("pt-BR")}%`}
      </p>
      {pct === undefined && (
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          {format ? format(value ?? 0) : value}{" "}
          {goal ? `de ${format ? format(goal) : goal}` : "· sem meta definida"}
        </p>
      )}
    </div>
  );
}
function Kpis({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map(([l, v]) => (
        <div key={l}>
          <p className="text-[11px] text-muted-foreground">{l}</p>
          <p className="mt-1 font-display text-lg font-extrabold tracking-tight">{v}</p>
        </div>
      ))}
    </div>
  );
}
function OwnerBars({ items }: { items: { name: string; value: number }[] }) {
  if (!items.length) return <Empty />;
  const max = Math.max(...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.name} className="text-[12px]">
          <div className="flex justify-between">
            <span>{i.name}</span>
            <strong>{i.value}</strong>
          </div>
          <div className="mt-1 h-2 rounded-full bg-muted">
            <div
              className="h-2 rounded-full"
              style={{ width: `${(i.value / max) * 100}%`, background: PALETTE[0] }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

type DealLine = Board["forecast"]["list"][number];
const COL: Record<string, string> = {
  title: "Negócio",
  closeAt: "Fechamento",
  owner: "Proprietário",
  stage: "Etapa",
  setup: "Setup",
  mrr: "MRR",
  source: "Origem",
  plan: "Plano",
  priority: "Prioridade",
  createdAt: "Criado em",
};
const PRI: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };
function DealTable({ rows, money, cols }: { rows: DealLine[]; money: Money; cols: string[] }) {
  if (!rows.length) return <Empty />;
  const cell = (r: DealLine, c: string): ReactNode => {
    switch (c) {
      case "title":
        return (
          <Link
            to="/crm/oportunidades/$id"
            params={{ id: r.id }}
            className="font-medium text-primary hover:underline"
          >
            {r.title}
          </Link>
        );
      case "closeAt":
        return r.closeAt ? new Date(`${r.closeAt}T12:00:00`).toLocaleDateString("pt-BR") : "—";
      case "createdAt":
        return new Date(r.createdAt).toLocaleDateString("pt-BR");
      case "setup":
        return money(r.setup);
      case "mrr":
        return money(r.mrr);
      case "priority":
        return r.priority ? (PRI[r.priority] ?? r.priority) : "—";
      default:
        return ((r as Record<string, unknown>)[c] as string) ?? "—";
    }
  };
  return (
    <div className="max-h-80 overflow-auto">
      <table className="w-full text-[12px]">
        <thead className="sticky top-0 border-b bg-card text-left text-[10px] uppercase tracking-wide text-muted-foreground">
          <tr>
            {cols.map((c) => (
              <th
                key={c}
                className={cn("py-2 pr-3", (c === "setup" || c === "mrr") && "text-right")}
              >
                {COL[c]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              {cols.map((c) => (
                <td
                  key={c}
                  className={cn(
                    "py-2 pr-3",
                    (c === "setup" || c === "mrr") && "text-right tabular-nums",
                  )}
                >
                  {cell(r, c) || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GoalsEditor({
  board,
  onDone,
}: {
  board: Board & { currency: string };
  onDone: () => void;
}) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveForecastBoardGoals);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 rounded-[14px] border bg-card p-4 md:grid-cols-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        setBusy(true);
        try {
          await save({ data: { tenantId: tenant.id, ...f } });
          toast.success("Metas salvas");
          await qc.invalidateQueries({ queryKey: ["forecast-board"] });
          onDone();
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="grid gap-1 text-xs">
        Meta de propostas inbound (tri)
        <Input
          name="proposals"
          type="number"
          min="0"
          defaultValue={board.inbound.proposalGoal.goal ?? ""}
        />
      </label>
      <label className="grid gap-1 text-xs">
        Parcerias: meta de setup (R$)
        <Input
          name="partnerSetup"
          type="number"
          min="0"
          defaultValue={board.forecast.goals.partnerSetup.goal ?? ""}
        />
      </label>
      <label className="grid gap-1 text-xs">
        Parcerias: meta de MRR (R$)
        <Input
          name="partnerMrr"
          type="number"
          min="0"
          defaultValue={board.forecast.goals.partnerMrr.goal ?? ""}
        />
      </label>
      <div className="flex items-end gap-2">
        <Button type="submit" disabled={busy}>
          Salvar
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground md:col-span-4">
        Metas de Setup e MRR do time vêm das metas por pessoa (aba Forecast e metas).
      </p>
    </form>
  );
}

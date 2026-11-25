import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { declareForecast, getReport, saveGoal } from "@/lib/reports.functions";
import { Gauge, GaugeCard } from "@/components/revenue/gauge";
import { gaugeTicks, goalPct, shortMoney } from "@/lib/gauge-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { ALERT_LABELS, type PeriodKind } from "@/lib/forecast-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Card, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios e forecast — Azify Revenue" },
      { name: "description", content: "Setup, MRR, forecast ponderado e metas por vendedor." },
      { property: "og:title", content: "Relatórios e forecast — Azify Revenue" },
      {
        property: "og:description",
        content: "Setup, MRR, forecast ponderado e metas por vendedor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reports,
});

type Sum = { sum: number; filled: number; total: number; partial: boolean };
const PERIODS: { v: PeriodKind; l: string }[] = [
  { v: "month", l: "Este mês" },
  { v: "quarter", l: "Este trimestre" },
  { v: "next_quarter", l: "Próximo trimestre" },
];
const STATUS: Record<string, string> = { aberto: "Aberta", ganho: "Ganha", perdido: "Perdida" };
const PRIORITY: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };

function Reports() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getReport);
  const [f, setF] = useState({
    period: "quarter" as PeriodKind,
    ownerId: "",
    pipelineId: "",
    source: "",
    page: 0,
  });
  const q = useQuery({
    queryKey: ["report", tenant.id, f],
    queryFn: () => fn({ data: { tenantId: tenant.id, ...f } }),
  });
  const r = q.data;
  const money = (v: number | null | undefined) =>
    v === null || v === undefined
      ? "—"
      : v.toLocaleString("pt-BR", {
          style: "currency",
          currency: r?.currency ?? "BRL",
          maximumFractionDigits: 0,
        });
  const sumText = (s: Sum) => (s.filled === 0 ? "—" : money(s.sum));
  const sumHint = (s: Sum) =>
    s.total === 0
      ? "nenhum negócio"
      : s.partial
        ? `soma parcial · ${s.filled} de ${s.total} preenchidos`
        : `${s.total} preenchidos`;
  const sel = "h-9 rounded-lg border bg-background px-2 text-sm";
  const manage = tenant.role === "admin" || tenant.role === "gestor";

  return (
    <div className="p-6 lg:px-8">
      <PageTitle
        title="Relatórios"
        subtitle={
          r
            ? `${r.range.label} · valores em ${r.currency} · atualizado ${new Date(r.generatedAt).toLocaleString("pt-BR")}`
            : tenant.name
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <select
          aria-label="Período"
          className={sel}
          value={f.period}
          onChange={(e) => setF({ ...f, page: 0, period: e.target.value as PeriodKind })}
        >
          {PERIODS.map((p) => (
            <option key={p.v} value={p.v}>
              {p.l}
            </option>
          ))}
        </select>
        <select
          aria-label="Vendedor"
          className={sel}
          value={f.ownerId}
          onChange={(e) => setF({ ...f, page: 0, ownerId: e.target.value })}
        >
          <option value="">Todos os responsáveis</option>
          {r?.options.owners.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Pipeline"
          className={sel}
          value={f.pipelineId}
          onChange={(e) => setF({ ...f, page: 0, pipelineId: e.target.value })}
        >
          <option value="">Todos os pipelines</option>
          {r?.options.pipelines.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Origem"
          className={sel}
          value={f.source}
          onChange={(e) => setF({ ...f, page: 0, source: e.target.value })}
        >
          <option value="">Todas as origens</option>
          {r?.options.sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      {q.isLoading ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} />
      ) : (
        r && (
          <div className="space-y-4">
            {r.excludedCurrency > 0 && (
              <p className="rounded-lg border p-3 text-sm">
                {r.excludedCurrency} negócio(s) em outra moeda não entram nas somas em {r.currency}.
                Não foi aplicada conversão cambial.
              </p>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {r.quarters.map((qq) => (
                <Card
                  key={qq.key}
                  title={`${qq.key === "este" ? "Este trimestre" : "Próximo trimestre"} · ${qq.label}`}
                  actions={<Pill>{qq.count} negócios abertos</Pill>}
                >
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Box
                      label="Setup previsto"
                      value={sumText(qq.setup)}
                      hint={sumHint(qq.setup)}
                    />
                    <Box label="MRR previsto" value={sumText(qq.mrr)} hint={sumHint(qq.mrr)} />
                    <Box
                      label="Valor dos negócios"
                      value={sumText(qq.amount)}
                      hint={sumHint(qq.amount)}
                    />
                    <Box
                      label="Forecast ponderado (estimativa)"
                      value={qq.weighted.filled ? money(qq.weighted.sum) : "—"}
                      hint={
                        [
                          qq.weighted.missingProb
                            ? `${qq.weighted.missingProb} sem probabilidade`
                            : "",
                          qq.weighted.missingAmount ? `${qq.weighted.missingAmount} sem valor` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "valor × probabilidade da etapa"
                      }
                    />
                  </div>
                </Card>
              ))}
            </div>

            <GoalGauges sellers={r.sellers} quarter={r.goalQuarter.label} currency={r.currency} filters={[f.ownerId, f.pipelineId, f.source].filter(Boolean).length} />

            <Card title={`Por vendedor · ${r.goalQuarter.label}`}>
              {r.sellers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum responsável com negócios ou metas neste trimestre.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="py-2">Responsável</th>
                        <th>Métrica</th>
                        <th>Meta</th>
                        <th>Ganho</th>
                        <th>% meta</th>
                        <th>Pipeline aberto</th>
                        <th>Lacuna</th>
                        <th>Cobertura</th>
                        <th>Previsão declarada</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.sellers.flatMap((s) =>
                        (["setup", "mrr"] as const).map((m, i) => {
                          const b = s[m];
                          return (
                            <tr key={s.membershipId + m} className="border-t">
                              <td className="py-2">
                                {i === 0 ? (
                                  <>
                                    <span className="font-medium">{s.name}</span>
                                    <span className="block text-xs text-muted-foreground">
                                      Ponderado {money(s.weighted)}
                                    </span>
                                  </>
                                ) : null}
                              </td>
                              <td>
                                {m === "setup" ? "Setup" : "MRR"}
                                {b.partial && (
                                  <span className="block text-[10px] text-muted-foreground">
                                    Valores parciais
                                  </span>
                                )}
                              </td>
                              <td>
                                {manage ? (
                                  <GoalInput
                                    tenantId={tenant.id}
                                    membershipId={s.membershipId}
                                    year={r.goalQuarter.year}
                                    quarter={r.goalQuarter.quarter}
                                    metric={m}
                                    value={b.goal}
                                  />
                                ) : (
                                  money(b.goal)
                                )}
                              </td>
                              <td>{money(b.won)}</td>
                              <td>
                                {b.pct === null ? "—" : `${b.pct.toFixed(0)}%`}
                                {b.pct !== null && (
                                  <div className="mt-1 h-1.5 w-20 rounded bg-muted">
                                    <div
                                      className="h-1.5 rounded bg-primary"
                                      style={{ width: `${Math.min(100, b.pct)}%` }}
                                    />
                                  </div>
                                )}
                              </td>
                              <td>{money(b.open)}</td>
                              <td>{money(b.gap)}</td>
                              <td>{b.coverage === null ? "—" : `${b.coverage.toFixed(1)}×`}</td>
                              <td>
                                <DeclareCell
                                  tenantId={tenant.id}
                                  membershipId={s.membershipId}
                                  year={r.goalQuarter.year}
                                  quarter={r.goalQuarter.quarter}
                                  metric={m}
                                  declared={b.declared}
                                  money={money}
                                />
                              </td>
                            </tr>
                          );
                        }),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card title="Abertos do período por etapa atual">
                <Bars
                  rows={r.charts.byStage.map((x) => ({
                    name: x.name,
                    n: x.count,
                    sub: x.filled
                      ? money(x.amount) + (x.filled < x.count ? " · parcial" : "")
                      : "Sem valor informado",
                  }))}
                />
              </Card>
              <Card title="Negócios do período por origem">
                <Bars
                  rows={r.charts.bySource.map((x) => ({
                    name: x.name,
                    n: x.count,
                    sub: x.filled
                      ? money(x.amount) + (x.filled < x.count ? " · parcial" : "")
                      : "Sem valor informado",
                  }))}
                />
              </Card>
              <Card title="Motivos de perda no período">
                <Bars rows={r.charts.byLoss.map((x) => ({ name: x.name, n: x.count }))} />
              </Card>
            </div>
            <p className="text-xs text-muted-foreground">
              {r.historyTransitions > 0
                ? `Histórico de etapas: ${r.historyTransitions} mudanças registradas desde a ativação.`
                : "Funil histórico indisponível: o histórico de etapas começou a ser registrado agora. A distribuição acima é a situação atual, não conversão."}
            </p>

            <Card title={`Alertas (${r.alerts.length + (r.concentration ? 1 : 0)})`}>
              {r.concentration && (
                <p className="mb-2 flex items-center gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4 text-destructive" />{" "}
                  {Math.round(r.concentration.share * 100)}% do pipeline aberto vem de “
                  {r.concentration.source}”.
                </p>
              )}
              {r.alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum alerta.</p>
              ) : (
                <ul className="grid gap-1 sm:grid-cols-2">
                  {r.alerts.slice(0, 40).map((a) => (
                    <li key={a.id} className="text-sm">
                      <Link
                        to="/crm/oportunidades/$id"
                        params={{ id: a.id }}
                        className="font-medium hover:underline"
                      >
                        {a.title}
                      </Link>{" "}
                      <span className="text-xs text-muted-foreground">
                        — {a.kinds.map((k) => ALERT_LABELS[k]).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title={`Negócios do período (${r.total})`}
              actions={
                r.pending.length ? (
                  <Pill tone="danger">
                    {r.pending.length} encerrados sem data efetiva (fora do período)
                  </Pill>
                ) : undefined
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2">Empresa / oportunidade</th>
                      <th>Lead principal</th>
                      <th>Fechamento</th>
                      <th>Responsável</th>
                      <th>Etapa</th>
                      <th>Setup</th>
                      <th>MRR</th>
                      <th>Valor</th>
                      <th>Origem</th>
                      <th>Prioridade</th>
                      <th>Próximo passo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.list.map((d) => (
                      <tr key={d.id} className="border-t align-top">
                        <td className="py-2">
                          <Link
                            to="/crm/oportunidades/$id"
                            params={{ id: d.id }}
                            className="font-medium text-primary hover:underline"
                          >
                            {d.title}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {d.company?.name ?? "Sem empresa"}
                          </span>
                        </td>
                        <td>{d.contact?.name ?? "—"}</td>
                        <td>
                          {fmtDay(d.status === "aberto" ? d.expected : d.closed)}
                          <span className="block text-xs text-muted-foreground">
                            {d.status === "aberto" ? "previsto" : "efetivo"}
                          </span>
                        </td>
                        <td>{d.ownerName ?? "—"}</td>
                        <td>
                          {d.stageName}
                          <span className="block text-xs text-muted-foreground">
                            {STATUS[d.status]}
                          </span>
                        </td>
                        <td>{money(d.setup)}</td>
                        <td>{money(d.mrr)}</td>
                        <td>{money(d.amount)}</td>
                        <td>
                          {d.sourceLabel}
                          {d.sourceFallback && (
                            <span className="block text-xs text-muted-foreground">
                              origem do lead
                            </span>
                          )}
                        </td>
                        <td>{d.priority ? PRIORITY[d.priority] : "—"}</td>
                        <td className="max-w-[200px] text-xs">
                          {d.nextStep ?? "—"}
                          {d.actionPlan && (
                            <span className="block text-muted-foreground">
                              Plano: {d.actionPlan}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {r.total === 0 && (
                <p className="py-5 text-center text-sm text-muted-foreground">
                  Nenhum negócio com estes filtros.
                </p>
              )}
              <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
                <span>
                  {r.total
                    ? `${r.page * 25 + 1}–${Math.min(r.total, (r.page + 1) * 25)} de ${r.total}`
                    : "Nenhum registro"}{" "}
                  · Página {f.page + 1} de {Math.max(1, Math.ceil(r.total / 25))}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={f.page === 0}
                    onClick={() => setF({ ...f, page: f.page - 1 })}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(f.page + 1) * 25 >= r.total}
                    onClick={() => setF({ ...f, page: f.page + 1 })}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )
      )}
    </div>
  );
}

const fmtDay = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("pt-BR") : "—");

function Box({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function Bars({ rows }: { rows: { name: string; n: number; sub?: string }[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Sem dados.</p>;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="truncate">{r.name}</span>
            <span className="text-muted-foreground">
              {r.n}
              {r.sub ? ` · ${r.sub}` : ""}
            </span>
          </div>
          <div className="mt-1 h-2 rounded bg-muted">
            <div className="h-2 rounded bg-primary" style={{ width: `${(r.n / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function GoalInput(p: {
  tenantId: string;
  membershipId: string;
  year: number;
  quarter: number;
  metric: "setup" | "mrr";
  value: number | null;
}) {
  const save = useServerFn(saveGoal);
  const qc = useQueryClient();
  return (
    <Input
      type="number"
      min={0}
      className="h-8 w-28"
      aria-label={`Meta de ${p.metric}`}
      defaultValue={p.value ?? ""}
      placeholder="—"
      onBlur={async (e) => {
        const v = e.target.value;
        if ((v === "" ? null : Number(v)) === p.value) return;
        try {
          await save({ data: { ...p, amount: v === "" ? null : Number(v) } });
          toast.success("Meta salva");
          qc.invalidateQueries({ queryKey: ["report"] });
        } catch (err) {
          toast.error((err as Error).message);
        }
      }}
    />
  );
}

function DeclareCell(p: {
  tenantId: string;
  membershipId: string;
  year: number;
  quarter: number;
  metric: "setup" | "mrr";
  declared: { amount: number; note: string | null; at: string; by: string | null } | null;
  money: (v: number | null) => string;
}) {
  const fn = useServerFn(declareForecast);
  const qc = useQueryClient();
  return (
    <div className="text-xs">
      {p.declared ? (
        <span title={p.declared.note ?? ""}>
          {p.money(p.declared.amount)}
          <span className="block text-muted-foreground">
            {p.declared.by ?? "—"} · {new Date(p.declared.at).toLocaleDateString("pt-BR")}
          </span>
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
      <button
        className="block text-primary hover:underline"
        onClick={async () => {
          const v = window.prompt("Previsão declarada para o trimestre (valor):");
          if (v === null || v.trim() === "") return;
          const note = window.prompt("Comentário (opcional):") ?? "";
          try {
            await fn({
              data: { ...p, amount: Number(v.replace(/\./g, "").replace(",", ".")), note },
            });
            toast.success("Previsão registrada");
            qc.invalidateQueries({ queryKey: ["report"] });
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      >
        Declarar
      </button>
    </div>
  );
}

/** Meta Setup % e Meta MRR %: soma do ganho no trimestre de meta ÷ soma das metas da equipe (com os filtros da tela). */
function GoalGauges({ sellers, quarter, currency, filters }: { sellers: { setup: { goal: number | null; won: number | null }; mrr: { goal: number | null; won: number | null } }[]; quarter: string; currency: string; filters: number }) {
  const total = (m: "setup" | "mrr") => {
    const goals = sellers.map((x) => x[m].goal).filter((v): v is number => v !== null);
    return { goal: goals.length ? goals.reduce((a, b) => a + b, 0) : null, won: sellers.reduce((a, x) => a + (x[m].won ?? 0), 0) };
  };
  const chips = [quarter, ...(filters ? [`Filtros (${filters})`] : [])];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {(["setup", "mrr"] as const).map((m) => {
        const t = total(m);
        const name = m === "setup" ? "Setup" : "MRR";
        if (t.goal === null || t.goal <= 0)
          return (
            <GaugeCard key={m} title={`Meta ${name} %`} chips={chips}>
              <p className="py-10 text-center text-sm text-muted-foreground">Sem meta de {name} para {quarter}. Defina em Configurações → Pipeline.</p>
            </GaugeCard>
          );
        // escala termina na meta (ou no realizado, se passou); marcas redondas dentro dela, como no relatório de metas
        const scaleMax = Math.max(t.goal, t.won);
        const ticks = gaugeTicks(t.goal, t.won, 5).filter((v) => v <= scaleMax);
        const pct = goalPct(t.won, t.goal) ?? 0;
        return (
          <GaugeCard key={m} title={`Meta ${name} %`} help={`Ganho em ${name} no trimestre dividido pela soma das metas de ${name} da equipe.`} chips={chips} legend="(Soma) Valor do progresso da meta">
            <Gauge value={t.won} scaleMax={scaleMax} ticks={ticks} tickLabel={(v) => shortMoney(v, currency)} center={`${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} sub={`${shortMoney(t.won, currency)} de ${shortMoney(t.goal, currency)}`} ariaLabel={`Meta ${name}: ${pct}% atingido, ${shortMoney(t.won, currency)} de ${shortMoney(t.goal, currency)}`} />
          </GaugeCard>
        );
      })}
    </div>
  );
}

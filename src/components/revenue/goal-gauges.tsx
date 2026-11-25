import { Gauge, GaugeCard } from "./gauge";
import { gaugeTicks, goalPct, shortMoney } from "@/lib/gauge-core";

/** Meta Setup % e Meta MRR %: soma do ganho no trimestre de meta ÷ soma das metas da equipe (com os filtros da tela). */
export function GoalGauges({ sellers, quarter, currency, filters }: { sellers: { setup: { goal: number | null; won: number | null }; mrr: { goal: number | null; won: number | null } }[]; quarter: string; currency: string; filters: number }) {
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

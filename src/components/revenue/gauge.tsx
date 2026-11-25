import { Info } from "lucide-react";
import { gaugeAngle } from "@/lib/gauge-core";

/** Medidor semicircular no estilo "progresso da meta": arco cinza, preenchimento até o valor, ponteiro e % no centro. */
export function Gauge({ value, scaleMax, ticks, tickLabel, center, sub, color = "#0e8fa8", ariaLabel }: {
  value: number;
  scaleMax: number;
  ticks: number[];
  tickLabel: (v: number) => string;
  center: string;
  sub?: string;
  color?: string;
  ariaLabel: string;
}) {
  const W = 360, cx = 180, cy = 190, r = 120, sw = 32;
  const pt = (deg: number, rad = r) => [cx + rad * Math.cos((deg * Math.PI) / 180), cy - rad * Math.sin((deg * Math.PI) / 180)] as const;
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from), [x2, y2] = pt(to);
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  };
  const a = gaugeAngle(value, scaleMax);
  const [nx, ny] = pt(a, r + sw / 2 + 4);
  // ponteiro começa fora do número central para não cobrir o percentual
  const [bx, by] = pt(a, 52);
  return (
    <figure className="m-0">
      <svg viewBox={`-70 0 ${W + 140} 250`} role="img" aria-label={ariaLabel} className="mx-auto block w-full max-w-[520px]">
        <path d={arc(180, 0)} fill="none" className="stroke-muted" strokeWidth={sw} />
        {a < 180 && <path d={arc(180, a)} fill="none" stroke={color} strokeWidth={sw} />}
        {ticks.map((t) => {
          const [tx, ty] = pt(gaugeAngle(t, scaleMax), r + sw / 2 + 22);
          const anchor = tx < cx - 10 ? "end" : tx > cx + 10 ? "start" : "middle";
          return <text key={t} x={tx} y={ty + 4} textAnchor={anchor} fontSize="13" fill="currentColor" opacity="0.7">{tickLabel(t)}</text>;
        })}
        <line x1={bx} y1={by} x2={nx} y2={ny} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
        <text x={cx} y={cy + 6} textAnchor="middle" fontSize="38" fill="currentColor">{center}</text>
        {sub && <text x={cx} y={cy + 34} textAnchor="middle" fontSize="13" fill="currentColor" opacity="0.75">{sub}</text>}
      </svg>
    </figure>
  );
}

/** Card do medidor com título, ícone de ajuda e chips de contexto (período, filtros), como no relatório de metas. */
export function GaugeCard({ title, help, chips, legend, children }: { title: string; help?: string; chips?: string[]; legend?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm">
      <h3 className="flex items-center gap-2 text-lg font-semibold">{title}{help && <span title={help} aria-label={help}><Info className="h-4 w-4 text-muted-foreground" /></span>}</h3>
      {!!chips?.length && <div className="mt-3 flex flex-wrap gap-2">{chips.map((c) => <span key={c} className="rounded-full bg-muted px-3 py-1 text-xs">{c}</span>)}</div>}
      {legend && <p className="mt-3 flex items-center gap-2 text-xs"><span aria-hidden className="h-0.5 w-3 bg-foreground" />{legend}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

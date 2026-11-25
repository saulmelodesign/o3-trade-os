import { Gauge } from "./gauge";
import { moodIndex, moodTone } from "@/lib/gauge-core";

const TICKS = [0, 25, 50, 75, 100];
const LABEL: Record<number, string> = { 0: "Negativo", 50: "Neutro", 100: "Positivo" };

/** Humor no mesmo medidor das metas: 0 = todo negativo, 50 = equilibrado, 100 = todo positivo. */
export function MoodGauge({ sentiment }: { sentiment: { positive: number; neutral: number; negative: number } | null | undefined }) {
  const idx = moodIndex(sentiment);
  if (idx === null || !sentiment) return <p className="py-8 text-center text-sm text-muted-foreground">Sem leitura de humor no período.</p>;
  const tone = moodTone(idx);
  return (
    <Gauge value={idx} scaleMax={100} ticks={TICKS} tickLabel={(v) => LABEL[v] ?? ""} color={tone.color} center={`${idx}`}
      sub={`${tone.label} · ${sentiment.positive}% positivo · ${sentiment.neutral}% neutro · ${sentiment.negative}% negativo`}
      ariaLabel={`Humor ${tone.label}, índice ${idx} de 100: ${sentiment.positive}% positivo, ${sentiment.neutral}% neutro, ${sentiment.negative}% negativo`} />
  );
}

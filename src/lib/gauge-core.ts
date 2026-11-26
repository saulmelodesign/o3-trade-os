// Medidor semicircular (estilo "progresso da meta"): marcas redondas e ângulos. Puro e testado.

/** Passo "redondo" (1, 2, 2,5, 5 × 10^n) para ~4 intervalos até o máximo. */
export function niceStep(max: number, intervals = 4): number {
  if (!(max > 0)) return 1;
  const raw = max / intervals;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * pow;
}
/** Marcas de 0 até o máximo da escala (a escala cobre a meta e o realizado, o que for maior). */
export function gaugeTicks(goal: number, value: number, intervals = 4): number[] {
  const top = Math.max(goal, value, 0);
  if (!(top > 0)) return [0];
  const step = niceStep(top, intervals);
  const out: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < top - 1e-9) out.push(Math.round((out[out.length - 1] + step) * 100) / 100);
  return out;
}
/** Ângulo (graus) no semicírculo: 180 = esquerda (zero), 0 = direita (máximo da escala). */
export function gaugeAngle(value: number, scaleMax: number): number {
  if (!(scaleMax > 0)) return 180;
  const t = Math.min(1, Math.max(0, value / scaleMax));
  return 180 - t * 180;
}
/** Percentual da meta com 1 casa (null sem meta). */
export function goalPct(value: number | null, goal: number | null): number | null {
  if (goal === null || !(goal > 0) || value === null) return null;
  return Math.round((value / goal) * 1000) / 10;
}
/** "R$ 102 mil", "R$ 1,2 mi" — rótulo curto em pt-BR. */
export function shortMoney(v: number, currency = "BRL"): string {
  const sym = currency === "BRL" ? "R$" : currency;
  const a = Math.abs(v);
  const f = (n: number, d: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });
  if (a >= 1e6) return `${sym} ${f(v / 1e6, 1)} mi`;
  if (a >= 1e3) return `${sym} ${f(v / 1e3, a >= 1e4 ? 0 : 1)} mil`;
  return `${sym} ${f(v, 0)}`;
}
/** Índice de humor 0–100: positivo conta inteiro, neutro meio ponto, negativo zero. 50 = equilibrado. */
export function moodIndex(s: { positive: number; neutral: number; negative: number } | null | undefined): number | null {
  if (!s) return null;
  const total = s.positive + s.neutral + s.negative;
  if (!(total > 0)) return null;
  return Math.round(((s.positive + s.neutral / 2) / total) * 100);
}
export function moodTone(index: number): { label: string; color: string } {
  if (index < 40) return { label: "Negativo", color: "#dc2626" };
  if (index < 60) return { label: "Neutro", color: "#d97706" };
  return { label: "Positivo", color: "#0e8fa8" };
}
/** Rótulo único de humor (faixa, "Humor geral", cartões e humor salvo): vem do índice; sem leitura, usa o fallback. */
export function moodOf(s: { positive: number; neutral: number; negative: number } | null | undefined, fallback = "—"): string {
  const idx = moodIndex(s);
  return idx === null ? fallback : moodTone(idx).label;
}

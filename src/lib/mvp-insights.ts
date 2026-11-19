// Regras puras usadas pelas telas no padrão do MVP (Visão geral, Agenda, SDR).
const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Data local (YYYY-MM-DD) no fuso informado. */
export function localDay(d: Date, tz = "America/Sao_Paulo") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Últimos N dias (mais antigo → hoje), contando eventos por dia local. */
export function dailySeries(series: Record<string, string[]>, days: number, now: Date, tz = "America/Sao_Paulo") {
  const out: { day: string; label: string; values: Record<string, number> }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const day = localDay(d, tz);
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
    out.push({ day, label: WD[wd], values: Object.fromEntries(Object.keys(series).map((k) => [k, 0])) });
  }
  const idx = new Map(out.map((o, i) => [o.day, i]));
  for (const [k, list] of Object.entries(series)) for (const iso of list) { const i = idx.get(localDay(new Date(iso), tz)); if (i !== undefined) out[i].values[k]++; }
  return out;
}

/** Funil "Do contato ao próximo passo": cada etapa nunca passa da anterior. */
export function contactFunnel(f: { base: number; fit: number; meeting: number; client: number }) {
  const fit = Math.min(f.fit, f.base), meeting = Math.min(f.meeting, f.base), client = Math.min(f.client, f.base);
  return [
    { label: "Na base", value: f.base },
    { label: "Boa aderência", value: fit },
    { label: "Com reunião", value: meeting },
    { label: "Cliente", value: client },
  ];
}

/** Score mínimo considerado "boa aderência". */
export const GOOD_FIT_SCORE = 70;

/** SDR: número novo só entra com autorização de contato registrada; lead existente mantém a preferência atual. */
export function sdrQuickAddError(p: { existing: boolean; consent: boolean; hasPhone: boolean }) {
  if (!p.existing && !p.hasPhone) return "Informe um número de WhatsApp com DDD ou escolha um lead da base";
  if (!p.existing && !p.consent) return "Marque a autorização de contato para cadastrar um número novo";
  return null;
}

/** Semana útil (segunda a sexta) que contém a data, em YYYY-MM-DD. */
export function workWeek(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  const wd = d.getUTCDay();
  const monday = new Date(d.getTime() - ((wd + 6) % 7) * 86400000);
  return Array.from({ length: 5 }, (_, i) => new Date(monday.getTime() + i * 86400000).toISOString().slice(0, 10));
}

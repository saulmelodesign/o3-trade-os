// Regras puras dos alertas por e-mail: SLA de resposta e resumo diário para gestores.

export type AlertSettings = { slaEnabled: boolean; slaMinutes: number; digestEnabled: boolean; digestHour: number };
export const DEFAULT_ALERTS: AlertSettings = { slaEnabled: true, slaMinutes: 30, digestEnabled: true, digestHour: 8 };

export function cleanAlertSettings(v: unknown): AlertSettings {
  const o = (v ?? {}) as Record<string, unknown>;
  const int = (x: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
  return {
    slaEnabled: o.slaEnabled === undefined ? DEFAULT_ALERTS.slaEnabled : o.slaEnabled === true,
    slaMinutes: int(o.slaMinutes, 5, 1440, DEFAULT_ALERTS.slaMinutes),
    digestEnabled: o.digestEnabled === undefined ? DEFAULT_ALERTS.digestEnabled : o.digestEnabled === true,
    digestHour: int(o.digestHour, 0, 23, DEFAULT_ALERTS.digestHour),
  };
}

export type Waiting = { id: string; name: string; kind: "conversa" | "grupo"; since: string };
/** Quem passou do SLA: esperando há mais que `minutes`, e não há mais de 24h (fora da janela vira assunto do resumo). */
export function slaBreaches(items: Waiting[], nowMs: number, minutes: number): Waiting[] {
  return items.filter((w) => { const age = nowMs - new Date(w.since).getTime(); return age >= minutes * 60000 && age <= 24 * 3600000; });
}

export function waitLabel(since: string, nowMs: number): string {
  const m = Math.max(0, Math.round((nowMs - new Date(since).getTime()) / 60000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
}

const money = (v: number, currency: string) => v.toLocaleString("pt-BR", { style: "currency", currency, maximumFractionDigits: 0 });

export type DigestData = {
  company: string; quarter: string; currency: string;
  goals: { metric: "Setup" | "MRR"; goal: number | null; won: number }[];
  waiting: Waiting[]; moodNegative: { name: string; index: number }[]; meetingsToday: number;
};
/** Texto do resumo diário no editor simples (parágrafos separados por linha em branco). */
export function digestText(d: DigestData, nowMs: number): { subject: string; title: string; text: string } {
  const parts: string[] = [];
  const goals = d.goals.filter((g) => g.goal && g.goal > 0);
  parts.push(goals.length
    ? `Metas ${d.quarter}\n` + goals.map((g) => `${g.metric}: ${money(g.won, d.currency)} de ${money(g.goal!, d.currency)} (${((g.won / g.goal!) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`).join("\n")
    : `Metas ${d.quarter}: nenhuma meta definida. Defina em Configurações → Pipeline.`);
  const conv = d.waiting.filter((w) => w.kind === "conversa"), grp = d.waiting.filter((w) => w.kind === "grupo");
  const list = (ws: Waiting[]) => ws.slice(0, 8).map((w) => `• ${w.name} · há ${waitLabel(w.since, nowMs)}`).join("\n") + (ws.length > 8 ? `\n• e mais ${ws.length - 8}` : "");
  parts.push(conv.length ? `Conversas esperando resposta (${conv.length})\n${list(conv)}` : "Nenhuma conversa esperando resposta.");
  parts.push(grp.length ? `Grupos de suporte sem resposta (${grp.length})\n${list(grp)}` : "Nenhum grupo de suporte sem resposta.");
  if (d.moodNegative.length) parts.push(`Grupos com humor negativo (${d.moodNegative.length})\n` + d.moodNegative.slice(0, 8).map((g) => `• ${g.name} · índice ${g.index}`).join("\n"));
  if (d.meetingsToday) parts.push(`Reuniões hoje: ${d.meetingsToday}.`);
  const pend = d.waiting.length;
  return { subject: `Resumo do dia · ${d.company}${pend ? ` · ${pend} esperando resposta` : ""}`, title: "Resumo do dia", text: parts.join("\n\n") };
}

export function slaText(w: Waiting[], minutes: number, nowMs: number): { subject: string; title: string; text: string } {
  const one = w.length === 1;
  return {
    subject: one ? `Sem resposta há ${waitLabel(w[0].since, nowMs)}: ${w[0].name}` : `${w.length} atendimentos passaram de ${minutes} min sem resposta`,
    title: "Atendimento esperando resposta",
    text: `Passaram do prazo de ${minutes} min sem resposta da equipe:\n\n` + w.map((x) => `• ${x.kind === "grupo" ? "Grupo " : ""}${x.name} · há ${waitLabel(x.since, nowMs)}`).join("\n"),
  };
}

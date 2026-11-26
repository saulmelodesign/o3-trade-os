// Regras puras das notificações por e-mail: um relatório semanal consolidado (padrão: sexta às 17h)
// com metas, atendimentos sem resposta, humor dos grupos, agenda e números da semana.

export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

export type NotificationSettings = {
  weeklyEnabled: boolean;
  weekday: number; // 0 = domingo … 5 = sexta
  hour: number; // hora local da empresa
  slaMinutes: number; // a partir de quanto tempo sem resposta entra na lista
  include: { goals: boolean; waiting: boolean; mood: boolean; meetings: boolean; week: boolean };
  recipients: string[] | null; // null = todos os admins e gestores ativos
  extraEmails: string[];
};
export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  weeklyEnabled: true, weekday: 5, hour: 17, slaMinutes: 30,
  include: { goals: true, waiting: true, mood: true, meetings: true, week: true },
  recipients: null, extraEmails: [],
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const isRealEmail = (e: string) => EMAIL_RE.test(e) && !/\.(local|test|invalid|example|localhost)$/i.test(e);

/** Lê tenants.settings.notifications; sem ela, aproveita o que existia em settings.alerts (resumo e SLA). */
export function cleanNotificationSettings(settings: unknown): NotificationSettings {
  const s = (settings ?? {}) as { notifications?: unknown; alerts?: unknown };
  const o = (s.notifications ?? {}) as Record<string, unknown>;
  const legacy = (s.alerts ?? {}) as Record<string, unknown>;
  const int = (x: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(x)); return x !== undefined && x !== null && x !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
  const bool = (x: unknown, d: boolean) => (typeof x === "boolean" ? x : d);
  const inc = (o.include ?? {}) as Record<string, unknown>;
  const D = DEFAULT_NOTIFICATIONS;
  const emails = (x: unknown) => (Array.isArray(x) ? [...new Set(x.map((e) => String(e).trim().toLowerCase()).filter(isRealEmail))].slice(0, 20) : []);
  return {
    weeklyEnabled: bool(o.weeklyEnabled, bool(legacy.digestEnabled, D.weeklyEnabled)),
    weekday: int(o.weekday, 0, 6, D.weekday),
    hour: int(o.hour, 0, 23, D.hour),
    slaMinutes: int(o.slaMinutes ?? legacy.slaMinutes, 5, 1440, D.slaMinutes),
    include: { goals: bool(inc.goals, true), waiting: bool(inc.waiting, true), mood: bool(inc.mood, true), meetings: bool(inc.meetings, true), week: bool(inc.week, true) },
    recipients: o.recipients === null || o.recipients === undefined ? null : emails(o.recipients),
    extraEmails: emails(o.extraEmails),
  };
}

/** Destinatários finais: escolhidos entre a equipe (ou todos) + e-mails extras, sem domínios de teste. */
export function resolveRecipients(cfg: NotificationSettings, staff: string[]): string[] {
  const team = staff.map((e) => e.toLowerCase()).filter(isRealEmail);
  const picked = cfg.recipients === null ? team : team.filter((e) => cfg.recipients!.includes(e));
  return [...new Set([...picked, ...cfg.extraEmails])];
}

export type Waiting = { id: string; name: string; kind: "conversa" | "grupo"; since: string };
/** Sem resposta há pelo menos `minutes` (sem teto: o relatório semanal mostra também os antigos). */
export function overdue(items: Waiting[], nowMs: number, minutes: number): Waiting[] {
  return items.filter((w) => nowMs - new Date(w.since).getTime() >= minutes * 60000);
}

export function waitLabel(since: string, nowMs: number): string {
  const m = Math.max(0, Math.round((nowMs - new Date(since).getTime()) / 60000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
}

const money = (v: number, currency: string) => v.toLocaleString("pt-BR", { style: "currency", currency, maximumFractionDigits: 0 });

export type WeeklyData = {
  company: string; quarter: string; currency: string; periodLabel: string;
  goals: { metric: "Setup" | "MRR"; goal: number | null; won: number }[];
  waiting: Waiting[]; slaMinutes: number;
  moodNegative: { name: string; index: number }[];
  meetingsNextWeek: number;
  week: { newLeads: number; dealsWon: number; wonSetup: number; wonMrr: number };
};

/** Um e-mail só, com as partes ligadas nas configurações. */
export function weeklyText(d: WeeklyData, inc: NotificationSettings["include"], nowMs: number): { subject: string; title: string; text: string } {
  const parts: string[] = [];
  if (inc.week) parts.push(`Na semana (${d.periodLabel})\n• ${d.week.newLeads} leads novos\n• ${d.week.dealsWon} negócios ganhos${d.week.dealsWon ? ` · ${money(d.week.wonSetup, d.currency)} de setup e ${money(d.week.wonMrr, d.currency)} de MRR` : ""}`);
  if (inc.goals) {
    const goals = d.goals.filter((g) => g.goal && g.goal > 0);
    parts.push(goals.length
      ? `Metas ${d.quarter}\n` + goals.map((g) => `• ${g.metric}: ${money(g.won, d.currency)} de ${money(g.goal!, d.currency)} (${((g.won / g.goal!) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`).join("\n")
      : `Metas ${d.quarter}: nenhuma meta definida. Defina em Configurações → Pipeline.`);
  }
  const late = inc.waiting ? overdue(d.waiting, nowMs, d.slaMinutes) : [];
  if (inc.waiting) {
    const conv = late.filter((w) => w.kind === "conversa"), grp = late.filter((w) => w.kind === "grupo");
    const list = (ws: Waiting[]) => ws.slice(0, 10).map((w) => `• ${w.name} · há ${waitLabel(w.since, nowMs)}`).join("\n") + (ws.length > 10 ? `\n• e mais ${ws.length - 10}` : "");
    parts.push(conv.length ? `Conversas sem resposta há mais de ${d.slaMinutes} min (${conv.length})\n${list(conv)}` : `Nenhuma conversa sem resposta há mais de ${d.slaMinutes} min.`);
    parts.push(grp.length ? `Grupos de suporte sem resposta há mais de ${d.slaMinutes} min (${grp.length})\n${list(grp)}` : `Nenhum grupo de suporte sem resposta há mais de ${d.slaMinutes} min.`);
  }
  if (inc.mood) parts.push(d.moodNegative.length ? `Grupos com humor negativo (${d.moodNegative.length})\n` + d.moodNegative.slice(0, 10).map((g) => `• ${g.name} · índice ${g.index}`).join("\n") : "Nenhum grupo com humor negativo.");
  if (inc.meetings) parts.push(`Reuniões nos próximos 7 dias: ${d.meetingsNextWeek}.`);
  return { subject: `Resumo da semana · ${d.company}${late.length ? ` · ${late.length} sem resposta` : ""}`, title: "Resumo da semana", text: parts.join("\n\n") };
}

/** Já passou do dia e hora do envio nesta semana? (dia da semana e hora já no fuso da empresa) */
export function weeklyDue(localWeekday: number, localHour: number, cfg: NotificationSettings): boolean {
  return cfg.weeklyEnabled && localWeekday === cfg.weekday && localHour >= cfg.hour;
}

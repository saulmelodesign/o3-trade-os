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

// ---------- Suporte: indicadores consolidados ----------
export type SupportMsg = { from_me: boolean | null; from_team?: boolean; body: string | null; sender_phone?: string | null; sender_name?: string | null; sent_at: string };
export type PendingQuestion = { text: string; sender: string | null; at: string };

/** O grupo pode receber respostas de outros números da equipe, além do número conectado. */
export function isSupportTeamMessage(m: SupportMsg, teamPhones: readonly string[] = []) {
  if (m.from_me || m.from_team) return true;
  const digits = m.sender_phone?.replace(/\D/g, "") ?? "";
  if (digits.length < 10) return false;
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  return teamPhones.some((phone) => {
    const known = phone.replace(/\D/g, "");
    const knownLocal = known.startsWith("55") && known.length >= 12 ? known.slice(2) : known;
    return knownLocal.length >= 10 && local === knownLocal;
  });
}

/**
 * Perguntas de membros (mensagem com "?") em ordem cronológica.
 * Respondida = a empresa escreveu depois dela. Resolvida = respondida e o mesmo membro
 * não voltou a perguntar depois da resposta. Pendente = sem resposta da empresa.
 */
export function supportThreadStats(msgs: SupportMsg[]) {
  let questions = 0, answered = 0, resolved = 0;
  const pending: PendingQuestion[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!;
    if (isSupportTeamMessage(m) || !m.body || !m.body.includes("?")) continue;
    questions++;
    const replyIdx = msgs.findIndex((n, j) => j > i && isSupportTeamMessage(n));
    if (replyIdx < 0) { pending.push({ text: m.body.slice(0, 200), sender: m.sender_name ?? m.sender_phone ?? null, at: m.sent_at }); continue; }
    answered++;
    const who = m.sender_phone ?? m.sender_name;
    const askedAgain = msgs.some((n, j) => j > replyIdx && !isSupportTeamMessage(n) && !!n.body?.includes("?") && (n.sender_phone ?? n.sender_name) === who);
    if (!askedAgain) resolved++;
  }
  return { questions, answered, resolved, pending };
}

/** Porcentagem inteira; null quando não há base (mostrar "—", nunca 0%). */
export function pct(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

/** Grupo em alerta: humor negativo ≥ 30%, algum usuário crítico, ou pergunta sem resposta há mais de 4h. */
export function supportGroupAlert(g: { negative: number; critical: number; oldestPendingAt: string | null }, now: Date) {
  const old = g.oldestPendingAt ? now.getTime() - new Date(g.oldestPendingAt).getTime() > 4 * 3_600_000 : false;
  return g.negative >= 30 || g.critical > 0 || old;
}

const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Junta itens com o mesmo texto normalizado, contando em quantos grupos aparecem. */
export function mergeCommon(items: { text: string; group: string; detail?: string }[], limit = 8) {
  const m = new Map<string, { text: string; groups: Set<string>; count: number; details: Map<string, number> }>();
  for (const it of items) {
    const k = norm(it.text);
    if (!k) continue;
    const e = m.get(k) ?? { text: it.text.trim(), groups: new Set(), count: 0, details: new Map() };
    e.groups.add(it.group); e.count++;
    if (it.detail) e.details.set(it.detail, (e.details.get(it.detail) ?? 0) + 1);
    m.set(k, e);
  }
  return [...m.values()]
    .map((e) => ({ text: e.text, groups: e.groups.size, count: e.count, detail: [...e.details.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }))
    .sort((a, b) => b.groups - a.groups || b.count - a.count)
    .slice(0, limit);
}

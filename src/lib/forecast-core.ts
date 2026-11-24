// Regras puras de relatórios e forecast. Datas sempre como 'YYYY-MM-DD' no fuso da empresa.

export type PeriodKind = "month" | "quarter" | "next_quarter";
export type Range = { start: string; end: string; label: string }; // end exclusivo

const pad = (n: number) => String(n).padStart(2, "0");

/** Data de hoje (YYYY-MM-DD) no fuso informado. */
export function todayInTz(tz: string, now: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return p; // en-CA já retorna YYYY-MM-DD
}

export function quarterOf(day: string): { year: number; quarter: number } {
  const [y, m] = day.split("-").map(Number);
  return { year: y, quarter: Math.floor((m - 1) / 3) + 1 };
}

export function quarterRange(year: number, quarter: number): Range {
  const startM = (quarter - 1) * 3 + 1;
  const endY = quarter === 4 ? year + 1 : year;
  const endM = quarter === 4 ? 1 : startM + 3;
  return { start: `${year}-${pad(startM)}-01`, end: `${endY}-${pad(endM)}-01`, label: `${quarter}º tri ${year}` };
}

export function nextQuarterOf(year: number, quarter: number) {
  return quarter === 4 ? { year: year + 1, quarter: 1 } : { year, quarter: quarter + 1 };
}

export function periodRange(kind: PeriodKind, today: string): Range & { year: number; quarter: number } {
  const q = quarterOf(today);
  if (kind === "month") {
    const [y, m] = today.split("-").map(Number);
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    return { start: `${y}-${pad(m)}-01`, end: `${ny}-${pad(nm)}-01`, label: `${pad(m)}/${y}`, ...q };
  }
  const t = kind === "quarter" ? q : nextQuarterOf(q.year, q.quarter);
  return { ...quarterRange(t.year, t.quarter), ...t };
}

export const inRange = (day: string | null | undefined, r: { start: string; end: string }) => !!day && day >= r.start && day < r.end;

/** Soma que distingue vazio de zero: vazio não conta como preenchido. */
export function partialSum(values: (number | null | undefined)[]) {
  let sum = 0, filled = 0;
  for (const v of values) if (v !== null && v !== undefined && Number.isFinite(Number(v))) { sum += Number(v); filled++; }
  return { sum, filled, total: values.length, partial: filled < values.length };
}

export type FDeal = {
  id: string; status: "aberto" | "ganho" | "perdido"; amount: number | null; setup: number | null; mrr: number | null;
  probability: number | null; expected: string | null; closed: string | null;
};

/** Negócio pertence ao período? Abertos pelo fechamento previsto; ganhos/perdidos pela data efetiva (sem ela, ficam fora). */
export function dealInPeriod(d: FDeal, r: { start: string; end: string }) {
  return d.status === "aberto" ? inRange(d.expected, r) : inRange(d.closed, r);
}
export const closedWithoutDate = (d: FDeal) => d.status !== "aberto" && !d.closed;

/** Forecast ponderado: soma(valor × probabilidade) dos abertos com fechamento previsto no período. */
export function weightedForecast(deals: FDeal[], r: { start: string; end: string }) {
  let sum = 0, missingProb = 0, missingAmount = 0, filled = 0;
  for (const d of deals) {
    if (d.status !== "aberto" || !inRange(d.expected, r)) continue;
    if (d.probability === null || d.probability === undefined) { missingProb++; continue; }
    if (d.amount === null || d.amount === undefined || !Number.isFinite(d.amount)) { missingAmount++; continue; }
    filled++;
    sum += d.amount * (d.probability / 100);
  }
  return { sum, missingProb, missingAmount, filled };
}

/** Lacuna = max(meta − ganho, 0); cobertura só quando lacuna > 0; sem meta, tudo nulo. */
export function goalStats(goal: number | null | undefined, won: number, openPipeline: number) {
  if (goal === null || goal === undefined) return { gap: null, pct: null, coverage: null };
  const gap = Math.max(goal - won, 0);
  return { gap, pct: goal > 0 ? (won / goal) * 100 : null, coverage: gap > 0 ? openPipeline / gap : null };
}

export type AlertDeal = FDeal & { nextStep: string | null; contactsCount: number; source: string | null };
export type AlertKind = "sem_proximo_passo" | "fechamento_vencido" | "pessoa_unica" | "campos_faltando" | "fechado_sem_data";
export function dealAlerts(d: AlertDeal, today: string): AlertKind[] {
  const out: AlertKind[] = [];
  if (closedWithoutDate(d)) out.push("fechado_sem_data");
  if (d.status !== "aberto") return out;
  if (!d.nextStep) out.push("sem_proximo_passo");
  if (d.expected && d.expected < today) out.push("fechamento_vencido");
  if (d.contactsCount <= 1) out.push("pessoa_unica");
  if (!d.expected || d.amount === null || (d.setup === null && d.mrr === null)) out.push("campos_faltando");
  return out;
}
export const ALERT_LABELS: Record<AlertKind, string> = {
  sem_proximo_passo: "Sem próximo passo",
  fechamento_vencido: "Fechamento vencido",
  pessoa_unica: "Só uma pessoa envolvida",
  campos_faltando: "Campos faltando",
  fechado_sem_data: "Encerrado sem data efetiva",
};

/** Origem mais concentrada quando passa de 60% dos negócios (com pelo menos 5). */
export function sourceConcentration(sources: (string | null)[]) {
  if (sources.length < 5) return null;
  const c = new Map<string, number>();
  for (const s of sources) c.set(s ?? "Sem origem", (c.get(s ?? "Sem origem") ?? 0) + 1);
  const [top, n] = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = n / sources.length;
  return share > 0.6 ? { source: top, share } : null;
}

/** Protege o último administrador ativo e impede que alguém tire o próprio acesso de administrador. */
export type Member = { id: string; user_id: string; role: string; status: string };
export function memberChangeError(members: Member[], targetId: string, change: { role?: string; status?: string }, actorUserId: string): string | null {
  const t = members.find((m) => m.id === targetId);
  if (!t) return "Usuário não encontrado nesta empresa";
  const losesAdmin = t.role === "admin" && t.status === "active" && ((change.role && change.role !== "admin") || (change.status && change.status !== "active"));
  if (!losesAdmin) return null;
  if (t.user_id === actorUserId) return "Você não pode remover o seu próprio acesso de administrador";
  const otherAdmins = members.filter((m) => m.id !== t.id && m.role === "admin" && m.status === "active").length;
  if (otherAdmins === 0) return "A empresa precisa de pelo menos um administrador ativo";
  return null;
}

/** Senha provisória forte, sem caracteres ambíguos (0/O, 1/l/I). */
export const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export function generatePassword(length = 14, rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // rejeição de viés: só aceita bytes < 56*4
  const max = Math.floor(256 / PASSWORD_ALPHABET.length) * PASSWORD_ALPHABET.length;
  let out = "";
  while (out.length < length) for (const b of rand(length * 2)) { if (b < max && out.length < length) out += PASSWORD_ALPHABET[b % PASSWORD_ALPHABET.length]; }
  return out;
}

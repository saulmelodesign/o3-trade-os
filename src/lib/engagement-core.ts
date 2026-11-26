// Engajamento do lead (e-mail, site, formulários, WhatsApp) e listas de segmentação salvas. Regras puras.

export type EngagementParts = { opens: number; clicks: number; visits: number; forms: number; whatsapp: number };
export const ENGAGEMENT_WEIGHTS = { opens: [3, 15], clicks: [8, 24], visits: [2, 20], forms: [15, 30], whatsapp: [2, 11] } as const;

/** 0–100: cada sinal soma pontos até um teto, então nenhum sozinho domina. */
export function engagementScore(p: EngagementParts): number {
  let s = 0;
  for (const k of Object.keys(ENGAGEMENT_WEIGHTS) as (keyof EngagementParts)[]) {
    const [pts, cap] = ENGAGEMENT_WEIGHTS[k];
    s += Math.min(cap, Math.max(0, p[k]) * pts);
  }
  return Math.min(100, s);
}
export function engagementLabel(score: number): { label: "Quente" | "Morno" | "Frio"; tone: "red" | "amber" | "blue" } {
  return score >= 60 ? { label: "Quente", tone: "red" } : score >= 25 ? { label: "Morno", tone: "amber" } : { label: "Frio", tone: "blue" };
}
export const EMPTY_PARTS: EngagementParts = { opens: 0, clicks: 0, visits: 0, forms: 0, whatsapp: 0 };

// ---------- Listas salvas ----------
export type Condition =
  | { type: "list"; ref: string }            // etapa do funil, origem ou segmento (lifecycle:/source:/segment:)
  | { type: "engagement_gte"; value: number } // engajamento mínimo
  | { type: "opened_days"; value: number }    // abriu e-mail nos últimos N dias
  | { type: "clicked_days"; value: number }   // clicou em e-mail nos últimos N dias
  | { type: "form"; value: string }           // converteu em formulário cujo nome contém o texto
  | { type: "visited"; value: string }        // visitou página cujo endereço contém o texto
  | { type: "created_days"; value: number };  // lead criado nos últimos N dias
export type SavedList = { id: string; name: string; match: "all" | "any"; conditions: Condition[] };

export type ContactFacts = {
  id: string; lifecycle: string | null; source: string | null; segment: string | null; createdAt: string;
  score: number; lastOpenAt: string | null; lastClickAt: string | null; forms: string[]; pages: string[];
};

const DAY = 86400000;
const within = (iso: string | null, days: number, now: number) => !!iso && now - new Date(iso).getTime() <= days * DAY;
const has = (xs: string[], text: string) => { const t = text.trim().toLowerCase(); return !!t && xs.some((x) => x.toLowerCase().includes(t)); };

export function conditionMatches(f: ContactFacts, c: Condition, now: number): boolean {
  switch (c.type) {
    case "list": {
      const i = c.ref.indexOf(":"), kind = c.ref.slice(0, i), v = c.ref.slice(i + 1).toLowerCase();
      const val = kind === "lifecycle" ? f.lifecycle : kind === "source" ? f.source : kind === "segment" ? f.segment : null;
      return !!val && val.toLowerCase() === v;
    }
    case "engagement_gte": return f.score >= c.value;
    case "opened_days": return within(f.lastOpenAt, c.value, now) || within(f.lastClickAt, c.value, now);
    case "clicked_days": return within(f.lastClickAt, c.value, now);
    case "form": return has(f.forms, c.value);
    case "visited": return has(f.pages, c.value);
    case "created_days": return within(f.createdAt, c.value, now);
  }
}
/** Lista vazia de condições não traz ninguém (evita "lista" que é a base inteira por engano). */
export function matchesSavedList(f: ContactFacts, l: SavedList, now: number): boolean {
  if (!l.conditions.length) return false;
  return l.match === "any" ? l.conditions.some((c) => conditionMatches(f, c, now)) : l.conditions.every((c) => conditionMatches(f, c, now));
}

const REF_RE = /^(lifecycle|source|segment):.{1,80}$/;
export function cleanSavedList(v: unknown): SavedList | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.trim().slice(0, 80) : "";
  if (!name) return null;
  const id = typeof o.id === "string" && /^[a-z0-9-]{6,40}$/.test(o.id) ? o.id : `l-${Math.random().toString(36).slice(2, 10)}`;
  const num = (x: unknown, min: number, max: number) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
  const conditions: Condition[] = [];
  for (const c of Array.isArray(o.conditions) ? o.conditions.slice(0, 12) : []) {
    const x = (c ?? {}) as Record<string, unknown>;
    if (x.type === "list" && typeof x.ref === "string" && REF_RE.test(x.ref)) conditions.push({ type: "list", ref: x.ref });
    else if ((x.type === "form" || x.type === "visited") && typeof x.value === "string" && x.value.trim()) conditions.push({ type: x.type, value: x.value.trim().slice(0, 120) });
    else if (x.type === "engagement_gte") { const n = num(x.value, 1, 100); if (n !== null) conditions.push({ type: x.type, value: n }); }
    else if (x.type === "opened_days" || x.type === "clicked_days" || x.type === "created_days") { const n = num(x.value, 1, 365); if (n !== null) conditions.push({ type: x.type, value: n }); }
  }
  return { id, name, match: o.match === "any" ? "any" : "all", conditions };
}

export function describeCondition(c: Condition, label?: (ref: string) => string): string {
  switch (c.type) {
    case "list": return label?.(c.ref) ?? c.ref.split(":").slice(1).join(":");
    case "engagement_gte": return `engajamento ≥ ${c.value}`;
    case "opened_days": return `abriu e-mail nos últimos ${c.value} dias`;
    case "clicked_days": return `clicou em e-mail nos últimos ${c.value} dias`;
    case "form": return `converteu em formulário "${c.value}"`;
    case "visited": return `visitou página com "${c.value}"`;
    case "created_days": return `criado nos últimos ${c.value} dias`;
  }
}

// ---------- Teste A/B de assunto ----------
export type AbConfig = { subjectB: string; testPct: number; waitHours: number; metric: "opens" | "clicks" };
export function cleanAb(v: unknown): AbConfig | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const subjectB = typeof o.subjectB === "string" ? o.subjectB.trim().slice(0, 200) : "";
  if (!subjectB) return null;
  const n = (x: unknown, min: number, max: number, d: number) => { const k = Math.round(Number(x)); return Number.isFinite(k) ? Math.min(max, Math.max(min, k)) : d; };
  return { subjectB, testPct: n(o.testPct, 10, 100, 20), waitHours: n(o.waitHours, 1, 48, 4), metric: o.metric === "clicks" ? "clicks" : "opens" };
}
/** Quantos vão para A e para B. 100% = divide a lista toda ao meio (sem vencedor a mandar depois). */
export function abSplit(eligible: number, pct: number): { a: number; b: number; rest: number } {
  if (eligible < 4) return { a: eligible, b: 0, rest: 0 };
  const test = Math.max(4, Math.min(eligible, Math.round((eligible * pct) / 100)));
  const a = Math.ceil(test / 2), b = test - a;
  return { a, b, rest: eligible - a - b };
}
export type AbStats = { sent: number; opened: number; clicked: number };
/** Vencedor pela taxa da métrica; empate ou sem dados → A (o assunto original), com o motivo. */
export function abWinner(A: AbStats, B: AbStats, metric: "opens" | "clicks"): { winner: "A" | "B"; reason: string; rateA: number; rateB: number } {
  const rate = (s: AbStats) => (s.sent ? (metric === "opens" ? s.opened : s.clicked) / s.sent : 0);
  const rateA = rate(A), rateB = rate(B);
  const word = metric === "opens" ? "aberturas" : "cliques";
  if (!(metric === "opens" ? A.opened + B.opened : A.clicked + B.clicked)) return { winner: "A", reason: `sem ${word} registradas: ficou o assunto A`, rateA, rateB };
  if (rateB > rateA) return { winner: "B", reason: `B teve mais ${word}`, rateA, rateB };
  return { winner: "A", reason: rateA === rateB ? `empate em ${word}: ficou o assunto A` : `A teve mais ${word}`, rateA, rateB };
}

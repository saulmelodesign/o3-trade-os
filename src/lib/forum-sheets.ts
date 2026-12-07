// Fórum de Clientes ↔ Excel: lê a planilha modelo (todas as abas) e monta o arquivo exportado.
// Puro (sem DOM nem banco): recebe as grades já lidas e devolve registros, ou recebe os dados e devolve as abas.
import {
  DEFAULT_LISTS, LIST_LABELS, OCC_FIELDS, SHEET_HEADERS, cellDate, criticalityBand, criticalityScore, forumStats, mergeOccurrenceType, normHeader, occurrenceFromSheet,
  type ForumListKey, type ForumReport, type ForumSettings, type OccLite,
} from "./forum-core";
import type { CellValue, SheetSpec } from "./sheet-writer";

type Grid = string[][];
const findSheet = (sheets: { name: string; grid: Grid }[], name: string) => sheets.find((s) => normHeader(s.name) === normHeader(name));
const headerRow = (grid: Grid, first: string) => grid.findIndex((r) => r.some((c) => normHeader(c) === normHeader(first)));
const s = (v: unknown) => (v == null ? "" : String(v).trim());

export type ParsedForum = {
  partners: { name: string; model: string | null; status: string | null; setup_started_on: string | null; note: string | null }[];
  occurrences: { record: Record<string, unknown>; partner: { name: string; model: string | null; status: string | null } | null }[];
  evidence: Record<string, unknown>[];
  themes: Record<string, unknown>[];
  lists: Partial<Record<ForumListKey, string[]>>;
  warnings: string[];
};

const PARAM_HEADERS: Record<string, ForumListKey> = {
  categorias: "categories", "subcategorias (maximo 60)": "subcategories", subcategorias: "subcategories", "tipo de ocorrencia": "occurrenceTypes", ambientes: "environments",
  "status do tema": "themeStatus", "produtos / funcionalidades": "products", "temas recorrentes (maximo 20)": "recurringThemes", "temas recorrentes": "recurringThemes",
  "validacao humana": "validation", modelos: "models", "status do parceiro": "partnerStatus", recorrencia: "recurrence", risco: "risk", "temas relevantes": "relevantThemes",
  criticidade: "criticality", "areas responsaveis": "areas",
};

export function parseForumWorkbook(sheets: { name: string; grid: Grid }[]): ParsedForum {
  const out: ParsedForum = { partners: [], occurrences: [], evidence: [], themes: [], lists: {}, warnings: [] };

  const cad = findSheet(sheets, "Cadastro Parceiros");
  if (cad) {
    const h = headerRow(cad.grid, "Parceiro");
    // notas de rodapé da aba (texto longo ou com quebra de linha) não são parceiros
    for (const r of cad.grid.slice(h + 1)) if (s(r[0]) && s(r[0]).length <= 80 && !/\n/.test(s(r[0]))) out.partners.push({ name: s(r[0]), model: s(r[1]) || null, status: s(r[2]) || null, setup_started_on: cellDate(r[3])?.slice(0, 10) ?? null, note: s(r[4]) || null });
  } else out.warnings.push("Aba \"Cadastro Parceiros\" não encontrada");

  const base = findSheet(sheets, "Base Tratada");
  if (base) {
    const h = headerRow(base.grid, "ID da ocorrência");
    const keys = (base.grid[h] ?? []).map((c) => SHEET_HEADERS[normHeader(c)] ?? null);
    for (const r of base.grid.slice(h + 1)) {
      const row: Record<string, unknown> = {};
      keys.forEach((k, i) => { if (k) row[k] = r[i]; });
      const parsed = occurrenceFromSheet(row);
      if (parsed) out.occurrences.push(parsed);
    }
    // status e modelo do parceiro vêm de fórmulas: completa pelo cadastro
    const byName = new Map(out.partners.map((p) => [p.name.toLowerCase(), p]));
    for (const o of out.occurrences) if (o.partner) { const p = byName.get(o.partner.name.toLowerCase()); if (p) o.partner = { name: p.name, model: p.model, status: p.status }; }
  } else out.warnings.push("Aba \"Base Tratada\" não encontrada");

  const ev = findSheet(sheets, "Evidências");
  if (ev) {
    const h = headerRow(ev.grid, "ID da evidência");
    const prefixPartner = new Map<string, string>();
    for (const o of out.occurrences) { const p = String(o.record.code).split("-")[0]; if (o.partner && !prefixPartner.has(p)) prefixPartner.set(p, o.partner.name); }
    const seen = new Map<string, number>();
    for (const r of ev.grid.slice(h + 1)) {
      let code = s(r[1]);
      if (!code) continue;
      const n = (seen.get(code) ?? 0) + 1;
      seen.set(code, n);
      if (n > 1) code = `${code}-${n}`;
      const occ = s(r[0]).split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9]{2,6}-\d+$/.test(x));
      out.evidence.push({
        code, occurrence_codes: occ, sent_at: cellDate(r[2]), author: s(r[3]) || null, role: s(r[4]) || null, excerpt: s(r[5]) || null,
        line_ref: s(r[6]) || null, source: s(r[7]) || null, triage_status: s(r[8]) || null, partner: occ.length ? prefixPartner.get(occ[0].split("-")[0]) ?? null : null,
      });
    }
  } else out.warnings.push("Aba \"Evidências\" não encontrada");

  const tr = findSheet(sheets, "Temas Relevantes");
  if (tr) {
    const h = headerRow(tr.grid, "Tema Relevante");
    const int15 = (v: unknown) => { const n = Number(s(v)); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };
    for (const r of tr.grid.slice(h + 1)) if (s(r[0])) out.themes.push({
      name: s(r[0]), description: s(r[1]) || null, relevance_type: s(r[2]) || null, impact_category: s(r[3]) || null, impact: int15(r[5]), probability: int15(r[6]),
      status: s(r[9]) || null, owner: s(r[10]) || null, next_step: s(r[11]) || null, updated_on: cellDate(r[12])?.slice(0, 10) ?? null, source: s(r[13]) || null, notes: s(r[14]) || null,
    });
  }

  const par = findSheet(sheets, "Parâmetros");
  if (par) {
    const head = par.grid[0] ?? [];
    head.forEach((c, i) => {
      const key = PARAM_HEADERS[normHeader(c)];
      if (!key) return;
      let vals = par.grid.slice(1).map((r) => s(r[i])).filter(Boolean);
      if (key === "occurrenceTypes") vals = [...new Set(vals.flatMap((v) => (v.toLowerCase() === "incidente" ? ["Incidente Parcial", "Incidente Total"] : [mergeOccurrenceType(v, null).type ?? v])))];
      if (vals.length) out.lists[key] = vals;
    });
  }
  return out;
}

// ---------------- Exportação ----------------
type Occ = Record<string, unknown> & { code: string };
export type ExportData = {
  company: string;
  settings: ForumSettings;
  partners: { name: string; model: string | null; status: string | null; setup_started_on: string | null; note: string | null; code_prefix: string | null }[];
  themes: { name: string; description: string | null; relevance_type: string | null; impact_category: string | null; impact: number | null; probability: number | null; status: string | null; owner: string | null; next_step: string | null; updated_on: string | null; source: string | null; notes: string | null }[];
  occurrences: Occ[];
  evidence: { code: string; occurrence_codes: string[]; sent_at: string | null; author: string | null; role: string | null; excerpt: string | null; line_ref: string | null; source: string | null; triage_status: string | null }[];
  report: { title: string; created_at: string; period_start: string | null; period_end: string | null; content: unknown } | null;
  runs: { day: string; group_name: string | null; messages: number; candidates: number; evidences: number; occurrences_new: number; occurrences_linked: number; status: string; error: string | null; trigger: string }[];
};

const dt = (iso: unknown, withTime = true) => {
  if (!iso) return null;
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", ...(withTime ? { timeStyle: "short" } : {}) }).replace(",", "");
};

const LIST_ORDER: ForumListKey[] = ["categories", "subcategories", "occurrenceTypes", "environments", "themeStatus", "products", "recurringThemes", "validation", "models", "partnerStatus", "recurrence", "risk", "relevantThemes", "criticality", "areas", "channels", "evidenceRoles"];
const paramRef = (key: ForumListKey, lists: ForumSettings["lists"]) => {
  const col = LIST_ORDER.indexOf(key);
  let n = col + 1, name = "";
  while (n > 0) { const m = (n - 1) % 26; name = String.fromCharCode(65 + m) + name; n = Math.floor((n - 1) / 26); }
  return `'Parâmetros'!$${name}$2:$${name}$${Math.max(2, lists[key].length + 1)}`;
};

export function reportSheet(report: ExportData["report"], stats: ReturnType<typeof forumStats>): SheetSpec {
  const c = (report?.content ?? {}) as ForumReport;
  const rows: CellValue[][] = [];
  const block = (title: string, header: string[], data: CellValue[][]) => { rows.push([]); rows.push([title]); if (header.length) rows.push(header); rows.push(...data); };
  rows.push(["Ocorrências", stats.total], ["Sem conclusão", stats.open], ["Incidentes (total de paralisação)", `${stats.incidents} (${stats.incidentsTotal})`], ["Criticidade 4–5", stats.critical], ["Validadas pela equipe", stats.validated]);
  if (!report) rows.push([], ["Nenhum report gerado ainda. No Azify OS: Fórum de Clientes → Report executivo → Gerar."]);
  else {
    block("Leitura executiva", [], [[c.headline], ...(c.summary ?? []).map((x) => [`• ${x}`])]);
    block("Problemas recorrentes", ["Tema", "Ocorrências", "Parceiros", "Leitura"], (c.recurring ?? []).map((r) => [r.theme, r.occurrences, r.partners, r.reading]));
    block("Causas estruturais", ["Causa", "Temas", "Explicação"], (c.causes ?? []).map((r) => [r.cause, r.themes.join(", "), r.explanation]));
    block("Oportunidades de melhoria", ["Frente", "Oportunidade", "Impacto esperado"], (c.opportunities ?? []).map((r) => [r.front, r.opportunity, r.impact]));
    block("Plano de ação", ["Ação", "Frente", "Área", "Prioridade", "Prazo", "Indicador"], (c.actions ?? []).map((r) => [r.action, r.front, r.area, r.priority, r.deadline, r.indicator]));
    block("Riscos", [], (c.risks ?? []).map((x) => [`• ${x}`]));
  }
  return {
    name: "Report Executivo", freeze: false,
    title: ["REPORT EXECUTIVO | INTELIGÊNCIA DE PARCEIROS", report ? `${report.title} · período ${report.period_start ?? "início"} a ${report.period_end ?? "hoje"}` : "Sem report gerado"],
    columns: [{ header: "Indicador / item", width: 46, tone: "dark", wrap: true }, { header: "Valor", width: 30, tone: "dark", wrap: true }, { header: "", width: 22, tone: "dark", wrap: true }, { header: "", width: 50, tone: "dark", wrap: true }, { header: "", width: 18, tone: "dark" }, { header: "", width: 36, tone: "dark", wrap: true }],
    rows,
  };
}

export function buildForumSheets(d: ExportData): SheetSpec[] {
  const L = d.settings.lists;
  const partnerByName = new Map(d.partners.map((p) => [p.name.toLowerCase(), p]));
  const stats = forumStats(d.occurrences as unknown as OccLite[]);
  const occCols = OCC_FIELDS.flatMap((f) => (f.key === "partner_name" ? [f, { key: "status_parceiro", label: "Status do parceiro", manual: false }, { key: "modelo", label: "Modelo contratado", manual: false }] : [f])) as { key: string; label: string; manual: boolean; kind?: string; list?: ForumListKey }[];
  const occRows = d.occurrences.map((o) => occCols.map((f) => {
    const p = partnerByName.get(String(o.partner_name ?? "").toLowerCase());
    if (f.key === "status_parceiro") return p?.status ?? null;
    if (f.key === "modelo") return p?.model ?? null;
    const v = o[f.key];
    if (f.kind === "date") return dt(v);
    return v as CellValue;
  }));
  const validations = occCols.map((f, i) => (f.list ? { col: i, ref: paramRef(f.list, L) } : null)).filter(Boolean) as { col: number; ref: string }[];
  const width = (k: string) => (["description", "synthesis", "root_cause", "solution", "next_action", "validation_note", "blockers", "evidence_refs"].includes(k) ? 44 : k === "code" ? 12 : 20);

  const maxLen = Math.max(...LIST_ORDER.map((k) => L[k].length));
  const params: CellValue[][] = Array.from({ length: maxLen }, (_, i) => LIST_ORDER.map((k) => L[k][i] ?? null));

  return [
    reportSheet(d.report, stats),
    {
      name: "Base Tratada",
      title: ["BASE TRATADA | CONVERSAS DE PARCEIROS", `${d.occurrences.length} ocorrências · colunas em verde: preenchimento manual da equipe · exportado em ${dt(new Date().toISOString())}`],
      columns: occCols.map((f) => ({ header: f.label, width: width(f.key), tone: f.manual ? "green" : "blue", wrap: width(f.key) > 30 })),
      rows: occRows, validations,
    },
    {
      name: "Evidências",
      title: ["EVIDÊNCIAS | MENSAGENS ORIGINAIS E TRIAGEM", "Preenchida primeiro: cada mensagem relevante, ligada às ocorrências da Base tratada"],
      columns: [{ header: "IDs de ocorrência", width: 20 }, { header: "ID da evidência", width: 14 }, { header: "Data/hora na fonte", width: 17 }, { header: "Autor / Origem", width: 20 }, { header: "Papel da evidência", width: 24 }, { header: "Trecho / Registro", width: 70, wrap: true }, { header: "Linhas no TXT", width: 12 }, { header: "Arquivo / grupo de origem", width: 30 }, { header: "Situação da triagem", width: 30 }],
      rows: d.evidence.map((e) => [e.occurrence_codes.join(", "), e.code, dt(e.sent_at), e.author, e.role, e.excerpt, e.line_ref, e.source, e.triage_status]),
    },
    {
      name: "Temas Relevantes",
      title: ["TEMAS RELEVANTES | PRIORIDADES & CRITICIDADE", "Score = Impacto × Probabilidade (ver Matriz de Criticidade)"],
      columns: ["Tema Relevante", "Descrição do Tema", "Tipo de Relevância", "Categoria de Impacto", "Apontamentos", "Impacto (1-5)", "Probabilidade (1-5)", "Score de Criticidade", "Nível de Criticidade", "Status do Tema", "Área / Owner", "Próximo passo", "Data de Atualização", "Fonte", "Observações"].map((h, i) => ({ header: h, tone: "dark" as const, width: [28, 50, 22, 22, 13, 12, 14, 14, 16, 22, 18, 36, 14, 30, 36][i], wrap: [1, 11, 13, 14].includes(i) })),
      rows: d.themes.map((t) => {
        const score = criticalityScore(t.impact, t.probability);
        const linked = d.occurrences.filter((o) => String(o.relevant_theme ?? "").toLowerCase() === t.name.toLowerCase()).length;
        return [t.name, t.description, t.relevance_type, t.impact_category, linked, t.impact, t.probability, score, criticalityBand(score, d.settings.bands)?.level ?? null, t.status, t.owner, t.next_step, dt(t.updated_on, false), t.source, t.notes];
      }),
      validations: [{ col: 5, ref: "'Matriz de Criticidade'!$B$4:$F$4" }, { col: 6, ref: "'Matriz de Criticidade'!$A$5:$A$9" }],
    },
    {
      name: "Matriz de Criticidade", freeze: false,
      title: ["MATRIZ DE CRITICIDADE | TEMAS RELEVANTES", "Score = Impacto × Probabilidade. A classificação apoia a priorização."],
      columns: [{ header: "Probabilidade ↓ / Impacto →", width: 26, tone: "blue" }, ...[1, 2, 3, 4, 5].map((n) => ({ header: String(n), width: 8, tone: "blue" as const })), { header: "", width: 3 }, { header: "Faixa", width: 10 }, { header: "Criticidade", width: 14 }, { header: "Leitura de gestão", width: 46, wrap: true }],
      rows: [5, 4, 3, 2, 1].map((p, i) => {
        const b = d.settings.bands[i];
        return [p, ...[1, 2, 3, 4, 5].map((im) => im * p), null, b ? `${b.min}–${b.max}` : null, b?.level ?? null, b?.reading ?? null];
      }),
    },
    {
      name: "Parâmetros", freeze: true,
      columns: LIST_ORDER.map((k) => ({ header: LIST_LABELS[k], width: k === "subcategories" || k === "recurringThemes" || k === "relevantThemes" ? 36 : 22 })),
      rows: params,
    },
    {
      name: "Cadastro Parceiros",
      columns: [{ header: "Parceiro", width: 26 }, { header: "Modelo contratado", width: 16 }, { header: "Status do parceiro", width: 24 }, { header: "Data de início do setup", width: 18 }, { header: "Prefixo dos IDs", width: 12 }, { header: "Fonte / Observação", width: 46, wrap: true }],
      rows: d.partners.map((p) => [p.name, p.model, p.status, dt(p.setup_started_on, false), p.code_prefix, p.note]),
      validations: [{ col: 1, ref: paramRef("models", L) }, { col: 2, ref: paramRef("partnerStatus", L) }],
    },
    {
      name: "Controle de processamento",
      title: ["CONTROLE DE PROCESSAMENTO | SESSÕES DA GABI"],
      columns: ["Dia", "Grupo", "Mensagens lidas", "Mensagens candidatas", "Evidências gravadas", "Ocorrências novas", "Ocorrências atualizadas", "Situação", "Origem", "Erro"].map((h, i) => ({ header: h, width: [12, 30, 12, 12, 12, 12, 14, 12, 12, 40][i] })),
      rows: d.runs.map((r) => [dt(r.day, false), r.group_name, r.messages, r.candidates, r.evidences, r.occurrences_new, r.occurrences_linked, r.status, r.trigger, r.error]),
    },
  ];
}

export { DEFAULT_LISTS };

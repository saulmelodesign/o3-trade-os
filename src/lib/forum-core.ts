// Fórum de Clientes — regras puras (sem banco): parâmetros, campos manuais, matriz de criticidade,
// leitura da planilha modelo e saneamento do que a Gabi devolve. Testado em __tests__/forum-core.test.ts.

/** Listas de parâmetros (aba "Parâmetros" da planilha). "Paralização" foi mesclada em "Tipo de ocorrência". */
export type ForumListKey =
  | "categories" | "subcategories" | "occurrenceTypes" | "environments" | "themeStatus" | "products" | "recurringThemes"
  | "validation" | "models" | "partnerStatus" | "recurrence" | "risk" | "relevantThemes" | "criticality" | "areas" | "channels" | "evidenceRoles";

export const LIST_LABELS: Record<ForumListKey, string> = {
  categories: "Categorias", subcategories: "Subcategorias (máx. 60)", occurrenceTypes: "Tipo de ocorrência", environments: "Ambientes",
  themeStatus: "Status do tema", products: "Produtos / Funcionalidades", recurringThemes: "Temas recorrentes (máx. 20)",
  validation: "Validação humana", models: "Modelos", partnerStatus: "Status do parceiro", recurrence: "Recorrência", risk: "Risco regulatório / Segurança",
  relevantThemes: "Temas relevantes", criticality: "Criticidade", areas: "Áreas responsáveis", channels: "Canal de origem", evidenceRoles: "Papel da evidência",
};
export const LIST_LIMITS: Partial<Record<ForumListKey, number>> = { subcategories: 60, recurringThemes: 20 };

/** Ocorrências e evidências vindas da planilha: ficam só como aprendizado da Gabi (fora das telas, do Excel e do report). */
export const LEARNING = "aprendizado";

export const INCIDENT_TYPES = ["Incidente Parcial", "Incidente Total"] as const;

export const DEFAULT_LISTS: Record<ForumListKey, string[]> = {
  categories: ["Onboarding & KYC", "Pagamentos", "Conta & Saldo", "Implantação / Go Live", "Operação & Acessos", "Limites & Compliance", "Produtos Modulares", "Incidentes & Disponibilidade", "Financeiro & Conciliação", "Produto & UX", "Atendimento & Comunicação", "API"],
  subcategories: ["Abertura de conta", "Acesso à conta pela web", "Acesso ao aplicativo", "Acesso ao Backoffice e Zendesk", "Acompanhamento de solicitações", "Agendamento de transações", "Ambientes e versões", "Análise e aprovação cadastral", "Autenticação transacional", "Beneficiários salvos", "Biometria e captura de documentos", "Cadastro de usuários e operadores", "Chaves Pix", "Comunicação de atualizações e manutenções", "Contas de desenvolvedor e publicação em lojas", "Cronograma", "Dados de emissão de boletos", "Dados de login", "Distribuição do aplicativo", "Documentação cadastral do parceiro (KYP)", "Documentação técnica e de implantação", "Documentos de identificação (KYC)", "Emissão de boletos", "Estabilidade do aplicativo", "Extrato e histórico de saldo", "Horários de operação", "Identidade visual", "Idioma e instruções do onboarding", "Implantação de cartões", "Informações de mercado", "Integração / API", "Integração de página do parceiro", "Leitura de código de barras", "Limites transacionais", "Liquidação de boletos", "Liquidação e recebimento Pix", "Materiais de cartões", "Modelo de atendimento", "Navegação e componentes de tela", "Notificações de movimentações", "Pagamento de Boletos", "Pix copia e cola", "Privacidade do saldo", "QR Code Pix", "Recuperação de senha", "Relatórios financeiros", "Sessão e inatividade", "Solicitação de MED", "Tarifação e mensalidades", "Testes de funcionalidades", "Textos e nomenclaturas", "Transferências entre contas", "Transferências Pix", "Usuários e permissões PJ", "Validação de contato no onboarding", "Validade do token", "Blocklist", "TED"],
  occurrenceTypes: [...INCIDENT_TYPES, "Melhoria", "Dúvida / Orientação", "Gap de documentação", "Implantação", "Solicitação"],
  environments: ["Produção", "Homologação / STG", "Ambos", "Não aplicável", "Não identificado"],
  themeStatus: ["Aberto", "Em acompanhamento", "Concluído", "Sem evidência de conclusão"],
  products: ["Aplicativo", "Cartões", "Boletos", "Pix", "Onboarding / KYC", "Integração / API", "Gestão de limites", "Extratos e relatórios", "Internet Banking", "Autenticação e segurança", "Implantação / Go Live", "Atendimento e comunicação", "Floating", "Credenciais de produção", "Distrato", "Backoffice", "Tarifador", "KYP", "Agendamentos", "Transferências internas", "Empréstimos", "Aplicativo e Internet Banking"],
  recurringThemes: ["Disponibilização de produtos e funcionalidades", "Dúvidas e orientações operacionais", "Documentação técnica e de implantação", "Prazos e SLA", "Usabilidade e navegação", "Personalização e identificação visual", "Acesso e autenticação", "Recebimento e reenvio de token", "Segurança e governança de acessos", "Falhas no cadastro e abertura de contas", "Critérios e análise cadastral", "Instabilidade / Falha Pix", "Falhas em pagamentos e cobranças", "Instabilidade e disponibilidade da plataforma", "Ambientes, versões e condições de teste", "Gestão de limites", "Tarifação e condições comerciais", "Extratos e relatórios financeiros", "Atendimento e comunicação operacional"],
  validation: ["Pendente", "Validado", "Ajustar"],
  models: ["BaaS", "WL"],
  partnerStatus: ["Implantação", "Produção", "Produção (em fase de distrato)", "Distrato", "Churn"],
  recurrence: ["A apurar", "Sim", "Não"],
  risk: ["Não avaliado", "Sinalizado para avaliação", "Confirmado pela área", "Não", "Sim"],
  relevantThemes: ["Tarifador", "Governança perfis de acesso contas PJ", "Gestão de limites", "Float", "Notificações de movimentações financeiras (Push)", "Continuidade e segurança de acesso no aplicativo", "Documentação para onboarding", "Processo de MED automatizado", "Cartões (emissão, implantação e operação)", "Token"],
  criticality: ["1", "2", "3", "4", "5"],
  areas: ["Produtos", "Tecnologia", "Comercial", "Compliance", "Jurídico", "Operações", "TAM / CS", "Produtos / Tecnologia", "Tecnologia e Operações"],
  channels: ["WhatsApp", "E-mail", "Checkpoint", "Reunião", "Zendesk"],
  evidenceRoles: ["Mensagem original", "Complemento do parceiro", "Resposta da equipe", "Mensagem multitemática — registro separado", "Complemento humano"],
};

export type MatrixBand = { min: number; max: number; level: string; reading: string };
export const DEFAULT_BANDS: MatrixBand[] = [
  { min: 1, max: 4, level: "Baixo", reading: "Monitorar / tratar na rotina" },
  { min: 5, max: 9, level: "Moderado", reading: "Acompanhar com owner e prazo" },
  { min: 10, max: 14, level: "Alto", reading: "Priorizar plano de ação e follow-up executivo" },
  { min: 15, max: 25, level: "Crítico", reading: "Escalonar e acompanhar até mitigação/entrega" },
];

export type ForumSettings = {
  enabled: boolean;
  /** hora local da sessão diária da Gabi (0–23) */
  hour: number;
  /** 0=dom … 6=sáb */
  weekdays: number[];
  lists: Record<ForumListKey, string[]>;
  bands: MatrixBand[];
};

export const DEFAULT_FORUM: ForumSettings = { enabled: true, hour: 19, weekdays: [1, 2, 3, 4, 5], lists: DEFAULT_LISTS, bands: DEFAULT_BANDS };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const uniq = (xs: string[]) => [...new Map(xs.filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

export function cleanForumSettings(raw: unknown): ForumSettings {
  const f = (raw && typeof raw === "object" ? (raw as Record<string, unknown>).forum ?? raw : {}) as Record<string, unknown>;
  const lists = { ...DEFAULT_LISTS };
  const inLists = (f.lists && typeof f.lists === "object" ? f.lists : {}) as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_LISTS) as ForumListKey[]) {
    const v = inLists[k];
    if (Array.isArray(v)) {
      const clean = uniq(v.map(str)).slice(0, LIST_LIMITS[k] ?? 200);
      if (clean.length) lists[k] = clean;
    }
  }
  const hour = Number(f.hour);
  const wd = Array.isArray(f.weekdays) ? [...new Set(f.weekdays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : null;
  const bands = Array.isArray(f.bands) && f.bands.length ? cleanBands(f.bands) : DEFAULT_BANDS;
  return { enabled: f.enabled !== false, hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 19, weekdays: wd && wd.length ? wd : [1, 2, 3, 4, 5], lists, bands };
}

function cleanBands(xs: unknown[]): MatrixBand[] {
  const out = xs.map((b) => b as Record<string, unknown>).map((b) => ({ min: Math.round(Number(b.min)), max: Math.round(Number(b.max)), level: str(b.level), reading: str(b.reading) }))
    .filter((b) => b.level && b.min >= 1 && b.max <= 25 && b.min <= b.max).sort((a, b) => a.min - b.min);
  return out.length ? out : DEFAULT_BANDS;
}

/** Score = Impacto × Probabilidade (1–5 cada). */
export function criticalityScore(impact: number | null | undefined, probability: number | null | undefined): number | null {
  const i = Number(impact), p = Number(probability);
  if (!Number.isInteger(i) || !Number.isInteger(p) || i < 1 || i > 5 || p < 1 || p > 5) return null;
  return i * p;
}
export function criticalityBand(score: number | null, bands: MatrixBand[] = DEFAULT_BANDS): MatrixBand | null {
  if (score == null) return null;
  return bands.find((b) => score >= b.min && score <= b.max) ?? null;
}

/** Colunas da Base tratada, na ordem da planilha. `manual` = coluna verde: só pessoas preenchem. */
export type OccField = {
  key: OccKey; label: string; manual: boolean; kind: "text" | "long" | "date" | "list" | "number";
  list?: ForumListKey; col: string;
};
export type OccKey =
  | "code" | "partner_name" | "environment" | "channel" | "product" | "first_report_at" | "recurring_theme" | "description" | "occurrence_type"
  | "category" | "subcategory" | "recurrence" | "criticality" | "regulatory_risk" | "evidence_refs" | "area" | "theme_status" | "first_response_at"
  | "sla_text" | "next_action" | "last_source_update" | "blockers" | "synthesis" | "root_cause" | "solution" | "fix_deadline"
  | "normalization_confirmed" | "human_validation" | "relevant_theme" | "validation_note";

export const OCC_FIELDS: OccField[] = [
  { key: "code", label: "ID da ocorrência", manual: false, kind: "text", col: "A" },
  { key: "partner_name", label: "Parceiro", manual: false, kind: "text", col: "B" },
  { key: "environment", label: "Ambiente", manual: true, kind: "list", list: "environments", col: "E" },
  { key: "channel", label: "Canal de origem", manual: false, kind: "list", list: "channels", col: "F" },
  { key: "product", label: "Produto / Funcionalidade", manual: false, kind: "list", list: "products", col: "G" },
  { key: "first_report_at", label: "Primeiro relato identificado", manual: false, kind: "date", col: "H" },
  { key: "recurring_theme", label: "Tema recorrente", manual: false, kind: "list", list: "recurringThemes", col: "I" },
  { key: "description", label: "Descrição do problema", manual: false, kind: "long", col: "J" },
  { key: "occurrence_type", label: "Tipo de ocorrência", manual: false, kind: "list", list: "occurrenceTypes", col: "K" },
  { key: "category", label: "Categoria", manual: false, kind: "list", list: "categories", col: "M" },
  { key: "subcategory", label: "Subcategoria", manual: false, kind: "list", list: "subcategories", col: "N" },
  { key: "recurrence", label: "Recorrência", manual: false, kind: "list", list: "recurrence", col: "O" },
  { key: "criticality", label: "Criticidade", manual: false, kind: "list", list: "criticality", col: "P" },
  { key: "regulatory_risk", label: "Risco regulatório / Segurança", manual: false, kind: "list", list: "risk", col: "Q" },
  { key: "evidence_refs", label: "Chamados / Referência às evidências", manual: false, kind: "long", col: "R" },
  { key: "area", label: "Área responsável", manual: true, kind: "list", list: "areas", col: "S" },
  { key: "theme_status", label: "Status do tema", manual: true, kind: "list", list: "themeStatus", col: "T" },
  { key: "first_response_at", label: "Primeiro retorno identificado", manual: true, kind: "date", col: "U" },
  { key: "sla_text", label: "SLA / Prazo informado", manual: true, kind: "text", col: "V" },
  { key: "next_action", label: "Próxima ação registrada", manual: true, kind: "long", col: "W" },
  { key: "last_source_update", label: "Última atualização na fonte", manual: true, kind: "date", col: "X" },
  { key: "blockers", label: "Dependências / Bloqueios", manual: true, kind: "long", col: "Y" },
  { key: "synthesis", label: "Síntese do apontamento", manual: true, kind: "long", col: "Z" },
  { key: "root_cause", label: "Diagnóstico / Causa raiz", manual: true, kind: "long", col: "AA" },
  { key: "solution", label: "Solução / Desfecho e evidência", manual: true, kind: "long", col: "AB" },
  { key: "fix_deadline", label: "Prazo da correção definitiva", manual: true, kind: "text", col: "AC" },
  { key: "normalization_confirmed", label: "Normalização confirmada na fonte", manual: true, kind: "text", col: "AD" },
  { key: "human_validation", label: "Validação humana", manual: true, kind: "list", list: "validation", col: "AE" },
  { key: "relevant_theme", label: "Tema relevante", manual: true, kind: "list", list: "relevantThemes", col: "AF" },
  { key: "validation_note", label: "Observação para validação", manual: true, kind: "long", col: "AG" },
];
export const MANUAL_KEYS = OCC_FIELDS.filter((f) => f.manual).map((f) => f.key);
/** Campos que a Gabi pode preencher (não verdes, exceto ID e parceiro, que o sistema define). */
export const AI_KEYS = OCC_FIELDS.filter((f) => !f.manual && f.key !== "code" && f.key !== "partner_name").map((f) => f.key);

/** Mescla "Tipo de ocorrência" + "Paralização" da planilha antiga. Incidente sem paralisação definida fica para reclassificar. */
export function mergeOccurrenceType(tipo: unknown, paralisacao: unknown): { type: string | null; needsReview: boolean } {
  const t = str(tipo), p = str(paralisacao).toLowerCase();
  if (!t) return { type: null, needsReview: false };
  if (/^incidente\s+(parcial|total)$/i.test(t)) return { type: t.toLowerCase().endsWith("total") ? "Incidente Total" : "Incidente Parcial", needsReview: false };
  if (t.toLowerCase() === "incidente") {
    if (p === "parcial") return { type: "Incidente Parcial", needsReview: false };
    if (p === "total") return { type: "Incidente Total", needsReview: false };
    return { type: null, needsReview: true };
  }
  return { type: t, needsReview: false };
}

/** Prefixo de 3 letras para os IDs do parceiro (Atlas → ATL). */
export function partnerPrefix(name: string, taken: string[] = []): string {
  const letters = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const base = (letters + "XXX").slice(0, 3);
  if (!taken.includes(base)) return base;
  for (const c of letters.slice(3) + "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const alt = base.slice(0, 2) + c;
    if (!taken.includes(alt)) return alt;
  }
  return base;
}

/** Próximos códigos sequenciais (ATL-0012, ATL-0013…) a partir dos que já existem. */
export function nextCodes(prefix: string, existing: string[], n: number, width = 4): string[] {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let max = 0;
  for (const c of existing) { const m = re.exec(c); if (m) max = Math.max(max, Number(m[1])); }
  return Array.from({ length: n }, (_, i) => `${prefix}-${String(max + i + 1).padStart(width, "0")}`);
}

/** Nome do parceiro a partir do nome do grupo ("Azify <> goBravo" → "goBravo"). */
export function partnerFromGroupName(group: string): string {
  const parts = group.split(/<>|\||—|–| - |\//).map((s) => s.trim()).filter(Boolean);
  const pick = parts.find((p) => !/^azify$/i.test(p)) ?? group;
  return pick.replace(/\bazify\b/gi, "").replace(/\b(implanta[cç][aã]o|onboarding|integra[cç][aã]o|grupo|banking|baas)\b/gi, "").replace(/\s{2,}/g, " ").trim() || group.trim();
}

/** Casa o grupo com um parceiro cadastrado pelo nome (sem acento, sem caixa). */
export function matchPartner<P extends { name: string; chat_keys?: string[] | null }>(partners: P[], chatKey: string, groupName: string): P | null {
  const byKey = partners.find((p) => (p.chat_keys ?? []).includes(chatKey));
  if (byKey) return byKey;
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const g = norm(groupName);
  const hits = partners.filter((p) => { const n = norm(p.name.replace(/\(.*?\)/g, "")); return n.length >= 3 && g.includes(n); });
  return hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

/** Fica só com valores das listas (comparação sem caixa); o resto vira null. */
export function pickFromList(v: unknown, list: string[]): string | null {
  const s = str(v);
  if (!s) return null;
  return list.find((x) => x.toLowerCase() === s.toLowerCase()) ?? null;
}

export type AiOccurrence = Partial<Record<(typeof AI_KEYS)[number], string | number | null>>;

/** Saneia uma ocorrência sugerida pela Gabi: só campos não verdes e só valores das listas. */
export function sanitizeAiOccurrence(raw: unknown, lists: Record<ForumListKey, string[]>): Record<string, string | number | null> {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, string | number | null> = {};
  for (const f of OCC_FIELDS) {
    if (f.manual || f.key === "code" || f.key === "partner_name" || f.key === "first_report_at" || f.key === "evidence_refs") continue;
    const v = o[f.key];
    if (f.key === "criticality") { const n = Number(v); out.criticality = Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; continue; }
    if (f.kind === "list" && f.list) out[f.key] = pickFromList(v, lists[f.list]);
    else out[f.key] = str(v).slice(0, 2000) || null;
  }
  if (!out.channel) out.channel = "WhatsApp";
  return out;
}

/** Recorte de leitura da planilha: cabeçalho → chave. Aceita variações de acento e caixa. */
export const SHEET_HEADERS: Record<string, OccKey | "status_parceiro" | "modelo" | "paralisacao"> = {
  "id da ocorrencia": "code", parceiro: "partner_name", "status do parceiro": "status_parceiro", "modelo contratado": "modelo",
  ambiente: "environment", "canal de origem": "channel", "produto / funcionalidade": "product", "primeiro relato identificado": "first_report_at",
  "tema recorrente": "recurring_theme", "descricao do problema": "description", "tipo de ocorrencia": "occurrence_type", paralizacao: "paralisacao", paralisacao: "paralisacao",
  categoria: "category", subcategoria: "subcategory", recorrencia: "recurrence", criticidade: "criticality", "risco regulatorio / seguranca": "regulatory_risk",
  "chamados / referencia as evidencias": "evidence_refs", "area responsavel": "area", "status do tema": "theme_status", "primeiro retorno identificado": "first_response_at",
  "sla / prazo informado": "sla_text", "proxima acao registrada": "next_action", "ultima atualizacao na fonte": "last_source_update", "dependencias / bloqueios": "blockers",
  "sintese do apontamento": "synthesis", "diagnostico / causa raiz": "root_cause", "solucao / desfecho e evidencia": "solution", "prazo da correcao definitiva": "fix_deadline",
  "normalizacao confirmada na fonte": "normalization_confirmed", "validacao humana": "human_validation", "tema relevante": "relevant_theme", "observacao para validacao": "validation_note",
};
export const normHeader = (s: unknown) => str(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ");

/** Converte valor de célula (Date, número serial do Excel ou texto) em ISO. */
export function cellDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString();
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString();
  const s = str(v);
  if (!s) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/.exec(s);
  if (br) return new Date(`${br[3]}-${br[2]}-${br[1]}T${br[4] ?? "12"}:${br[5] ?? "00"}:00-03:00`).toISOString();
  const d = new Date(s.length === 19 && s[10] === " " ? `${s.replace(" ", "T")}-03:00` : /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00-03:00` : s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Linha da aba "Base Tratada" → registro (já com o tipo mesclado). */
export function occurrenceFromSheet(row: Record<string, unknown>): { record: Record<string, unknown>; partner: { name: string; model: string | null; status: string | null } | null } | null {
  const get = (k: string) => row[k];
  const code = str(get("code"));
  if (!code) return null;
  const rec: Record<string, unknown> = { code };
  for (const f of OCC_FIELDS) {
    if (f.key === "code" || f.key === "occurrence_type") continue;
    const v = get(f.key);
    if (f.kind === "date") rec[f.key] = cellDate(v);
    else if (f.key === "criticality") { const n = Number(str(v)); rec.criticality = Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; }
    else rec[f.key] = str(v) || null;
  }
  const merged = mergeOccurrenceType(get("occurrence_type"), get("paralisacao"));
  rec.occurrence_type = merged.type;
  rec.needs_review = merged.needsReview;
  rec.human_validation = (rec.human_validation as string | null) || "Pendente";
  if (merged.needsReview) rec.validation_note = [rec.validation_note, "Tipo antigo \"Incidente\" sem paralisação informada: reclassificar em Incidente Parcial ou Total."].filter(Boolean).join(" ");
  const pn = str(get("partner_name"));
  return { record: rec, partner: pn ? { name: pn, model: str(get("modelo")) || null, status: str(get("status_parceiro")) || null } : null };
}

/** Resumo numérico da base para o report executivo e o painel. */
export type OccLite = { partner_name: string | null; recurring_theme: string | null; category: string | null; occurrence_type: string | null; theme_status: string | null; criticality: number | null; recurrence: string | null; product: string | null; first_report_at: string | null; relevant_theme: string | null; human_validation: string | null };
export function forumStats(rows: OccLite[]) {
  const count = (k: keyof OccLite) => {
    const m = new Map<string, number>();
    for (const r of rows) { const v = (r[k] as string | null) || "Não informado"; m.set(String(v), (m.get(String(v)) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
  };
  const partnersByTheme = new Map<string, Set<string>>();
  for (const r of rows) if (r.recurring_theme && r.partner_name) { const s = partnersByTheme.get(r.recurring_theme) ?? new Set(); s.add(r.partner_name); partnersByTheme.set(r.recurring_theme, s); }
  const open = rows.filter((r) => r.theme_status !== "Concluído");
  return {
    total: rows.length,
    open: open.length,
    incidents: rows.filter((r) => /^Incidente/.test(r.occurrence_type ?? "")).length,
    incidentsTotal: rows.filter((r) => r.occurrence_type === "Incidente Total").length,
    validated: rows.filter((r) => r.human_validation === "Validado").length,
    partners: count("partner_name"),
    themes: count("recurring_theme").map((t) => ({ ...t, partners: partnersByTheme.get(t.name)?.size ?? 0 })),
    categories: count("category"),
    types: count("occurrence_type"),
    status: count("theme_status"),
    products: count("product"),
    critical: rows.filter((r) => (r.criticality ?? 0) >= 4).length,
  };
}

/** Estrutura do report executivo pedida à IA. */
export type ForumReport = {
  headline: string;
  summary: string[];
  recurring: { theme: string; occurrences: number; partners: number; reading: string }[];
  causes: { cause: string; themes: string[]; explanation: string }[];
  opportunities: { front: "Produto" | "Processo" | "Documentação" | "Experiência do cliente"; opportunity: string; impact: string }[];
  actions: { action: string; front: string; area: string; priority: "Alta" | "Média" | "Baixa"; deadline: string; indicator: string }[];
  risks: string[];
};
const FRONTS = ["Produto", "Processo", "Documentação", "Experiência do cliente"] as const;
const PRIOS = ["Alta", "Média", "Baixa"] as const;

export function cleanReport(raw: unknown): ForumReport {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === "object" ? x : {}) as Record<string, unknown>);
  const strs = (v: unknown, n: number) => (Array.isArray(v) ? v : []).map(str).filter(Boolean).slice(0, n);
  return {
    headline: str(o.headline).slice(0, 300),
    summary: strs(o.summary, 6),
    recurring: arr(o.recurring).map((r) => ({ theme: str(r.theme), occurrences: Math.max(0, Math.round(Number(r.occurrences) || 0)), partners: Math.max(0, Math.round(Number(r.partners) || 0)), reading: str(r.reading) })).filter((r) => r.theme).slice(0, 10),
    causes: arr(o.causes).map((c) => ({ cause: str(c.cause), themes: strs(c.themes, 6), explanation: str(c.explanation) })).filter((c) => c.cause).slice(0, 8),
    opportunities: arr(o.opportunities).map((x) => ({ front: (FRONTS as readonly string[]).includes(str(x.front)) ? (str(x.front) as ForumReport["opportunities"][number]["front"]) : "Processo", opportunity: str(x.opportunity), impact: str(x.impact) })).filter((x) => x.opportunity).slice(0, 12),
    actions: arr(o.actions).map((a) => ({ action: str(a.action), front: str(a.front), area: str(a.area), priority: (PRIOS as readonly string[]).includes(str(a.priority)) ? (str(a.priority) as "Alta" | "Média" | "Baixa") : "Média", deadline: str(a.deadline), indicator: str(a.indicator) })).filter((a) => a.action).slice(0, 15),
    risks: strs(o.risks, 6),
  };
}

/** Sessão diária: devolve true se já passou da hora configurada num dia útil configurado. */
export function forumDue(weekday: number, hour: number, cfg: Pick<ForumSettings, "enabled" | "hour" | "weekdays">): boolean {
  return cfg.enabled && cfg.weekdays.includes(weekday) && hour >= cfg.hour;
}

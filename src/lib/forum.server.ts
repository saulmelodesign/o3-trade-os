// Fórum de Clientes — trabalho de servidor: sessão diária da Gabi (mensagens dos grupos de suporte →
// Evidências → Base tratada), report executivo e reclassificação de incidentes. Regras puras em forum-core.
import { generateCached } from "./ai.server";
import {
  AI_KEYS, LEARNING, OCC_FIELDS, cleanForumSettings, cleanReport, forumStats, matchPartner, nextCodes, partnerFromGroupName, partnerPrefix,
  pickFromList, sanitizeAiOccurrence, type ForumSettings, type OccLite,
} from "./forum-core";

type DB = Awaited<ReturnType<typeof admin>>;
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
const SYSTEM_USER = "00000000-0000-0000-0000-000000000000";

type Partner = { id: string; name: string; chat_keys: string[] | null; code_prefix: string | null };
type Msg = { id: string; body: string | null; sender_name: string | null; sender_phone: string | null; from_me: boolean; sent_at: string; sent_by: string | null };

export async function forumSettings(db: DB, tenantId: string): Promise<{ cfg: ForumSettings; timezone: string }> {
  const { data: t } = await db.from("tenants").select("settings,timezone").eq("id", tenantId).single();
  return { cfg: cleanForumSettings(t?.settings), timezone: t?.timezone || "America/Sao_Paulo" };
}

async function allCodes(db: DB, tenantId: string, table: "forum_occurrences" | "forum_evidence", prefix: string) {
  const { data } = await db.from(table).select("code").eq("tenant_id", tenantId).like("code", `${prefix}-%`).limit(10000);
  return (data ?? []).map((r) => r.code as string);
}

/** Garante o parceiro do grupo (casa por chat_key ou nome; cria se não existir) e o prefixo dos IDs. */
async function partnerForGroup(db: DB, tenantId: string, partners: Partner[], chatKey: string, groupName: string): Promise<Partner> {
  let p = matchPartner(partners, chatKey, groupName);
  if (!p) {
    const name = partnerFromGroupName(groupName);
    const { data, error } = await db.from("forum_partners").insert({ tenant_id: tenantId, name, chat_keys: [chatKey], note: `Criado pela Gabi a partir do grupo "${groupName}". Completar modelo e status.` }).select("id,name,chat_keys,code_prefix").single();
    if (error) {
      const { data: again } = await db.from("forum_partners").select("id,name,chat_keys,code_prefix").eq("tenant_id", tenantId).ilike("name", name).maybeSingle();
      if (!again) throw new Error(error.message);
      p = again as Partner;
    } else p = data as Partner;
    partners.push(p);
  }
  const patch: Record<string, unknown> = {};
  if (!(p.chat_keys ?? []).includes(chatKey)) patch.chat_keys = [...(p.chat_keys ?? []), chatKey];
  if (!p.code_prefix) patch.code_prefix = partnerPrefix(p.name, partners.map((x) => x.code_prefix ?? "").filter(Boolean));
  if (Object.keys(patch).length) {
    await db.from("forum_partners").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", p.id);
    Object.assign(p, patch);
  }
  return p;
}

const fmtTime = (iso: string, tz: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Monta o pedido para a Gabi: transcrição numerada, ocorrências abertas do parceiro e as listas permitidas. */
type Example = { partner_name: string | null; description: string | null; occurrence_type: string | null; category: string | null; subcategory: string | null; recurring_theme: string | null; product: string | null; criticality: number | null; recurrence: string | null; regulatory_risk: string | null; human_validation: string | null };

/**
 * Aprendizado: ocorrências da planilha importada (origin "aprendizado"), de preferência validadas pela equipe.
 * Até 12 do mesmo parceiro + 24 de outros, variando o tema, como exemplos de classificação.
 */
async function learningExamples(db: DB, tenantId: string, partnerId: string): Promise<Example[]> {
  const cols = "partner_name,description,occurrence_type,category,subcategory,recurring_theme,product,criticality,recurrence,regulatory_risk,human_validation";
  const [own, all] = await Promise.all([
    db.from("forum_occurrences").select(cols).eq("tenant_id", tenantId).eq("origin", LEARNING).eq("partner_id", partnerId).not("occurrence_type", "is", null).order("human_validation", { ascending: false }).order("first_report_at", { ascending: false }).limit(12),
    db.from("forum_occurrences").select(cols).eq("tenant_id", tenantId).eq("origin", LEARNING).neq("partner_id", partnerId).not("occurrence_type", "is", null).eq("human_validation", "Validado").order("first_report_at", { ascending: false }).limit(300),
  ]);
  const seen = new Set<string>();
  const varied = ((all.data ?? []) as Example[]).filter((e) => { const k = `${e.recurring_theme}|${e.occurrence_type}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 24);
  return [...((own.data ?? []) as Example[]), ...varied];
}

function buildPrompt(cfg: ForumSettings, partner: string, groupName: string, msgs: Msg[], open: { code: string; description: string | null; occurrence_type: string | null; category: string | null }[], tz: string, examples: Example[] = []) {
  const L = cfg.lists;
  const system = [
    "Você é a Gabi, analista de suporte B2B da Azify (infraestrutura financeira: BaaS e White Label para parceiros).",
    "Sua tarefa: ler as mensagens do dia de um grupo de suporte de um parceiro e mapear o que é relevante para o Fórum de Clientes.",
    "Etapa 1 — Evidências: escolha só mensagens com conteúdo de suporte (relato de problema, dúvida, pedido, melhoria, prazo, resposta da equipe, confirmação de solução). Ignore cumprimentos, 'ok', 'obrigado', figurinhas.",
    "Etapa 2 — Base tratada: cada assunto vira uma ocorrência. Se o assunto já existe nas ocorrências abertas, ligue a evidência ao código existente; não duplique. Mensagem com vários assuntos pode ir para mais de uma ocorrência.",
    "Preencha SOMENTE estes campos das novas ocorrências: " + AI_KEYS.filter((k) => k !== "first_report_at" && k !== "evidence_refs").join(", ") + ".",
    "Nunca preencha ambiente, área responsável, status do tema, prazos, causa raiz, solução, validação ou tema relevante: são campos manuais da equipe.",
    "Use exatamente os valores das listas; se nenhum servir, use null. Descrição: 1 a 3 frases objetivas, sem nomes de pessoas.",
    "Tipo 'Incidente Total' = parceiro sem conseguir operar o produto (paralisação total); 'Incidente Parcial' = falha que afeta só parte (alguns clientes, uma funcionalidade, intermitente).",
    "Criticidade de 1 (baixa) a 5 (crítica) pelo impacto no parceiro e nos clientes finais.",
    "Em 'notes', escreva no máximo 1 frase por ocorrência existente quando a mensagem indicar avanço (ex.: parceiro confirmou normalização em 07/12) — isso vira sugestão para a equipe, não altera status.",
    "Responda APENAS com JSON válido no formato:",
    '{"evidences":[{"msg":1,"role":"Mensagem original|Complemento do parceiro|Resposta da equipe|Mensagem multitemática — registro separado","links":["NEW:1","EVR-0012"]}],' +
      '"new":[{"key":1,"first_msg":1,"product":"","recurring_theme":"","description":"","occurrence_type":"","category":"","subcategory":"","recurrence":"A apurar|Sim|Não","criticality":3,"regulatory_risk":"","channel":"WhatsApp"}],' +
      '"notes":[{"code":"EVR-0012","note":""}]}',
  ].join("\n");
  const lists = [
    `Tipos de ocorrência: ${L.occurrenceTypes.join(" | ")}`,
    `Categorias: ${L.categories.join(" | ")}`,
    `Subcategorias: ${L.subcategories.join(" | ")}`,
    `Produtos / funcionalidades: ${L.products.join(" | ")}`,
    `Temas recorrentes: ${L.recurringThemes.join(" | ")}`,
    `Recorrência: ${L.recurrence.join(" | ")}`,
    `Risco regulatório / segurança: ${L.risk.join(" | ")}`,
    `Canais: ${L.channels.join(" | ")}`,
  ].join("\n");
  const openTxt = open.length ? open.map((o) => `${o.code} · ${o.occurrence_type ?? "-"} · ${o.category ?? "-"} · ${(o.description ?? "").slice(0, 220)}`).join("\n") : "(nenhuma)";
  const transcript = msgs.map((m, i) => `[${i + 1}] ${fmtTime(m.sent_at, tz)} ${m.from_me ? "EQUIPE AZIFY" : `${m.sender_name ?? "Parceiro"}`}: ${(m.body ?? "").replace(/\s+/g, " ").slice(0, 900)}`).join("\n");
  const exTxt = examples.length
    ? examples.map((e) => `- [${e.partner_name ?? "-"}${e.human_validation === "Validado" ? ", validado" : ""}] "${String(e.description ?? "").replace(/\s+/g, " ").slice(0, 220)}" → tipo ${e.occurrence_type ?? "-"} · categoria ${e.category ?? "-"} · subcategoria ${e.subcategory ?? "-"} · tema ${e.recurring_theme ?? "-"} · produto ${e.product ?? "-"} · criticidade ${e.criticality ?? "-"} · recorrência ${e.recurrence ?? "-"} · risco ${e.regulatory_risk ?? "-"}`).join("\n")
    : "(sem exemplos)";
  const prompt = `Parceiro: ${partner}\nGrupo: ${groupName}\n\nLISTAS PERMITIDAS\n${lists}\n\nAPRENDIZADO — como a equipe classificou casos parecidos no histórico (siga o mesmo critério; não crie ocorrência para estes casos antigos)\n${exTxt}\n\nOCORRÊNCIAS ABERTAS DESTE PARCEIRO\n${openTxt}\n\nMENSAGENS\n${transcript}`;
  return { system, prompt };
}

const parseJson = (text: string) => JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>;

export type GroupResult = { group: string; partner: string; messages: number; evidences: number; created: number; linked: number; status: string; error?: string };

/**
 * Sessão da Gabi para uma empresa: para cada grupo de suporte monitorado, lê as mensagens desde a última sessão
 * (no máximo `maxDays`), grava primeiro as Evidências e depois a Base tratada. Idempotente por mensagem.
 */
export async function runForumSession(tenantId: string, opts: { trigger?: string; maxDays?: number; chatKeys?: string[] } = {}): Promise<GroupResult[]> {
  const db = await admin();
  const { cfg, timezone } = await forumSettings(db, tenantId);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
  const maxDays = opts.maxDays ?? 7;
  let gq = db.from("community_groups").select("chat_key,name").eq("tenant_id", tenantId).eq("category", "suporte").eq("monitored", true);
  if (opts.chatKeys?.length) gq = gq.in("chat_key", opts.chatKeys);
  const { data: groups } = await gq;
  const { data: partnersRaw } = await db.from("forum_partners").select("id,name,chat_keys,code_prefix").eq("tenant_id", tenantId);
  const partners = (partnersRaw ?? []) as Partner[];
  const out: GroupResult[] = [];

  for (const g of groups ?? []) {
    const groupName = (g.name as string) || "Grupo";
    try {
      const { data: conv } = await db.from("conversations").select("id").eq("tenant_id", tenantId).eq("chat_key", g.chat_key).eq("is_group", true).maybeSingle();
      if (!conv) continue;
      const { data: lastRun } = await db.from("forum_runs").select("last_message_at").eq("tenant_id", tenantId).eq("chat_key", g.chat_key).not("last_message_at", "is", null).order("last_message_at", { ascending: false }).limit(1).maybeSingle();
      const floor = new Date(Date.now() - maxDays * 86400000).toISOString();
      const since = lastRun?.last_message_at && lastRun.last_message_at > floor ? lastRun.last_message_at : floor;
      const { data: msgsRaw } = await db.from("messages").select("id,body,sender_name,sender_phone,from_me,sent_at,sent_by")
        .eq("tenant_id", tenantId).eq("conversation_id", conv.id).eq("internal_note", false).gt("sent_at", since).order("sent_at", { ascending: true }).limit(400);
      const msgs = ((msgsRaw ?? []) as Msg[]).filter((m) => (m.body ?? "").trim().length > 2);
      if (!msgs.length) continue;
      const partner = await partnerForGroup(db, tenantId, partners, g.chat_key, groupName);
      const lastAt = msgs[msgs.length - 1].sent_at;

      const { data: openRaw } = await db.from("forum_occurrences").select("code,description,occurrence_type,category")
        .eq("tenant_id", tenantId).eq("partner_id", partner.id).neq("origin", LEARNING).or("theme_status.is.null,theme_status.neq.Concluído").order("updated_at", { ascending: false }).limit(40);
      const open = (openRaw ?? []) as { code: string; description: string | null; occurrence_type: string | null; category: string | null }[];
      const examples = await learningExamples(db, tenantId, partner.id);
      const { system, prompt } = buildPrompt(cfg, partner.name, groupName, msgs, open, timezone, examples);
      const { text } = await generateCached({ userId: SYSTEM_USER, system, prompt, generationType: "forum_session", sourceType: "group", sourceId: `${tenantId}:${g.chat_key}` });
      const json = parseJson(text);

      // 1) códigos das ocorrências novas (para as evidências já nascerem ligadas)
      const news = (Array.isArray(json.new) ? json.new : []) as Record<string, unknown>[];
      const prefix = partner.code_prefix ?? partnerPrefix(partner.name);
      const codes = nextCodes(prefix, await allCodes(db, tenantId, "forum_occurrences", prefix), news.length);
      const keyToCode = new Map(news.map((n, i) => [String(n.key ?? i + 1), codes[i]]));
      const openCodes = new Set(open.map((o) => o.code));
      const resolveLink = (l: unknown) => { const s = String(l ?? ""); if (s.startsWith("NEW:")) return keyToCode.get(s.slice(4)) ?? null; return openCodes.has(s) ? s : null; };

      // 2) Evidências primeiro
      const evs = (Array.isArray(json.evidences) ? json.evidences : []) as Record<string, unknown>[];
      const evPrefix = `EV${prefix}`;
      const evCodes = nextCodes(evPrefix, await allCodes(db, tenantId, "forum_evidence", evPrefix), evs.length, 5);
      const evRows = evs.map((e, i) => {
        const m = msgs[Number(e.msg) - 1];
        if (!m) return null;
        const links = [...new Set((Array.isArray(e.links) ? e.links : []).map(resolveLink).filter(Boolean) as string[])];
        return {
          tenant_id: tenantId, code: evCodes[i], occurrence_codes: links, sent_at: m.sent_at, author: m.from_me ? "Equipe Azify" : m.sender_name ?? "Parceiro",
          role: pickFromList(e.role, cfg.lists.evidenceRoles) ?? (m.from_me ? "Resposta da equipe" : "Mensagem original"), excerpt: (m.body ?? "").slice(0, 4000),
          source: groupName, triage_status: links.length ? "Vinculada; validação humana pendente" : "Sem vínculo; revisar", partner_id: partner.id,
          message_id: m.id, conversation_id: conv.id, origin: "gabi",
        };
      }).filter(Boolean) as Record<string, unknown>[];
      let evidences = 0;
      if (evRows.length) {
        const { data: ins, error } = await db.from("forum_evidence").upsert(evRows as never, { onConflict: "tenant_id,message_id", ignoreDuplicates: true }).select("code,occurrence_codes,sent_at");
        if (error) throw new Error(error.message);
        evidences = ins?.length ?? 0;
      }

      // 3) Base tratada: ocorrências novas (só campos da Gabi)
      const firstByCode = new Map<string, string>();
      const refsByCode = new Map<string, string[]>();
      for (const e of evRows) for (const c of e.occurrence_codes as string[]) {
        if (!firstByCode.has(c) || String(e.sent_at) < firstByCode.get(c)!) firstByCode.set(c, String(e.sent_at));
        refsByCode.set(c, [...(refsByCode.get(c) ?? []), String(e.code)]);
      }
      const occRows = news.map((n, i) => {
        const code = codes[i];
        const first = msgs[Number(n.first_msg) - 1]?.sent_at ?? firstByCode.get(code) ?? msgs[0].sent_at;
        return {
          tenant_id: tenantId, code, partner_id: partner.id, partner_name: partner.name, ...sanitizeAiOccurrence(n, cfg.lists),
          first_report_at: first, evidence_refs: `${groupName} | evidências ${(refsByCode.get(code) ?? []).join(", ")}`,
          human_validation: "Pendente", origin: "gabi",
        };
      }).filter((r) => (r as Record<string, unknown>).description);
      if (occRows.length) {
        const { error } = await db.from("forum_occurrences").insert(occRows as never);
        if (error) throw new Error(error.message);
      }
      // 4) ocorrências existentes: novas evidências viram referência + sugestão da Gabi (status continua manual)
      const notes = new Map(((Array.isArray(json.notes) ? json.notes : []) as Record<string, unknown>[]).map((x) => [String(x.code), String(x.note ?? "").slice(0, 400)]));
      const touched = [...new Set(evRows.flatMap((e) => e.occurrence_codes as string[]).filter((c) => openCodes.has(c)))];
      for (const code of touched) {
        const { data: cur } = await db.from("forum_occurrences").select("evidence_refs,ai_notes").eq("tenant_id", tenantId).eq("code", code).single();
        const note = notes.get(code);
        await db.from("forum_occurrences").update({
          evidence_refs: [cur?.evidence_refs, `evidências ${(refsByCode.get(code) ?? []).join(", ")}`].filter(Boolean).join(" | ").slice(0, 4000),
          ai_notes: note ? [`${day}: ${note}`, cur?.ai_notes].filter(Boolean).join("\n").slice(0, 3000) : cur?.ai_notes ?? null,
          updated_at: new Date().toISOString(),
        }).eq("tenant_id", tenantId).eq("code", code);
      }
      await db.from("forum_runs").insert({ tenant_id: tenantId, day, chat_key: g.chat_key, group_name: groupName, partner_id: partner.id, messages: msgs.length, candidates: evs.length, evidences, occurrences_new: occRows.length, occurrences_linked: touched.length, status: "concluido", last_message_at: lastAt, trigger: opts.trigger ?? "agendado" });
      out.push({ group: groupName, partner: partner.name, messages: msgs.length, evidences, created: occRows.length, linked: touched.length, status: "concluido" });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      await db.from("forum_runs").insert({ tenant_id: tenantId, day, chat_key: g.chat_key, group_name: groupName, status: "falhou", error: msg, trigger: opts.trigger ?? "agendado" });
      out.push({ group: groupName, partner: "", messages: 0, evidences: 0, created: 0, linked: 0, status: "falhou", error: msg });
    }
  }
  return out;
}

/**
 * Uma tarefa por grupo de suporte monitorado (job forum_group), para cada execução do worker ser curta
 * e não segurar a fila de WhatsApp. `key` deixa a sessão idempotente (dia agendado ou pedido manual).
 */
export async function enqueueForumGroups(db: DB, tenantId: string, key: string, trigger: string) {
  const { data: groups } = await db.from("community_groups").select("chat_key").eq("tenant_id", tenantId).eq("category", "suporte").eq("monitored", true);
  const now = new Date().toISOString();
  const rows = (groups ?? []).map((g) => ({ tenant_id: tenantId, kind: "forum_group", exec_key: `${key}:${g.chat_key}`, run_at: now, payload: { chatKey: g.chat_key, trigger } }));
  if (rows.length) await db.from("jobs").upsert(rows, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true });
  return rows.length;
}

/** Agenda a sessão do dia (job forum:<data>) depois da hora configurada, nos dias configurados. */
export async function scheduleForumSessions(db: DB, tenants: { id: string; timezone: string | null; settings: unknown }[], now = new Date()) {
  const { forumDue } = await import("./forum-core");
  for (const t of tenants) {
    const cfg = cleanForumSettings(t.settings);
    if (!cfg.enabled) continue;
    const tz = t.timezone || "America/Sao_Paulo";
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
    const hour = Number(parts.find((p) => p.type === "hour")?.value);
    if (!forumDue(wd, hour, cfg)) continue;
    // só agenda para quem tem grupo de suporte monitorado
    const { count } = await db.from("community_groups").select("id", { count: "exact", head: true }).eq("tenant_id", t.id).eq("category", "suporte").eq("monitored", true);
    if (!count) continue;
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
    // marca do dia: só agenda os grupos uma vez
    const { data: mark } = await db.from("jobs").upsert({ tenant_id: t.id, kind: "forum_mark", exec_key: `forum:${day}`, run_at: now.toISOString(), status: "concluido" }, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true }).select("id");
    if (mark?.length) await enqueueForumGroups(db, t.id, `forum:${day}`, "agendado");
  }
}

/** Todas as ocorrências (em páginas de 1000). */
export async function allOccurrences(db: DB, tenantId: string, select = "*") {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db.from("forum_occurrences").select(select).eq("tenant_id", tenantId).neq("origin", LEARNING).order("code").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** Report executivo: números da base + temas relevantes + amostra de descrições → IA → estrutura saneada. */
export async function buildForumReport(tenantId: string, userId: string, period: { start: string | null; end: string | null }) {
  const db = await admin();
  const rows = (await allOccurrences(db, tenantId, "code,partner_name,recurring_theme,category,occurrence_type,theme_status,criticality,recurrence,product,first_report_at,relevant_theme,human_validation,description,root_cause,solution,next_action"))
    .filter((r) => (!period.start || String(r.first_report_at ?? "") >= period.start) && (!period.end || String(r.first_report_at ?? "") <= `${period.end}T23:59:59`));
  if (!rows.length) throw new Error("Nenhuma ocorrência no período para analisar");
  const stats = forumStats(rows as unknown as OccLite[]);
  const { data: themes } = await db.from("forum_themes").select("name,description,impact,probability,status,owner,next_step").eq("tenant_id", tenantId);
  const sample = [...rows].sort((a, b) => Number(b.criticality ?? 0) - Number(a.criticality ?? 0) || String(b.first_report_at ?? "").localeCompare(String(a.first_report_at ?? ""))).slice(0, 80)
    .map((r) => `${r.code} · ${r.partner_name} · ${r.occurrence_type ?? "-"} · ${r.recurring_theme ?? "-"} · crit ${r.criticality ?? "-"} · ${r.theme_status ?? "-"} · ${String(r.description ?? "").slice(0, 200)}${r.root_cause ? ` · causa: ${String(r.root_cause).slice(0, 120)}` : ""}`);
  const top = (xs: { name: string; n: number }[], k = 12) => xs.slice(0, k).map((x) => `${x.name}: ${x.n}`).join("; ");
  const system = [
    "Você é consultor de operações e experiência do cliente de uma empresa de infraestrutura financeira (BaaS / White Label).",
    "Transforme os insumos recebidos dos parceiros em inteligência operacional para a diretoria.",
    "Identifique problemas recorrentes, suas causas estruturais e oportunidades de melhoria em produto, processos, documentação e experiência do cliente, e defina um plano de ação para melhoria contínua e resolução de ocorrências.",
    "Baseie-se só nos dados enviados. Não invente números: use as contagens dadas. Português do Brasil, frases curtas, sem jargão.",
    "Responda APENAS com JSON válido:",
    '{"headline":"","summary":["…"],"recurring":[{"theme":"","occurrences":0,"partners":0,"reading":""}],"causes":[{"cause":"","themes":[""],"explanation":""}],' +
      '"opportunities":[{"front":"Produto|Processo|Documentação|Experiência do cliente","opportunity":"","impact":""}],' +
      '"actions":[{"action":"","front":"","area":"","priority":"Alta|Média|Baixa","deadline":"","indicator":""}],"risks":[""]}',
  ].join("\n");
  const prompt = [
    `Período: ${period.start ?? "início"} a ${period.end ?? "hoje"} · ${stats.total} ocorrências · ${stats.open} sem conclusão · ${stats.incidents} incidentes (${stats.incidentsTotal} totais) · ${stats.critical} com criticidade 4–5 · ${stats.validated} validadas`,
    `Temas recorrentes (ocorrências / parceiros): ${stats.themes.slice(0, 15).map((t) => `${t.name}: ${t.n} / ${t.partners}`).join("; ")}`,
    `Categorias: ${top(stats.categories)}`, `Tipos: ${top(stats.types)}`, `Produtos: ${top(stats.products)}`, `Status: ${top(stats.status)}`, `Parceiros: ${top(stats.partners, 20)}`,
    `Temas relevantes (matriz): ${(themes ?? []).map((t) => `${t.name} (impacto ${t.impact ?? "-"} × prob. ${t.probability ?? "-"}, ${t.status ?? "-"}, owner ${t.owner ?? "-"}): ${String(t.description ?? "").slice(0, 160)}`).join(" | ") || "nenhum"}`,
    "Amostra de ocorrências (mais críticas e recentes):", ...sample,
  ].join("\n");
  const { text } = await generateCached({ userId, system, prompt, generationType: "forum_report", sourceType: "tenant", sourceId: tenantId, skipCache: true });
  const content = cleanReport(parseJson(text));
  const title = `Report executivo · ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
  const { data, error } = await db.from("forum_reports").insert({ tenant_id: tenantId, title, period_start: period.start, period_end: period.end, content: content as never, stats: stats as never, created_by: userId }).select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id, title, content, stats };
}

/** Incidentes antigos sem paralisação: a Gabi sugere Parcial ou Total pela descrição (até 60 por vez). */
export async function reclassifyIncidents(tenantId: string, userId: string) {
  const db = await admin();
  const { data } = await db.from("forum_occurrences").select("id,code,description,evidence_refs").eq("tenant_id", tenantId).neq("origin", LEARNING).eq("needs_review", true).is("occurrence_type", null).limit(60);
  const rows = data ?? [];
  if (!rows.length) return { updated: 0, left: 0 };
  const system = "Classifique cada incidente de suporte de infraestrutura financeira como 'Incidente Total' (parceiro sem conseguir operar o produto, paralisação total) ou 'Incidente Parcial' (falha que afeta só parte: alguns clientes, uma funcionalidade, intermitência, homologação). Na dúvida, Parcial. Responda APENAS JSON: {\"items\":[{\"code\":\"\",\"type\":\"Incidente Parcial|Incidente Total\"}]}";
  const prompt = rows.map((r) => `${r.code}: ${String(r.description ?? "").slice(0, 400)}`).join("\n");
  const { text } = await generateCached({ userId, system, prompt, generationType: "forum_reclassify", sourceType: "tenant", sourceId: tenantId });
  const items = (parseJson(text).items ?? []) as { code: string; type: string }[];
  let updated = 0;
  for (const it of items) {
    const type = pickFromList(it.type, ["Incidente Parcial", "Incidente Total"]);
    if (!type || !rows.some((r) => r.code === it.code)) continue;
    const { error } = await db.from("forum_occurrences").update({ occurrence_type: type, needs_review: false, ai_notes: `Tipo sugerido pela Gabi (${type}) a partir da descrição; confirmar na validação.`, updated_at: new Date().toISOString() }).eq("tenant_id", tenantId).eq("code", it.code);
    if (!error) updated++;
  }
  const { count } = await db.from("forum_occurrences").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).neq("origin", LEARNING).eq("needs_review", true).is("occurrence_type", null);
  return { updated, left: count ?? 0 };
}

export const FORUM_FIELD_KEYS = OCC_FIELDS.map((f) => f.key);

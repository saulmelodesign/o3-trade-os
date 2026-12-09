// Fluxos de automação: entradas (gatilhos) → etapas (espera, e-mail, WhatsApp). Regras puras.
// Os e-mails usam o mesmo editor simples e o mesmo layout dos transacionais (SimpleEmail + renderSimpleEmail).
import type { SimpleEmail } from "./email-core";

// ---------- Entradas ----------
export type TriggerKey = "site_form" | "lead_created" | "deal_stage" | "deal_won" | "deal_lost" | "homologated" | "list_entered" | "pix_milestone" | "manual";
export type TriggerDef = { key: TriggerKey; label: string; area: string; detail: string; source: string; ready: boolean; param?: { kind: "text" | "number" | "list"; label: string; placeholder?: string } };
export const TRIGGERS: TriggerDef[] = [
  { key: "site_form", label: "Formulário do site enviado", area: "Captação", detail: "Novo envio válido, vinculado ao lead e à origem do formulário.", source: "Formulários do site", ready: true, param: { kind: "text", label: "Nome do formulário contém (vazio = qualquer um)", placeholder: "lp-o3-cambio" } },
  { key: "lead_created", label: "Lead criado", area: "Captação", detail: "Lead novo no CRM, por formulário, importação ou cadastro manual.", source: "CRM", ready: true },
  { key: "deal_stage", label: "Oportunidade entra em uma etapa", area: "Vendas", detail: "Mudança real de etapa do negócio com contato principal definido.", source: "Etapas do CRM", ready: true, param: { kind: "text", label: "Etapa", placeholder: "Proposta enviada" } },
  { key: "deal_won", label: "Oportunidade ganha", area: "Vendas", detail: "Negócio marcado como ganho no pipeline.", source: "Histórico de negócios", ready: true },
  { key: "deal_lost", label: "Oportunidade perdida", area: "Relacionamento", detail: "Data de perda registrada no histórico do negócio.", source: "Histórico de negócios", ready: true },
  { key: "homologated", label: "Cliente homologado", area: "Operações", detail: "Marco de homologação concluído no card de Operações.", source: "Operações", ready: true },
  { key: "list_entered", label: "Entrou em uma lista salva", area: "Marketing", detail: "Lead passa a atender as regras de uma lista de segmentação salva.", source: "Listas salvas (E-mail → Listas)", ready: true, param: { kind: "list", label: "Lista" } },
  { key: "pix_milestone", label: "Cliente alcança X Pix no mês", area: "Relacionamento", detail: "Transações Pix aprovadas no mês por cliente.", source: "Eventos de Pix · integração pendente", ready: false, param: { kind: "number", label: "Pix aprovados no mês", placeholder: "1000" } },
  { key: "manual", label: "Adicionado manualmente", area: "Geral", detail: "Alguém da equipe inclui o lead no fluxo pela ficha do lead.", source: "Ficha do lead", ready: true },
];
export const triggerDef = (k: string) => TRIGGERS.find((t) => t.key === k);
export type Entry = { trigger: TriggerKey; param?: string };

// ---------- Etapas ----------
export const WAIT_UNITS = ["minutos", "horas", "dias corridos", "dias úteis"] as const;
export type WaitUnit = (typeof WAIT_UNITS)[number];
export type WaitStep = { id: string; type: "wait"; amount: number; unit: WaitUnit };
export type EmailStep = { id: string; type: "email"; kind: "transacional" | "marketing"; subject: string; preheader: string; blocks: SimpleEmail };
export type WhatsAppStep = { id: string; type: "whatsapp"; text: string; buttons: string[] };
export type FlowStep = WaitStep | EmailStep | WhatsAppStep;
export type FlowStatus = "rascunho" | "em_revisao";
export type AutomationFlow = { id: string; modelKey: string | null; name: string; entries: Entry[]; steps: FlowStep[]; guard: string; exit: string; status: FlowStatus; updatedAt: string };

export const FLOW_LIMITS = { entries: 5, steps: 20, buttons: 3 } as const;
/** Variáveis aceitas nos fluxos: as do e-mail + o limite de Pix (preenchido pelo gatilho). */
export const FLOW_VARS = ["primeiro_nome", "nome", "empresa", "limite_pix"] as const;

export const newStepId = () => `s-${Math.random().toString(36).slice(2, 9)}`;
export const DEFAULT_FOOTER = "Você recebeu este e-mail por causa do seu relacionamento com a O3 Trade.";
export function blankStep(type: FlowStep["type"]): FlowStep {
  if (type === "wait") return { id: newStepId(), type, amount: 1, unit: "dias úteis" };
  if (type === "whatsapp") return { id: newStepId(), type, text: "Olá, {{primeiro_nome}}! ", buttons: [] };
  return { id: newStepId(), type, kind: "transacional", subject: "", preheader: "", blocks: { label: "O3 Trade", title: "", text: "Olá, {{primeiro_nome}}!\n\n", footer: DEFAULT_FOOTER } };
}

/** Destino é o espaço entre cards: 0 antes do primeiro, length após o último. */
export function moveFlowStep(steps: FlowStep[], id: string, destination: number): FlowStep[] {
  const source = steps.findIndex((step) => step.id === id);
  if (source < 0 || destination < 0 || destination > steps.length || source === destination || source + 1 === destination) return steps;
  const next = [...steps];
  const [item] = next.splice(source, 1);
  next.splice(destination > source ? destination - 1 : destination, 0, item);
  return next;
}

export function insertFlowStep(steps: FlowStep[], step: FlowStep, destination: number): FlowStep[] {
  if (steps.length >= FLOW_LIMITS.steps || destination < 0 || destination > steps.length) return steps;
  const next = [...steps];
  next.splice(destination, 0, step);
  return next;
}

// ---------- Modelos prontos ----------
export type AutomationModel = { key: string; name: string; area: string; description: string; entries: Entry[]; steps: Omit<FlowStep, "id">[]; guard: string; exit: string };
const email = (kind: EmailStep["kind"], subject: string, label: string, title: string, text: string, extra: Partial<SimpleEmail> = {}): Omit<EmailStep, "id"> => ({ type: "email", kind, subject, preheader: "", blocks: { label, title, text, footer: DEFAULT_FOOTER, ...extra } });
const wait = (amount: number, unit: WaitUnit): Omit<WaitStep, "id"> => ({ type: "wait", amount, unit });
const wa = (text: string, buttons: string[] = []): Omit<WhatsAppStep, "id"> => ({ type: "whatsapp", text, buttons });

export const AUTOMATION_MODELS: AutomationModel[] = [
  { key: "site", name: "Recebemos seu contato", area: "Captação", description: "Confirma o recebimento do formulário por e-mail e, se não houver resposta em 1 dia útil, chama no WhatsApp.",
    entries: [{ trigger: "site_form" }],
    steps: [
      email("transacional", "Recebemos sua mensagem, {{primeiro_nome}}", "Contato recebido", "Recebemos suas informações", "Olá, {{primeiro_nome}}!\n\nRecebemos suas informações. Um de nossos consultores vai analisar seu pedido e retornar o contato.\n\nSe quiser acrescentar algum detalhe, responda a este e-mail."),
      wait(1, "dias úteis"),
      wa("Olá, {{primeiro_nome}}! Aqui é da O3 Trade. Recebemos seu contato pelo site. Qual o melhor horário para conversarmos?", ["Agendar conversa", "Prefiro e-mail"]),
    ],
    guard: "E-mail ou WhatsApp válido; uma confirmação por envio do formulário; não duplicar o lead.", exit: "Lead responde, agenda reunião ou recebe atendimento humano." },
  { key: "proposal", name: "Retomar proposta enviada", area: "Vendas", description: "Três dias úteis depois da proposta, retoma por e-mail; dois dias depois, pelo WhatsApp.",
    entries: [{ trigger: "deal_stage", param: "Proposta enviada" }],
    steps: [
      wait(3, "dias úteis"),
      email("transacional", "Podemos conversar sobre a proposta, {{primeiro_nome}}?", "Proposta O3 Trade", "Conseguiu avaliar a proposta?", "Olá, {{primeiro_nome}}!\n\nPassando para saber se você conseguiu avaliar a proposta que enviamos para a {{empresa}}. Se houver alguma dúvida ou ajuste, podemos conversar."),
      wait(2, "dias úteis"),
      wa("Olá, {{primeiro_nome}}! Conseguiu ver a proposta da O3 Trade para a {{empresa}}? Posso tirar alguma dúvida?", ["Quero conversar", "Ainda avaliando"]),
    ],
    guard: "Só se a proposta ainda estiver nessa etapa, sem resposta, reunião ou contato recente do responsável.", exit: "Resposta, reunião, mudança de etapa, ganho ou perda." },
  { key: "lost", name: "Reconectar após perda", area: "Relacionamento", description: "Trinta dias depois da perda, retoma o contato com novidades (marketing, exige aceite).",
    entries: [{ trigger: "deal_lost" }],
    steps: [wait(30, "dias corridos"), email("marketing", "O que mudou desde nossa última conversa?", "Novidades O3 Trade", "Vamos retomar a conversa?", "Olá, {{primeiro_nome}}!\n\nHá algum tempo conversamos sobre os desafios da {{empresa}}. Se o contexto mudou, podemos retomar a conversa e mostrar novidades relevantes para você.")],
    guard: "Somente com autorização de marketing; respeitar descadastro, bloqueios, frequência e motivo da perda.", exit: "Negócio reaberto, nova oportunidade, resposta, descadastro ou bloqueio." },
  { key: "homolog", name: "Parabéns pela homologação", area: "Operações", description: "Comemora a homologação por e-mail e WhatsApp no mesmo dia.",
    entries: [{ trigger: "homologated" }],
    steps: [
      email("transacional", "Sua homologação foi concluída, {{primeiro_nome}}", "Operação O3 Trade", "Homologação concluída", "Olá, {{primeiro_nome}}!\n\nParabéns! A homologação da {{empresa}} foi concluída. Nossa equipe segue por perto para apoiar os próximos passos da operação."),
      wa("Parabéns, {{primeiro_nome}}! A homologação da {{empresa}} foi concluída. Estamos por perto para os próximos passos."),
    ],
    guard: "Só depois de confirmação da homologação, uma vez por marco, ao contato principal.", exit: "Etapa em revisão ou homologação revertida." },
  { key: "pix", name: "Marco de transações Pix", area: "Relacionamento", description: "Parabeniza o cliente quando atinge um volume de Pix no mês.",
    entries: [{ trigger: "pix_milestone", param: "1000" }],
    steps: [email("transacional", "Um marco para a {{empresa}}", "Marco O3 Trade", "Parabéns pelo marco", "Olá, {{primeiro_nome}}!\n\nParabéns! A {{empresa}} alcançou {{limite_pix}} transações Pix aprovadas neste mês. É um prazer acompanhar o crescimento da sua operação.")],
    guard: "Exige fonte confiável de transações; apenas Pix aprovados; uma mensagem por cliente, limiar e mês.", exit: "Sem evento validado ou contato sem e-mail." },
];

export function modelFlow(m: AutomationModel): AutomationFlow {
  return { id: `modelo-${m.key}`, modelKey: m.key, name: m.name, entries: m.entries.map((e) => ({ ...e })), steps: m.steps.map((s) => ({ ...JSON.parse(JSON.stringify(s)), id: newStepId() }) as FlowStep), guard: m.guard, exit: m.exit, status: "rascunho", updatedAt: "" };
}
export const blankFlow = (): AutomationFlow => ({ id: `fluxo-${Math.random().toString(36).slice(2, 10)}`, modelKey: null, name: "Novo fluxo", entries: [{ trigger: "manual" }], steps: [blankStep("email")], guard: "", exit: "", status: "rascunho", updatedAt: "" });

// ---------- Validação e limpeza ----------
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const URL_RE = /^https:\/\/[^\s"'<>]+$/;

/** Rascunhos antigos (uma entrada, espera e e-mail de texto) viram fluxos com etapas. */
function fromLegacy(o: Record<string, unknown>): AutomationFlow | null {
  if (typeof o.subject !== "string" || typeof o.body !== "string") return null;
  const map: Record<string, Entry> = { site: { trigger: "site_form" }, proposal: { trigger: "deal_stage", param: "Proposta enviada" }, lost: { trigger: "deal_lost" }, homolog: { trigger: "homologated" }, pix: { trigger: "pix_milestone", param: String(o.threshold ?? 1000) } };
  const unit = (WAIT_UNITS as readonly string[]).includes(String(o.unit)) ? (o.unit as WaitUnit) : "dias corridos";
  const steps: FlowStep[] = [];
  if (Number(o.delay) > 0) steps.push({ id: newStepId(), type: "wait", amount: Number(o.delay), unit });
  steps.push({ id: newStepId(), type: "email", kind: o.modelKey === "lost" ? "marketing" : "transacional", subject: o.subject.replaceAll("{{nome}}", "{{primeiro_nome}}"), preheader: "", blocks: { label: "O3 Trade", title: str(o.name, 120), text: o.body.replaceAll("{{nome}}", "{{primeiro_nome}}").replace(/\n*Equipe O3 Trade\s*$/, ""), footer: DEFAULT_FOOTER } });
  const m = AUTOMATION_MODELS.find((x) => x.key === o.modelKey);
  return { id: str(o.id, 80), modelKey: m?.key ?? null, name: str(o.name, 120), entries: [map[String(o.modelKey)] ?? { trigger: "manual" }], steps, guard: m?.guard ?? "", exit: m?.exit ?? "", status: o.status === "em_revisao" ? "em_revisao" : "rascunho", updatedAt: str(o.updatedAt, 40) };
}

export function cleanFlow(v: unknown): AutomationFlow | null {
  const o = (v ?? {}) as Record<string, unknown>;
  if (!Array.isArray(o.steps) && !Array.isArray(o.entries)) return fromLegacy(o);
  const id = str(o.id, 80).trim();
  if (!/^[a-z0-9-]{3,80}$/.test(id)) return null;
  const entries: Entry[] = [];
  for (const e of (Array.isArray(o.entries) ? o.entries : []).slice(0, FLOW_LIMITS.entries)) {
    const x = (e ?? {}) as Record<string, unknown>;
    const t = triggerDef(String(x.trigger));
    if (t) entries.push(t.param ? { trigger: t.key, param: str(x.param, 120).trim() } : { trigger: t.key });
  }
  const steps: FlowStep[] = [];
  for (const s of (Array.isArray(o.steps) ? o.steps : []).slice(0, FLOW_LIMITS.steps)) {
    const x = (s ?? {}) as Record<string, unknown>;
    const sid = /^[a-z0-9-]{3,40}$/.test(String(x.id)) ? String(x.id) : newStepId();
    if (x.type === "wait") {
      const amount = Math.round(Number(x.amount));
      steps.push({ id: sid, type: "wait", amount: Number.isFinite(amount) ? Math.min(365, Math.max(1, amount)) : 1, unit: (WAIT_UNITS as readonly string[]).includes(String(x.unit)) ? (x.unit as WaitUnit) : "dias corridos" });
    } else if (x.type === "email") {
      const b = (x.blocks ?? {}) as Record<string, unknown>;
      const blocks: SimpleEmail = {};
      for (const k of ["headerAlt", "label", "title", "help", "footer", "buttonLabel"] as const) if (b[k]) blocks[k] = str(b[k], 300);
      if (b.text) blocks.text = str(b.text, 8000);
      for (const k of ["headerImage", "buttonUrl"] as const) if (typeof b[k] === "string" && URL_RE.test(b[k] as string)) blocks[k] = str(b[k], 600);
      steps.push({ id: sid, type: "email", kind: x.kind === "marketing" ? "marketing" : "transacional", subject: str(x.subject, 250), preheader: str(x.preheader, 200), blocks });
    } else if (x.type === "whatsapp") {
      const buttons = (Array.isArray(x.buttons) ? x.buttons : []).map((b) => str(b, 20).trim()).filter(Boolean).slice(0, FLOW_LIMITS.buttons);
      steps.push({ id: sid, type: "whatsapp", text: str(x.text, 4000), buttons });
    }
  }
  return { id, modelKey: AUTOMATION_MODELS.some((m) => m.key === o.modelKey) ? String(o.modelKey) : null, name: str(o.name, 120).trim() || "Fluxo sem nome", entries, steps, guard: str(o.guard, 600), exit: str(o.exit, 600), status: o.status === "em_revisao" ? "em_revisao" : "rascunho", updatedAt: str(o.updatedAt, 40) };
}

/** O que impede mandar para revisão. Rascunho salva mesmo incompleto. */
export function flowProblems(f: AutomationFlow): string[] {
  const p: string[] = [];
  if (!f.entries.length) p.push("Adicione ao menos uma entrada.");
  for (const e of f.entries) {
    const t = triggerDef(e.trigger)!;
    if (!t.ready) p.push(`A entrada "${t.label}" depende de uma integração pendente.`);
    if (t.param && t.key !== "site_form" && !e.param?.trim()) p.push(`Preencha "${t.param.label}" na entrada "${t.label}".`);
  }
  const actions = f.steps.filter((s) => s.type !== "wait");
  if (!actions.length) p.push("Adicione ao menos uma etapa de e-mail ou WhatsApp.");
  f.steps.forEach((s, i) => {
    const n = `Etapa ${i + 1}`;
    if (s.type === "email") {
      if (!s.subject.trim()) p.push(`${n}: escreva o assunto do e-mail.`);
      if (!s.blocks.text?.trim()) p.push(`${n}: escreva o texto do e-mail.`);
      if (s.blocks.buttonLabel && !s.blocks.buttonUrl) p.push(`${n}: o botão precisa de um link https.`);
    }
    if (s.type === "whatsapp" && !s.text.trim()) p.push(`${n}: escreva a mensagem do WhatsApp.`);
  });
  if (f.steps.length && f.steps[f.steps.length - 1].type === "wait") p.push("O fluxo termina em uma espera: remova a última espera ou adicione uma mensagem depois dela.");
  return p;
}

export function stepSummary(s: FlowStep): string {
  if (s.type === "wait") return `Esperar ${s.amount} ${s.unit}`;
  if (s.type === "email") return s.subject.trim() || "E-mail sem assunto";
  return s.text.trim().split("\n")[0].slice(0, 80) || "Mensagem sem texto";
}
export function entryLabel(e: Entry): string {
  const t = triggerDef(e.trigger);
  if (!t) return e.trigger;
  return e.param?.trim() ? `${t.label}: ${t.key === "pix_milestone" ? `${e.param} Pix` : e.param}` : t.label;
}

/** Valores de exemplo para a prévia (o mesmo layout do transacional, com dados ilustrativos). */
export function sampleVars(f: AutomationFlow) {
  const pix = f.entries.find((e) => e.trigger === "pix_milestone")?.param || "1.000";
  return { nome: "Ana Souza", primeiro_nome: "Ana", empresa: "Empresa Exemplo", limite_pix: pix, link_descadastro: "#" };
}
/** Troca as variáveis do fluxo (inclui {{limite_pix}}, que não existe no e-mail comum). */
export function fillVars(t: string, vars: Record<string, string>): string {
  return t.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

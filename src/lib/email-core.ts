// Regras puras do e-mail de teste (Resend, modo teste). Sem segredos aqui.
export const EMAIL_TEST_FROM = "Azify <onboarding@resend.dev>";
/** Remetente padrão: domínio verificado no Resend. */
export const EMAIL_DEFAULT_FROM = "Azify <noreply@os.azify.com>";
export const EMAIL_MAX_PICKED = 200;
/** Lista escolhida à mão: 1 a 200 ids únicos no formato uuid. */
export function validPickedIds(v: unknown): string[] {
  const arr = Array.isArray(v) ? v.map(String) : [];
  const ids = [...new Set(arr.filter((x) => /^[0-9a-f-]{36}$/i.test(x)))];
  if (!ids.length) throw new Error("Escolha pelo menos um lead");
  if (ids.length > EMAIL_MAX_PICKED) throw new Error(`Máximo de ${EMAIL_MAX_PICKED} leads por envio`);
  return ids;
}
export const EMAIL_TEST_TO = "azifymarketing@gmail.com";
export const EMAIL_TEST_SUBJECT = "Azify · teste de conexão Resend";
export const EMAIL_TEST_TEXT = "Sua conexão de teste de e-mail da Azify foi configurada. Este envio é apenas de validação.";
export const EMAIL_TEST_HTML = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111"><h2 style="margin:0 0 12px">Azify</h2><p>${EMAIL_TEST_TEXT}</p></div>`;
export const EMAIL_ADMIN_ROLES: ("admin")[] = ["admin"];
export const EMAIL_MIN_INTERVAL_MS = 60_000;
export const EMAIL_MAX_PER_HOUR = 5;

/** Só o destinatário fixo é aceito, qualquer outro é recusado. */
export function assertAllowedRecipient(to: unknown): string {
  const v = String(to ?? "").trim().toLowerCase();
  if (v !== EMAIL_TEST_TO) throw new Error("Destinatário não permitido no modo teste");
  return v;
}

export function validAttemptKey(k: unknown): string {
  const v = String(k ?? "");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(v)) throw new Error("Tentativa inválida");
  return v;
}

/** Recebe horários (ms) dos envios recentes e diz se pode enviar agora. */
export function rateLimitError(recent: number[], now: number): string | null {
  const lastHour = recent.filter((t) => now - t < 3_600_000);
  if (lastHour.some((t) => now - t < EMAIL_MIN_INTERVAL_MS)) return "Aguarde 1 minuto entre testes";
  if (lastHour.length >= EMAIL_MAX_PER_HOUR) return `Limite de ${EMAIL_MAX_PER_HOUR} testes por hora atingido`;
  return null;
}

// ================= E-mail nativo =================
export type EmailKind = "marketing" | "transacional";
export type Pref = { channel: string; purpose: string; status: string };

/** Quem pode receber. Marketing exige aceite explícito; transacional só exige endereço não bloqueado. */
export function emailEligibility(o: { kind: EmailKind; email: string | null; prefs: Pref[]; suppressed: string | null; contactOptedOut?: boolean; basis?: LegalBasis }): { ok: true } | { ok: false; reason: string } {
  if (!o.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) return { ok: false, reason: "sem e-mail válido" };
  if (o.suppressed === "devolucao") return { ok: false, reason: "e-mail devolvido" };
  if (o.suppressed === "reclamacao") return { ok: false, reason: "reclamou de spam" };
  if (o.kind === "transacional") return { ok: true };
  if (o.suppressed) return { ok: false, reason: "descadastrado" };
  if (o.contactOptedOut) return { ok: false, reason: "descadastrado" };
  const p = o.prefs.find((x) => x.channel === "email" && x.purpose === "marketing");
  // legítimo interesse / contrato cobrem quem não tem registro; recusa e descadastro sempre valem
  if (!p) return o.basis && o.basis !== "consent" ? { ok: true } : { ok: false, reason: "sem aceite de marketing" };
  if (p.status !== "opt_in") return { ok: false, reason: "recusou marketing" };
  return { ok: true };
}

/** Transacional não pode carregar promoção para contornar supressão. */
const PROMO = /\b(promo[cç][aã]o|desconto|oferta|cupom|black ?friday|compre j[aá]|imperd[ií]vel)\b/i;
export function transactionalPromoError(subject: string, text: string): string | null {
  return PROMO.test(`${subject} ${text}`) ? "E-mail de operação não pode conter promoção. Use uma campanha de marketing." : null;
}

export const EMAIL_VARS = ["nome", "primeiro_nome", "empresa", "link_descadastro"] as const;
export function renderVars(tpl: string, vars: Partial<Record<(typeof EMAIL_VARS)[number], string>>, escape = true): string {
  return tpl.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => {
    if (!(EMAIL_VARS as readonly string[]).includes(k)) return "";
    const v = vars[k as keyof typeof vars] ?? "";
    return escape ? escapeHtml(v) : v;
  });
}
export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Remove scripts, iframes, formulários, handlers on* e URLs javascript:. */
export function sanitizeEmailHtml(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|iframe|object|embed|form|input|button|textarea|select|meta|link|base)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*("|')\s*(javascript|data|vbscript):[^"']*\2/gi, '$1="#"')
    .slice(0, 200_000);
}

export type SimpleEmail = { headerImage?: string; headerAlt?: string; label?: string; title?: string; text?: string; buttonLabel?: string; buttonUrl?: string; help?: string; footer?: string };
export const EMAIL_ORIGIN = "https://os.azify.com";
export const EMAIL_LOGO_PATH = "/__l5e/assets-v1/7e0f6808-1c5d-46a4-a591-0e80f3ab10f6/azify_logo_white.png";
export const SOCIAL_LINKS = [
  { label: "Instagram", url: "https://www.instagram.com/azifyglobal" },
  { label: "LinkedIn", url: "https://www.linkedin.com/company/azifyglobal" },
  { label: "YouTube", url: "https://www.youtube.com/@azifyglobal" },
  { label: "X", url: "https://x.com/azifyglobal" },
  { label: "Site", url: "https://azify.com/" },
] as const;
const F = "Arial,Helvetica,sans-serif";
const GAP = '<tr><td style="height:12px;font-size:1px;line-height:12px">&nbsp;</td></tr>';
/** Marca usada nos e-mails (Configurações → Marca). Campos vazios usam o padrão Azify. */
export type EmailBrand = { companyName: string; logoUrl: string; primaryColor: string; darkColor: string; accentColor: string; siteUrl: string; signature: string; tagline: string; social: { label: string; url: string }[] };
export const DEFAULT_BRAND: EmailBrand = {
  companyName: "Azify", logoUrl: EMAIL_ORIGIN + EMAIL_LOGO_PATH, primaryColor: "#2859eb", darkColor: "#10214a", accentColor: "#eaf0ff",
  siteUrl: "https://azify.com/", signature: "Equipe Azify", tagline: "Uma empresa do grupo Azimut", social: SOCIAL_LINKS.map((l) => ({ ...l })),
};
const HEX = /^#[0-9a-f]{6}$/i;
const httpsUrl = (v: unknown, max = 500) => (typeof v === "string" && /^https:\/\/[^\s"'<>]+$/i.test(v.trim()) ? v.trim().slice(0, max) : "");
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Normaliza a marca salva: cores só em #RRGGBB, links só https, textos curtos. Inválido → padrão. */
export function cleanBrand(v: unknown): EmailBrand {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const color = (k: "primaryColor" | "darkColor" | "accentColor") => (typeof o[k] === "string" && HEX.test(o[k] as string) ? (o[k] as string).toLowerCase() : DEFAULT_BRAND[k]);
  const social = Array.isArray(o.social) ? (o.social as Record<string, unknown>[]).map((x) => ({ label: txt(x?.label, 30), url: httpsUrl(x?.url) })).filter((x) => x.label && x.url).slice(0, 6) : DEFAULT_BRAND.social;
  return {
    companyName: txt(o.companyName, 80) || DEFAULT_BRAND.companyName, logoUrl: httpsUrl(o.logoUrl) || DEFAULT_BRAND.logoUrl,
    primaryColor: color("primaryColor"), darkColor: color("darkColor"), accentColor: color("accentColor"),
    siteUrl: httpsUrl(o.siteUrl) || DEFAULT_BRAND.siteUrl, signature: txt(o.signature, 80) || DEFAULT_BRAND.signature,
    tagline: typeof o.tagline === "string" ? txt(o.tagline, 120) : DEFAULT_BRAND.tagline, social,
  };
}
/** Contraste WCAG entre duas cores #RRGGBB (para avisar texto branco ilegível no botão/cabeçalho). */
export function contrastRatio(a: string, b: string): number {
  const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

/** Layout "Comunicado": cabeçalho na cor da marca com logo, card de texto, ajuda, assinatura e rodapé com redes. */
export function renderSimpleEmail(b: SimpleEmail, preheader = "", opts: { logoUrl?: string; brand?: EmailBrand } = {}): string {
  const br = opts.brand ?? DEFAULT_BRAND;
  const logo = opts.logoUrl ?? br.logoUrl;
  const name = escapeHtml(br.companyName), site = escapeHtml(br.siteUrl), P = br.primaryColor, D = br.darkColor, A = br.accentColor;
  const img = b.headerImage && /^https:\/\//i.test(b.headerImage) ? `<tr><td style="padding:0 0 12px"><img src="${escapeHtml(b.headerImage)}" alt="${escapeHtml(b.headerAlt ?? "")}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:20px"></td></tr>` : "";
  const btn = b.buttonLabel && b.buttonUrl && /^https:\/\//i.test(b.buttonUrl) ? `<p style="margin:24px 0 4px"><a href="${escapeHtml(b.buttonUrl)}" style="background:${P};color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:12px;font:700 14px/1 ${F};display:inline-block">${escapeHtml(b.buttonLabel)}</a></p>` : "";
  const paras = (b.text ?? "").split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p style="margin:0 0 18px;font:14px/1.85 ${F};color:#263958">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  const help = b.help || "Responda a este e-mail para falar com a nossa equipe. Estamos por aqui para ajudar com os próximos passos.";
  const social = br.social.map((l) => `<a href="${escapeHtml(l.url)}" style="font:12px/1.5 ${F};color:#d7e5ff;text-decoration:underline;margin:0 7px">${escapeHtml(l.label)}</a>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;width:100%;background:#f4f6fc"><div style="display:none;font-size:1px;color:#f4f6fc;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f6fc"><tr><td align="center" style="padding:20px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">`
    + `<tr><td bgcolor="${P}" style="padding:30px 32px 28px;border-radius:22px"><div style="margin:0 0 24px"><a href="${site}" target="_blank" style="display:inline-block"><img src="${escapeHtml(logo)}" alt="${name}" width="111" height="33" style="display:block;border:0;width:111px;height:auto"></a></div><div style="font:700 10px/1.5 ${F};letter-spacing:1.6px;color:#d5e2ff;margin-bottom:10px">${escapeHtml((b.label || `Comunicado ${br.companyName}`).toUpperCase())}</div>${b.title ? `<h1 style="margin:0;font:700 25px/1.4 ${F};letter-spacing:-.6px;color:#ffffff">${escapeHtml(b.title)}</h1>` : ""}</td></tr>${GAP}${img}`
    + `<tr><td bgcolor="#ffffff" style="padding:32px;border-radius:20px">${paras}${btn}</td></tr>${GAP}`
    + `<tr><td bgcolor="${A}" style="padding:28px 32px;border-radius:20px"><h2 style="margin:0 0 12px;font:700 16px/1.5 ${F};color:#183c8e">Precisa de ajuda?</h2><p style="margin:0;font:14px/1.85 ${F};color:#263958">${escapeHtml(help)}</p></td></tr>${GAP}`
    + `<tr><td bgcolor="#ffffff" style="padding:26px 32px;border-radius:20px"><p style="margin:0;font:14px/1.9 ${F};color:#263958">Abraços,<br><strong>${escapeHtml(br.signature)}</strong></p></td></tr>${GAP}`
    + `<tr><td align="center" bgcolor="${D}" style="padding:30px 22px;border-radius:22px"><a href="${site}" target="_blank" style="display:inline-block"><img src="${escapeHtml(logo)}" alt="${name}" width="96" style="display:inline-block;border:0;width:96px;height:auto"></a>${br.tagline ? `<p style="font:12px/1.8 ${F};color:#c4d4f2;margin:14px 0 16px">${escapeHtml(br.tagline)}</p>` : `<div style="height:14px"></div>`}<div>${social}</div>${b.footer ? `<p style="font:11px/1.7 ${F};color:#8fa3c9;margin:16px 0 0">${escapeHtml(b.footer)}</p>` : ""}</td></tr>`
    + `</table></td></tr></table></body></html>`;
}

/** Pedido de aceite: no máximo um a cada 30 dias; nunca para quem descadastrou ou já aceitou. */
export const OPTIN_COOLDOWN_DAYS = 30;
export function optinRequestBlock(o: { email: string | null; prefStatus: string | null; suppressed: string | null; lastRequestAt: string | null; now?: number }): string | null {
  if (!o.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) return "sem e-mail válido";
  if (o.suppressed) return "descadastrado ou bloqueado";
  if (o.prefStatus === "opt_out") return "recusou marketing";
  if (o.prefStatus === "opt_in") return "já aceitou";
  if (o.lastRequestAt && (o.now ?? Date.now()) - new Date(o.lastRequestAt).getTime() < OPTIN_COOLDOWN_DAYS * 86400000) return "pedido enviado há menos de 30 dias";
  return null;
}
export function htmlToText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n").trim();
}

/** Assinatura svix do webhook Resend: HMAC-SHA256 de "id.timestamp.body" com a chave whsec_ (base64). */
export async function verifySvix(secret: string, h: { id: string | null; timestamp: string | null; signature: string | null }, body: string, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!secret || !h.id || !h.timestamp || !h.signature) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${h.id}.${h.timestamp}.${body}`)));
  const expected = btoa(String.fromCharCode(...sig));
  return h.signature.split(" ").some((part) => { const [v, s] = part.split(","); return v === "v1" && s === expected; });
}

/** Mapeia o evento do Resend para status do envio e supressão. */
export function mapResendEvent(type: string): { status: string | null; suppress: "devolucao" | "reclamacao" | null } {
  switch (type) {
    case "email.delivered": return { status: "entregue", suppress: null };
    case "email.bounced": return { status: "devolvido", suppress: "devolucao" };
    case "email.complained": return { status: "reclamacao", suppress: "reclamacao" };
    case "email.failed": return { status: "falhou", suppress: null };
    default: return { status: null, suppress: null };
  }
}
const STATUS_RANK: Record<string, number> = { rascunho: 0, pendente: 1, enviando: 2, aceito: 3, falhou: 3, entregue: 4, devolvido: 5, reclamacao: 6 };
export type CampaignRecipientRow = { campaign_id: string | null; status: string; opened_at?: string | null; clicked_at?: string | null; unsubscribed_at?: string | null };
export type CampaignMetrics = { recipients: number; sent: number; opened: number; clicked: number; bounced: number; spam: number; unsubscribed: number; skipped: number };
const NOT_SENT = new Set(["rascunho", "suprimido", "bloqueado", "cancelado"]);
/** Métricas por campanha: destinatários = público final; taxas usam só os que saíram para o provedor. */
export function campaignMetrics(rows: CampaignRecipientRow[]): Record<string, CampaignMetrics> {
  const out: Record<string, CampaignMetrics> = {};
  for (const r of rows) {
    if (!r.campaign_id || r.status === "rascunho") continue;
    const m = (out[r.campaign_id] ??= { recipients: 0, sent: 0, opened: 0, clicked: 0, bounced: 0, spam: 0, unsubscribed: 0, skipped: 0 });
    m.recipients++;
    if (NOT_SENT.has(r.status)) { m.skipped++; continue; }
    if (["aceito", "entregue", "devolvido", "reclamacao"].includes(r.status)) m.sent++;
    // um clique prova que o e-mail foi aberto, mesmo com imagens bloqueadas
    if (r.opened_at || r.clicked_at) m.opened++;
    if (r.clicked_at) m.clicked++;
    if (r.status === "devolvido") m.bounced++;
    if (r.status === "reclamacao") m.spam++;
    if (r.unsubscribed_at) m.unsubscribed++;
  }
  return out;
}
export function pct(n: number, d: number) { return d ? `${Math.round((n / d) * 1000) / 10}%` : "—"; }

/** Status nunca regride (ex.: "entregue" não volta para "aceito"). */
export function nextEmailStatus(current: string, incoming: string) {
  return (STATUS_RANK[incoming] ?? 0) > (STATUS_RANK[current] ?? 0) ? incoming : current;
}

/** Envio real só com domínio verificado; sem isso, só o destinatário de teste. */
export function sendBlockReason(o: { domainVerified: boolean; to: string }): string | null {
  if (o.domainVerified) return null;
  if (o.to.toLowerCase() === EMAIL_TEST_TO) return null;
  return "Domínio de envio ainda não verificado no Resend — envio a clientes bloqueado";
}

export type LeadSignal = { kind: "reuniao" | "material" | "inscricao" | "ticket" | "proposta" | "retomada"; at: string; label: string; ref?: string };
/** Sugestões determinísticas com motivo e origem; nunca disparam sozinhas. */
export function suggestEmails(signals: LeadSignal[], now = Date.now()) {
  const out: { purpose: string; kind: EmailKind; reason: string; source: string; ref?: string }[] = [];
  for (const s of signals) {
    const ageDays = (now - new Date(s.at).getTime()) / 86400000;
    if (s.kind === "reuniao") out.push({ purpose: "reuniao_confirmada", kind: "transacional", reason: `Reunião ${s.label}`, source: "Agenda", ref: s.ref });
    if (s.kind === "material") out.push({ purpose: "material_solicitado", kind: "transacional", reason: `Pediu o material “${s.label}”`, source: "Landing page", ref: s.ref });
    if (s.kind === "inscricao") out.push({ purpose: "inscricao_recebida", kind: "transacional", reason: `Inscrição em “${s.label}”`, source: "Landing page", ref: s.ref });
    if (s.kind === "ticket") out.push({ purpose: "ticket_atualizado", kind: "transacional", reason: `Ticket “${s.label}”`, source: "Suporte", ref: s.ref });
    if (s.kind === "proposta" && ageDays >= 3) out.push({ purpose: "acompanhamento_proposta", kind: "marketing", reason: `Oportunidade “${s.label}” em proposta há ${Math.floor(ageDays)} dias`, source: "CRM", ref: s.ref });
    if (s.kind === "retomada" && ageDays >= 30) out.push({ purpose: "retomada_interesse", kind: "marketing", reason: `Sem contato há ${Math.floor(ageDays)} dias`, source: "CRM", ref: s.ref });
  }
  return out.slice(0, 6);
}

export const TRANSACTIONAL_PRESETS: { purpose: string; name: string; subject: string; title: string; text: string; buttonLabel?: string }[] = [
  { purpose: "acesso_plataforma", name: "Acesso à plataforma", subject: "Seu acesso ao Azify OS", title: "Seu acesso ao Azify OS", text: "Esta é uma mensagem sobre o seu acesso ao Azify OS.", buttonLabel: "Acessar Azify OS" },
  { purpose: "pedido_aceite", name: "Pedido de aceite de e-mails", subject: "Podemos te mandar novidades da Azify?", title: "Quer receber nossas novidades?", text: "Olá, {{primeiro_nome}}.\n\nQueremos te enviar conteúdos, convites e novidades da Azify por e-mail. Só mandamos se você autorizar, e dá para sair quando quiser.\n\nSe topar, é só clicar no botão abaixo. Se não, ignore este e-mail: não enviaremos marketing." },
  { purpose: "inscricao_recebida", name: "Inscrição recebida", subject: "Recebemos sua inscrição", title: "Inscrição recebida", text: "Olá, {{primeiro_nome}}.\n\nRecebemos sua inscrição. Avisaremos assim que ela for confirmada." },
  { purpose: "inscricao_aprovada", name: "Inscrição aprovada", subject: "Sua inscrição foi confirmada", title: "Inscrição confirmada", text: "Olá, {{primeiro_nome}}.\n\nSua inscrição está confirmada. Até lá!" },
  { purpose: "material_solicitado", name: "Material solicitado", subject: "Seu material", title: "Aqui está o material que você pediu", text: "Olá, {{primeiro_nome}}.\n\nObrigado pelo interesse. Use o botão abaixo para acessar o material." },
  { purpose: "reuniao_confirmada", name: "Reunião confirmada", subject: "Reunião confirmada", title: "Sua reunião está confirmada", text: "Olá, {{primeiro_nome}}.\n\nSua reunião com a {{empresa}} está confirmada. Use o botão para adicionar à agenda." },
  { purpose: "reuniao_remarcada", name: "Reunião remarcada", subject: "Reunião remarcada", title: "Sua reunião mudou de horário", text: "Olá, {{primeiro_nome}}.\n\nSua reunião foi remarcada. Atualize sua agenda pelo botão abaixo." },
  { purpose: "reuniao_cancelada", name: "Reunião cancelada", subject: "Reunião cancelada", title: "Reunião cancelada", text: "Olá, {{primeiro_nome}}.\n\nSua reunião foi cancelada. Se quiser remarcar, responda este e-mail." },
  { purpose: "lembrete", name: "Lembrete", subject: "Lembrete da sua reunião", title: "Lembrete", text: "Olá, {{primeiro_nome}}.\n\nPassando para lembrar da sua reunião." },
  { purpose: "ticket_atualizado", name: "Atualização de ticket", subject: "Atualização do seu atendimento", title: "Seu atendimento foi atualizado", text: "Olá, {{primeiro_nome}}.\n\nHá uma atualização no seu atendimento." },
  { purpose: "ticket_resolvido", name: "Ticket resolvido", subject: "Atendimento resolvido", title: "Seu atendimento foi resolvido", text: "Olá, {{primeiro_nome}}.\n\nMarcamos seu atendimento como resolvido. Se algo continuar, é só responder." },
];

// ---------- Entregabilidade: autenticação do domínio ----------
export type DnsCheck = { key: "spf" | "dkim" | "dmarc" | "bounce"; label: string; state: "ok" | "warn" | "fail"; detail: string; fix?: string };
/** Avalia autenticação de envio legada ou Forge, DKIM e DMARC a partir dos registros consultados. */
export function evaluateEmailDns(domain: string, r: { rootTxt: string[]; sendTxt: string[]; sendMx: string[]; sendCname?: string[]; rsendCname?: string[]; dkimTxt: string[]; dmarcTxt: string[] }): DnsCheck[] {
  const d = domain.toLowerCase();
  const out: DnsCheck[] = [];
  const spfRoot = r.rootTxt.filter((t) => /^v=spf1\b/i.test(t));
  const spfSend = r.sendTxt.filter((t) => /^v=spf1\b/i.test(t));
  const forgeSend = (r.sendCname ?? []).some((t) => /(?:^|\.)forge\.rmta\.net\.?$/i.test(t));
  const forgeReturn = (r.rsendCname ?? []).some((t) => /(?:^|\.)forge\.rmta\.net\.?$/i.test(t));
  if (spfRoot.length > 1) out.push({ key: "spf", label: "SPF", state: "fail", detail: `${d} tem ${spfRoot.length} registros SPF; só pode haver um`, fix: "Junte todos os include: em um único registro TXT v=spf1 … ~all" });
  else if (forgeSend) out.push({ key: "spf", label: "Envio (Forge)", state: "ok", detail: `send.${d} aponta para o Resend Forge` });
  else if (spfSend.some((t) => /include:amazonses\.com/i.test(t))) out.push({ key: "spf", label: "SPF", state: "ok", detail: `send.${d} autoriza o Resend` });
  else out.push({ key: "spf", label: "SPF", state: "fail", detail: `send.${d} sem SPF do Resend`, fix: `TXT em send.${d}: v=spf1 include:amazonses.com ~all (copie o valor exato do painel do Resend → Domains)` });
  if (forgeSend && forgeReturn) out.push({ key: "bounce", label: "Retorno (Forge)", state: "ok", detail: `rsend.${d} aponta para o Resend Forge` });
  else if (forgeSend) out.push({ key: "bounce", label: "Retorno (Forge)", state: "fail", detail: `rsend.${d} não aponta para o Resend Forge`, fix: `Configure o CNAME rsend.${d} com o valor exato do painel do Resend → Domains` });
  else if (r.sendMx.some((m) => /amazonses\.com/i.test(m))) out.push({ key: "bounce", label: "Retorno (MX)", state: "ok", detail: `send.${d} recebe as devoluções` });
  else out.push({ key: "bounce", label: "Retorno (MX)", state: "fail", detail: `send.${d} sem MX do Resend`, fix: `MX em send.${d} apontando para feedback-smtp.<região>.amazonses.com (valor no painel do Resend)` });
  if (r.dkimTxt.some((t) => /^p=|;\s*p=|k=rsa/i.test(t))) out.push({ key: "dkim", label: "DKIM", state: "ok", detail: "Assinatura do Resend publicada" });
  else out.push({ key: "dkim", label: "DKIM", state: "fail", detail: `resend._domainkey.${d} não encontrado`, fix: `TXT em resend._domainkey.${d} com a chave mostrada no painel do Resend` });
  const dmarc = r.dmarcTxt.find((t) => /^v=DMARC1/i.test(t));
  if (!dmarc) out.push({ key: "dmarc", label: "DMARC", state: "fail", detail: "Sem política DMARC: Gmail e Yahoo exigem para quem envia em volume", fix: `TXT em _dmarc.${d}: v=DMARC1; p=none; rua=mailto:dmarc@${d} (depois de 2–4 semanas sem falhas, suba para p=quarantine)` });
  else {
    const p = dmarc.match(/;\s*p=(\w+)/i)?.[1]?.toLowerCase();
    out.push(p === "none"
      ? { key: "dmarc", label: "DMARC", state: "warn", detail: "DMARC em p=none: monitora, mas não protege a marca", fix: "Quando os relatórios mostrarem só envios legítimos, mude para p=quarantine" }
      : { key: "dmarc", label: "DMARC", state: "ok", detail: `Política p=${p ?? "?"}` });
  }
  return out;
}
/** Domínio do remetente ("Nome <x@dominio>" ou "x@dominio"). */
export function senderDomain(from: string | null | undefined): string | null {
  const m = (from ?? "").match(/@([a-z0-9.-]+\.[a-z]{2,})>?\s*$/i);
  return m ? m[1].toLowerCase() : null;
}
/** Cabeçalhos por envio: id único evita o Gmail agrupar e-mails diferentes no mesmo fio;
 * descadastro em um clique só no marketing (transacional não pode ser "descadastrado"). */
export function deliverabilityHeaders(kind: string, rowId: string, unsubUrl: string): Record<string, string> {
  const h: Record<string, string> = { "X-Entity-Ref-ID": rowId };
  if (kind === "marketing") { h["List-Unsubscribe"] = `<${unsubUrl}>`; h["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"; }
  return h;
}


// ---------- Campanhas: destinatários por listas de segmentação ----------
export type LegalBasis = "consent" | "legitimate_interest" | "contract";
export const LEGAL_BASES: { value: LegalBasis; label: string; help: string }[] = [
  { value: "consent", label: "Consentimento", help: "Só recebe quem aceitou receber e-mails de marketing." },
  { value: "legitimate_interest", label: "Legítimo interesse", help: "Relacionamento existente com a empresa. Quem recusou ou se descadastrou continua fora." },
  { value: "contract", label: "Execução de contrato", help: "Comunicação ligada a um contrato vigente, como clientes. Quem recusou ou se descadastrou continua fora." },
];
/** Lista de segmentação: "lifecycle:mql", "source:Site", "segment:Varejo". */
export type ListRef = string;
export type CampaignAudience = { mode?: "lists" | "all" | "pick"; include?: ListRef[]; exclude?: ListRef[]; contactIds?: string[]; basis?: LegalBasis; lifecycle?: string; companyId?: string };
export type AudienceContact = { id: string; lifecycle: string | null; source: string | null; segment: string | null; saved?: string[] };
export function contactInList(c: AudienceContact, ref: ListRef): boolean {
  const i = ref.indexOf(":");
  const kind = ref.slice(0, i), value = ref.slice(i + 1).toLowerCase();
  if (kind === "saved") return !!c.saved?.includes(value); // lista salva: membros calculados no servidor
  const v = (kind === "lifecycle" ? c.lifecycle : kind === "source" ? c.source : kind === "segment" ? c.segment : null)?.toLowerCase();
  return !!v && v === value;
}
/** Normaliza campanhas antigas ({lifecycle} ou {contactIds}) para o modelo de listas. */
export function normalizeAudience(a: CampaignAudience | null | undefined): Required<Pick<CampaignAudience, "mode" | "include" | "exclude" | "basis">> & { contactIds: string[] } {
  const x = a ?? {};
  const mode = x.mode ?? (x.contactIds?.length ? "pick" : x.include?.length || x.lifecycle ? "lists" : "all");
  const include = x.include ?? (x.lifecycle ? [`lifecycle:${x.lifecycle}`] : []);
  return { mode, include, exclude: x.exclude ?? [], basis: x.basis ?? "consent", contactIds: x.contactIds ?? [] };
}
/** Toda a base, ou quem está em ao menos uma lista incluída; exclusões sempre vencem. */
export function filterAudience<T extends AudienceContact>(all: T[], a: CampaignAudience): T[] {
  const n = normalizeAudience(a);
  let base: T[];
  if (n.mode === "pick") { const ids = new Set(n.contactIds); base = all.filter((c) => ids.has(c.id)); }
  else if (n.mode === "all") base = all;
  else base = n.include.length ? all.filter((c) => n.include.some((r) => contactInList(c, r))) : [];
  return n.exclude.length ? base.filter((c) => !n.exclude.some((r) => contactInList(c, r))) : base;
}

// ---------- Criar com IA ----------
/** Lê a resposta da IA (JSON, às vezes dentro de ```json) e devolve só campos do editor simples. */
export function parseAiEmail(raw: string): { subject: string; preheader: string; blocks: SimpleEmail } | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(m[0]); } catch { return null; }
  const t = (k: string, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
  const subject = t("subject", 200), text = t("text", 6000);
  if (!subject || !text) return null;
  return { subject, preheader: t("preheader", 200), blocks: { label: t("label", 60), title: t("title", 200), text, buttonLabel: t("buttonLabel", 60) } };
}

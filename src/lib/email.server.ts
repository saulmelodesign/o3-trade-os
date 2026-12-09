// Motor de e-mail nativo (Resend via gateway). Só servidor.
import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import {
  EMAIL_DEFAULT_FROM, EMAIL_ORIGIN, EMAIL_TEST_FROM, TRANSACTIONAL_PRESETS, emailEligibility, htmlToText, renderSimpleEmail, renderVars, sanitizeEmailHtml,
  sendBlockReason, transactionalPromoError, cleanBrand, deliverabilityHeaders, evaluateEmailDns, senderDomain, type EmailBrand, type EmailKind, type SimpleEmail,
} from "./email-core";

const GATEWAY = "https://connector-gateway.lovable.dev/resend";
export function appOrigin() {
  // Links no mesmo domínio do remetente (o3trade.com): link para *.lovable.app em e-mail de acesso é sinal clássico de spam.
  return process.env["PUBLIC_APP_URL"] || EMAIL_ORIGIN;
}
function keys() {
  const lovable = process.env["LOVABLE_API_KEY"], resend = process.env["RESEND_API_KEY"];
  return lovable && resend ? { lovable, resend } : null;
}
async function gw(path: string, init: RequestInit = {}) {
  const k = keys();
  if (!k) throw new Error("Conexão Resend não configurada no servidor");
  return fetch(`${GATEWAY}${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${k.lovable}`, "X-Connection-Api-Key": k.resend, ...(init.headers ?? {}) } });
}

type EmailSettings = { from?: string; sendConfirmedFrom?: string; replyTo?: string };
export async function tenantEmailSettings(tenantId: string): Promise<EmailSettings> {
  const { data } = await db.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
  const e = ((data?.settings as { email?: EmailSettings } | null)?.email ?? {}) as EmailSettings;
  return { ...e, from: e.from || EMAIL_DEFAULT_FROM };
}

export type SenderState = "verified" | "unverified" | "no_permission" | "error";
/**
 * Estado do remetente. A conexão Resend com "Sending access" não pode listar domínios (403):
 * isso vira "no_permission" — nunca "domínio não verificado". Nesse caso o remetente só é
 * liberado depois de um envio de teste aceito pelo Resend com esse mesmo endereço (confirmedFrom).
 */
export async function domainStatus(from: string | undefined, confirmedFrom?: string): Promise<{ verified: boolean; state: SenderState; detail: string }> {
  if (!from) return { verified: false, state: "unverified", detail: "Remetente não configurado" };
  const domain = from.match(/@([^>\s]+)>?$/)?.[1]?.toLowerCase();
  if (!domain) return { verified: false, state: "unverified", detail: "Remetente inválido" };
  if (domain === "resend.dev") return { verified: false, state: "unverified", detail: "resend.dev só entrega para o dono da conta" };
  const confirmed = !!confirmedFrom && confirmedFrom.trim().toLowerCase() === from.trim().toLowerCase();
  try {
    const r = await gw("/domains");
    if (r.status === 401 || r.status === 403) {
      return confirmed
        ? { verified: true, state: "verified", detail: `Envio por ${domain} confirmado por teste aceito pelo Resend (a conexão não tem permissão para consultar domínios)` }
        : { verified: false, state: "no_permission", detail: "Sem permissão para consultar a verificação: a conexão Resend só envia. Use \"Testar remetente\" para confirmar" };
    }
    if (!r.ok) {
      let msg = ""; try { const j = await r.json() as { message?: string }; msg = j.message ?? ""; } catch { /* sem corpo */ }
      return { verified: confirmed, state: confirmed ? "verified" : "error", detail: `Consulta de domínios falhou (${r.status})${msg ? `: ${msg}` : ""}` };
    }
    const j = (await r.json()) as { data?: { name: string; status: string; capabilities?: { sending?: string } }[] };
    const d = (j.data ?? []).find((x) => x.name.toLowerCase() === domain);
    if (!d) return { verified: false, state: "unverified", detail: `Domínio ${domain} não está nesta conta Resend` };
    // Só o envio importa: recebimento (MX) pendente deixa o status geral "partially_verified".
    const sendOk = d.status === "verified" || d.status === "partially_verified" || d.capabilities?.sending === "enabled";
    return { verified: sendOk, state: sendOk ? "verified" : "unverified", detail: sendOk ? `Envio por ${domain} verificado${d.status !== "verified" ? " (recebimento pendente, não afeta envio)" : ""}` : `Domínio ${domain}: ${d.status}` };
  } catch {
    return { verified: confirmed, state: confirmed ? "verified" : "error", detail: "Falha ao consultar o Resend" };
  }
}

export async function contactEmail(tenantId: string, contactId: string) {
  const { data } = await db.from("contact_identities").select("normalized_value").eq("tenant_id", tenantId).eq("contact_id", contactId).eq("channel", "email").limit(1);
  return data?.[0]?.normalized_value ?? null;
}
export async function eligibilityFor(tenantId: string, contactId: string | null, email: string | null, kind: EmailKind) {
  const [prefs, sup, ct] = await Promise.all([
    contactId ? db.from("contact_preferences").select("channel,purpose,status").eq("tenant_id", tenantId).eq("contact_id", contactId) : Promise.resolve({ data: [] }),
    email ? db.from("email_suppressions").select("reason").eq("tenant_id", tenantId).eq("email", email.toLowerCase()).maybeSingle() : Promise.resolve({ data: null }),
    contactId ? db.from("contacts").select("opted_out_at").eq("id", contactId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return emailEligibility({ kind, email, prefs: (prefs.data ?? []) as { channel: string; purpose: string; status: string }[], suppressed: (sup.data as { reason: string } | null)?.reason ?? null, contactOptedOut: kind === "marketing" && !!(ct.data as { opted_out_at: string | null } | null)?.opted_out_at });
}

/** Marca da empresa para os e-mails (Configurações → Marca); sem configuração, padrão O3 Trade. */
export async function tenantBrand(tenantId: string): Promise<EmailBrand> {
  const { data } = await db.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
  return cleanBrand((data?.settings as { brand?: unknown } | null)?.brand);
}

export type RenderInput = { mode: "simple" | "html"; subject: string; preheader?: string | null; blocks?: SimpleEmail | null; html?: string | null };
export function renderEmail(v: RenderInput, vars: { nome?: string; empresa?: string }, brand?: EmailBrand) {
  const first = (vars.nome ?? "").split(/\s+/)[0] ?? "";
  const base = v.mode === "html" ? sanitizeEmailHtml(v.html ?? "") : renderSimpleEmail(v.blocks ?? {}, v.preheader ?? "", { brand });
  const html = renderVars(base, { nome: vars.nome ?? "", primeiro_nome: first, empresa: vars.empresa ?? "" }, true);
  return { subject: renderVars(v.subject, { nome: vars.nome ?? "", primeiro_nome: first, empresa: vars.empresa ?? "" }, false), html };
}

/** Modelo de operação por finalidade (instalado ou preset). */
export async function transactionalTemplate(tenantId: string, purpose: string): Promise<RenderInput | null> {
  const { data: t } = await db.from("email_templates").select("id,current_version").eq("tenant_id", tenantId).eq("purpose", purpose).maybeSingle();
  if (t?.current_version) {
    const { data: v } = await db.from("email_template_versions").select("mode,subject,preheader,blocks,html").eq("template_id", t.id).eq("version", t.current_version).maybeSingle();
    if (v) return v as RenderInput;
  }
  const p = TRANSACTIONAL_PRESETS.find((x) => x.purpose === purpose);
  return p ? { mode: "simple", subject: p.subject, blocks: { title: p.title, text: p.text, footer: "Você recebeu este e-mail por causa de uma ação sua conosco." } } : null;
}

/** Regras determinísticas acionam modelos aprovados; idempotente por chave. */
export async function enqueueTransactional(o: { tenantId: string; contactId: string; purpose: string; idempotencyKey: string; related?: Record<string, unknown>; button?: { label: string; url: string } }) {
  const tpl = await transactionalTemplate(o.tenantId, o.purpose);
  if (!tpl) return { ok: false as const, reason: "sem modelo" };
  const email = await contactEmail(o.tenantId, o.contactId);
  const { data: c } = await db.from("contacts").select("name,company:companies(name)").eq("id", o.contactId).maybeSingle();
  const withBtn = o.button && tpl.mode === "simple" ? { ...tpl, blocks: { ...(tpl.blocks ?? {}), buttonLabel: o.button.label, buttonUrl: o.button.url } } : tpl;
  const r = renderEmail(withBtn, { nome: c?.name ?? "", empresa: (c?.company as { name: string } | null)?.name ?? "" }, await tenantBrand(o.tenantId));
  const elig = await eligibilityFor(o.tenantId, o.contactId, email, "transacional");
  const promo = transactionalPromoError(r.subject, htmlToText(r.html));
  const { error } = await db.from("email_recipients").insert({
    tenant_id: o.tenantId, kind: "transacional", purpose: o.purpose, contact_id: o.contactId, email: email ?? "sem-email",
    status: !elig.ok || promo ? "suprimido" : "pendente", reason: !elig.ok ? elig.reason : promo,
    idempotency_key: o.idempotencyKey, subject: r.subject, html: r.html, text_body: htmlToText(r.html), related: (o.related ?? {}) as never,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  return { ok: true as const };
}

type Row = { id: string; tenant_id: string; kind: string; contact_id: string | null; email: string; subject: string | null; html: string | null; text_body: string | null; idempotency_key: string; unsubscribe_token: string; attempts: number };

/** Processa a fila: re-checa elegibilidade e domínio na hora do envio. */
export async function processEmailQueue(limit = 20, onlyIds?: string[]) {
  const now = new Date().toISOString();
  let q = db.from("email_recipients").select("id").eq("status", "pendente").lte("run_at", now).limit(limit);
  if (onlyIds?.length) q = q.in("id", onlyIds);
  const { data: ids } = await q;
  const results: { id: string; status: string }[] = [];
  const domainCache = new Map<string, { from: string; verified: boolean; replyTo?: string }>();
  for (const { id } of ids ?? []) {
    // reivindica com lease (evita envio duplo entre execuções concorrentes)
    const { data: claimed } = await db.from("email_recipients").update({ status: "enviando", lease_until: new Date(Date.now() + 120_000).toISOString(), updated_at: now })
      .eq("id", id).eq("status", "pendente").select("id,tenant_id,kind,contact_id,email,subject,html,text_body,idempotency_key,unsubscribe_token,attempts").maybeSingle();
    if (!claimed) continue;
    const row = claimed as Row;
    const finish = async (patch: Record<string, unknown>) => { await db.from("email_recipients").update({ ...(patch as object), lease_until: null, updated_at: new Date().toISOString() }).eq("id", row.id); results.push({ id: row.id, status: String(patch.status) }); };
    const elig = await eligibilityFor(row.tenant_id, row.contact_id, row.email, row.kind as EmailKind);
    if (!elig.ok) { await finish({ status: "suprimido", reason: elig.reason }); continue; }
    if (!domainCache.has(row.tenant_id)) {
      const s = await tenantEmailSettings(row.tenant_id);
      const d = await domainStatus(s.from, s.sendConfirmedFrom);
      domainCache.set(row.tenant_id, { from: d.verified && s.from ? s.from : EMAIL_TEST_FROM, verified: d.verified, replyTo: d.verified ? s.replyTo : undefined });
    }
    const dom = domainCache.get(row.tenant_id)!;
    const block = sendBlockReason({ domainVerified: dom.verified, to: row.email });
    if (block) { await finish({ status: "bloqueado", reason: block }); continue; }
    const unsub = `${appOrigin()}/api/public/email/unsubscribe/${row.unsubscribe_token}`;
    const html = (row.html ?? "").replace(/\{\{\s*link_descadastro\s*\}\}/g, unsub) + (row.kind === "marketing" ? `<p style="font-family:Arial,sans-serif;font-size:12px;color:#7a88a0;text-align:center"><a href="${unsub}" style="color:#7a88a0">Não quero mais receber estes e-mails</a></p>` : "");
    try {
      const res = await gw("/emails", {
        method: "POST",
        headers: { "Idempotency-Key": `${row.tenant_id}:${row.idempotency_key}`.slice(0, 256) }, /* chave do Resend é global: prefixo da empresa evita colisão */
        body: JSON.stringify({
          from: dom.from, to: [row.email], subject: row.subject ?? "", html, text: (row.text_body ?? "") + (row.kind === "marketing" ? `\n\nDescadastrar: ${unsub}` : ""),
          // resposta vai para uma caixa real (noreply derruba engajamento e reputação)
          ...(dom.replyTo ? { reply_to: dom.replyTo } : {}),
          headers: deliverabilityHeaders(row.kind, row.id, unsub),
          tags: [{ name: "tipo", value: row.kind === "marketing" ? "marketing" : "transacional" }],
        }),
      });
      const body = await res.text();
      if (res.ok) {
        const pid = (JSON.parse(body) as { id?: string }).id;
        await finish(pid ? { status: "aceito", provider_id: pid, attempts: row.attempts + 1, reason: null } : { status: "falhou", reason: "Resend não retornou ID", attempts: row.attempts + 1 });
      } else if (res.status === 429 || res.status >= 500) {
        const attempts = row.attempts + 1;
        await finish(attempts >= 5 ? { status: "falhou", reason: `Resend ${res.status}`, attempts } : { status: "pendente", attempts, run_at: new Date(Date.now() + 2 ** attempts * 60_000).toISOString(), reason: `tentativa ${attempts}: Resend ${res.status}` });
      } else {
        let msg = body.slice(0, 200);
        try { const j = JSON.parse(body); msg = j.message || msg; } catch { /* texto */ }
        await finish({ status: "falhou", reason: `Resend ${res.status}: ${msg}`, attempts: row.attempts + 1 });
      }
    } catch {
      // timeout após possível aceite: a chave de idempotência evita duplicar no retry
      const attempts = row.attempts + 1;
      await finish({ status: attempts >= 5 ? "falhou" : "pendente", attempts, run_at: new Date(Date.now() + 2 ** attempts * 60_000).toISOString(), reason: "falha de rede — tentando de novo com a mesma chave" });
    }
  }
  // libera leases vencidos
  await db.from("email_recipients").update({ status: "pendente" }).eq("status", "enviando").lt("lease_until", new Date(Date.now() - 60_000).toISOString());
  return results;
}

/** Campanhas agendadas cujo horário chegou passam a enviar; concluídas quando não há pendentes. */
export async function promoteScheduledCampaigns() {
  const now = new Date().toISOString();
  await db.from("email_campaigns").update({ status: "enviando", updated_at: now }).eq("status", "agendada").lte("scheduled_at", now);
  const { data: sending } = await db.from("email_campaigns").select("id").eq("status", "enviando").limit(50);
  for (const c of sending ?? []) {
    const { count } = await db.from("email_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).in("status", ["pendente", "enviando", "rascunho"]); // resto do A/B (rascunho) segura a campanha aberta
    if (!count) await db.from("email_campaigns").update({ status: "concluida", updated_at: now }).eq("id", c.id);
  }
}

/** E-mail de acesso no visual do modelo "Acesso à plataforma" (Transacionais); credenciais entram só na hora do envio. */
export async function accountEmailHtml(tenantId: string, subject: string, message: string) {
  const tpl = await transactionalTemplate(tenantId, "acesso_plataforma").catch(() => null);
  if (!tpl || tpl.mode !== "simple") { const { renderAccountEmail } = await import('./account-email-template'); return renderAccountEmail(subject, message); }
  const url = message.match(/https:\/\/[^\s]+/)?.[0];
  const details = (url ? message.replace(/\n?.*https:\/\/[^\s]+.*$/m, "") : message).trim();
  const b = tpl.blocks ?? {};
  const blocks = { ...b, title: subject, text: [b.text?.trim(), details].filter(Boolean).join("\n\n"), ...(url ? { buttonLabel: b.buttonLabel || "Acessar O3 Trade OS", buttonUrl: url } : {}) };
  return renderEmail({ ...tpl, blocks }, {}, await tenantBrand(tenantId)).html;
}

/** O remetente próprio (Resend) está pronto para e-mails de acesso? Sem ele, cadastro e senha saem pelo e-mail provisório do Lovable (Auth). */
export async function accountEmailReady(tenantId: string) {
  if (!keys()) return false;
  const settings = await tenantEmailSettings(tenantId);
  return (await domainStatus(settings.from, settings.sendConfirmedFrom)).verified;
}

/** Account credentials are sent directly; never saved in campaign queues or returned to the browser. */
export async function sendAccountEmail(tenantId: string, to: string, subject: string, message: string) {
  const settings = await tenantEmailSettings(tenantId);
  const state = await domainStatus(settings.from, settings.sendConfirmedFrom);
  if (!state.verified) throw new Error(state.detail);
  const html = await accountEmailHtml(tenantId, subject, message);
  const response = await gw('/emails', {method:'POST', body:JSON.stringify({from:settings.from,to:[to],subject,text:message,html,...(settings.replyTo?{reply_to:settings.replyTo}:{})})});
  if (!response.ok) throw new Error('O provedor não aceitou o e-mail de acesso ('+response.status+'). Confira o remetente em Configurações.');
  return {emailSent:true};
}

/** Consulta a autenticação do domínio por DNS sobre HTTPS (sem dependência do Resend). */
async function dnsQuery(name: string, type: "TXT" | "MX" | "CNAME"): Promise<string[]> {
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const j = (await r.json()) as { Answer?: { type: number; data: string }[] };
    // TXT longos vêm em pedaços entre aspas: "v=DKIM1; " "p=MIG..."
    const code = type === "TXT" ? 16 : type === "MX" ? 15 : 5;
    return (j.Answer ?? []).filter((a) => a.type === code).map((a) => a.data.replace(/"\s*"/g, "").replace(/^"|"$/g, "").trim());
  } catch { return []; }
}
export async function domainHealth(from: string | undefined) {
  const domain = senderDomain(from);
  if (!domain) return { domain: null, checks: [] };
  const [rootTxt, sendTxt, sendMx, sendCname, rsendCname, dkimTxt, dmarcTxt] = await Promise.all([
    dnsQuery(domain, "TXT"), dnsQuery(`send.${domain}`, "TXT"), dnsQuery(`send.${domain}`, "MX"), dnsQuery(`send.${domain}`, "CNAME"), dnsQuery(`rsend.${domain}`, "CNAME"), dnsQuery(`resend._domainkey.${domain}`, "TXT"), dnsQuery(`_dmarc.${domain}`, "TXT"),
  ]);
  // DMARC pode estar só no domínio principal (ex.: remetente em o3trade.com herda de o3trade.com)
  const parent = domain.split(".").slice(-2).join(".");
  const dmarc = dmarcTxt.length || parent === domain ? dmarcTxt : await dnsQuery(`_dmarc.${parent}`, "TXT");
  return { domain, checks: evaluateEmailDns(domain, { rootTxt, sendTxt, sendMx, sendCname, rsendCname, dkimTxt, dmarcTxt: dmarc }) };
}


/** Decide o teste A/B: compara aberturas (ou cliques) de A e B e libera o resto da lista com o assunto vencedor. */
export async function decideAbTest(tenantId: string, campaignId: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { abWinner, cleanAb } = await import("./engagement-core");
  const { data: c } = await db.from("email_campaigns").select("id,status,audience").eq("tenant_id", tenantId).eq("id", campaignId).maybeSingle();
  if (!c || c.status === "cancelada") return { skipped: true };
  const aud = (c.audience ?? {}) as Record<string, unknown> & { ab?: Record<string, unknown> };
  const cfg = cleanAb(aud.ab);
  if (!cfg || aud.ab?.winner) return { skipped: true };
  const { data: rows } = await db.from("email_recipients").select("status,opened_at,clicked_at,related").eq("tenant_id", tenantId).eq("campaign_id", campaignId).in("related->>ab", ["A", "B"]);
  const stat = (v: string) => {
    const rs = (rows ?? []).filter((r) => (r.related as { ab?: string } | null)?.ab === v && !["suprimido", "falhou", "cancelado", "bloqueado"].includes(r.status));
    return { sent: rs.length, opened: rs.filter((r) => r.opened_at || r.clicked_at).length, clicked: rs.filter((r) => r.clicked_at).length };
  };
  const A = stat("A"), B = stat("B");
  const w = abWinner(A, B, cfg.metric);
  const patch: Record<string, unknown> = { status: "pendente", run_at: new Date().toISOString(), related: { ab: "rest", winner: w.winner } };
  if (w.winner === "B") patch.subject = cfg.subjectB;
  await db.from("email_recipients").update(patch as never).eq("tenant_id", tenantId).eq("campaign_id", campaignId).eq("status", "rascunho").eq("related->>ab", "rest");
  await db.from("email_campaigns").update({ audience: { ...aud, ab: { ...aud.ab, winner: w.winner, reason: w.reason, rateA: w.rateA, rateB: w.rateB, statsA: A, statsB: B, decidedAt: new Date().toISOString() } } as never, updated_at: new Date().toISOString() }).eq("id", campaignId);
  return { winner: w.winner, reason: w.reason };
}
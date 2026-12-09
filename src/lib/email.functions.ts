import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  EMAIL_ADMIN_ROLES, validPickedIds, EMAIL_TEST_FROM, EMAIL_TEST_HTML, EMAIL_TEST_SUBJECT, EMAIL_TEST_TEXT, EMAIL_TEST_TO,
  assertAllowedRecipient, rateLimitError, validAttemptKey,
} from "./email-core";

const UUID = /^[0-9a-f-]{36}$/i;

export const lastEmailTests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: String(i?.tenantId ?? "") }))
  .handler(async ({ data, context }) => {
    if (!UUID.test(data.tenantId)) throw new Error("Empresa inválida");
    const { data: rows } = await context.supabase.from("email_test_sends")
      .select("id,status,provider_id,error,created_at").eq("tenant_id", data.tenantId)
      .order("created_at", { ascending: false }).limit(5);
    return { from: EMAIL_TEST_FROM, to: EMAIL_TEST_TO, configured: !!process.env["RESEND_API_KEY"], rows: rows ?? [] };
  });

// O cliente envia apenas empresa + chave da tentativa. from/to/cc/bcc são fixos no servidor.
export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; attemptKey: string; to?: string }) => ({
    tenantId: String(i?.tenantId ?? ""),
    attemptKey: validAttemptKey(i?.attemptKey),
    to: assertAllowedRecipient(i?.to ?? EMAIL_TEST_TO),
  }))
  .handler(async ({ data, context }) => {
    if (!UUID.test(data.tenantId)) throw new Error("Empresa inválida");
    const { data: ok, error: roleErr } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: EMAIL_ADMIN_ROLES });
    if (roleErr || !ok) throw new Error("Apenas administradores podem enviar o teste");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const existing = await supabaseAdmin.from("email_test_sends").select("status,provider_id,error,created_at")
      .eq("tenant_id", data.tenantId).eq("attempt_key", data.attemptKey).maybeSingle();
    if (existing.data) return { ...existing.data, duplicate: true };

    const { data: recent } = await supabaseAdmin.from("email_test_sends").select("created_at")
      .eq("tenant_id", data.tenantId).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    const limit = rateLimitError((recent ?? []).map((r) => new Date(r.created_at).getTime()), Date.now());
    if (limit) throw new Error(limit);

    const ins = await supabaseAdmin.from("email_test_sends").insert({
      tenant_id: data.tenantId, user_id: context.userId, attempt_key: data.attemptKey, recipient: data.to,
    }).select("id,created_at").single();
    if (ins.error) {
      if (ins.error.code === "23505") throw new Error("Esta tentativa já foi registrada");
      throw new Error("Não foi possível registrar o teste");
    }

    const finish = async (patch: { status: string; provider_id?: string; error?: string }) => {
      await supabaseAdmin.from("email_test_sends").update(patch).eq("id", ins.data.id);
      return { ...patch, created_at: ins.data.created_at, duplicate: false };
    };

    const lovableKey = process.env["LOVABLE_API_KEY"];
    const resendKey = process.env["RESEND_API_KEY"];
    if (!lovableKey || !resendKey) return finish({ status: "error", error: "Conexão Resend não configurada no servidor" });

    try {
      const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${lovableKey}`,
          "X-Connection-Api-Key": resendKey,
          "Idempotency-Key": `o3-test-${data.tenantId}-${data.attemptKey}`,
        },
        body: JSON.stringify({ from: EMAIL_TEST_FROM, to: [EMAIL_TEST_TO], subject: EMAIL_TEST_SUBJECT, html: EMAIL_TEST_HTML, text: EMAIL_TEST_TEXT }),
      });
      const body = await res.text();
      if (!res.ok) {
        let msg = body.slice(0, 300);
        try { const j = JSON.parse(body); msg = j.message || j.error || msg; } catch { /* texto */ }
        console.error(`Resend teste recusado [${res.status}]`);
        return finish({ status: "error", error: `Resend recusou (${res.status}): ${msg}` });
      }
      const id = (JSON.parse(body) as { id?: string }).id;
      if (!id) return finish({ status: "error", error: "Resend não retornou ID do envio" });
      return finish({ status: "accepted", provider_id: id });
    } catch {
      return finish({ status: "error", error: "Falha de rede ao falar com o Resend" });
    }
  });

// ================= E-mail nativo: modelos, campanhas, lead =================
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { abSplit, cleanAb } from "./engagement-core";
import { TRANSACTIONAL_PRESETS, htmlToText, sanitizeEmailHtml, suggestEmails, transactionalPromoError, filterAudience, normalizeAudience, parseAiEmail, type CampaignAudience, type LeadSignal, type SimpleEmail } from "./email-core";

type DB = SupabaseClient<Database>;
const str = (v: unknown, n = 500) => (typeof v === "string" ? v.trim().slice(0, n) : "");
async function access(sb: DB, tenantId: string, manage = false) {
  if (!UUID.test(tenantId)) throw new Error("Empresa inválida");
  const { data: m } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!m) throw new Error("Sem acesso a esta empresa");
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenantId });
  if (seller) throw new Error("Sem acesso ao e-mail");
  if (manage) {
    const { data: ok } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!ok) throw new Error("Somente administradores e gestores");
  }
}
function cleanBlocks(b: unknown): SimpleEmail {
  const o = (b ?? {}) as Record<string, unknown>;
  const url = (v: unknown) => { const s = str(v, 500); return /^https:\/\//i.test(s) ? s : ""; };
  return { headerImage: url(o.headerImage), headerAlt: str(o.headerAlt, 200), title: str(o.title, 200), text: str(o.text, 6000), buttonLabel: str(o.buttonLabel, 60), buttonUrl: url(o.buttonUrl), footer: str(o.footer, 500), label: str(o.label, 60), help: str(o.help, 500) };
}

export const emailOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    // modelos de operação (inclui o e-mail de acesso) aparecem já salvos para quem pode editar
    const { data: canManage } = await sb.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] });
    if (canManage) await installMissingPresets(sb, data.tenantId, context.userId).catch(() => 0);
    const [tpls, vers, camps, recs, sup] = await Promise.all([
      sb.from("email_templates").select("id,name,kind,purpose,current_version,updated_at").eq("tenant_id", data.tenantId).eq("archived", false).order("updated_at", { ascending: false }),
      sb.from("email_template_versions").select("template_id,version,mode,subject,preheader,blocks,html,created_at").eq("tenant_id", data.tenantId).order("version", { ascending: false }).limit(500),
      sb.from("email_campaigns").select("id,name,template_id,template_version,status,scheduled_at,confirmed_at,created_at,audience").eq("tenant_id", data.tenantId).order("created_at", { ascending: false }).limit(50),
      sb.from("email_recipients").select("id,campaign_id,kind,purpose,email,status,reason,created_at,contact:contacts(id,name)").eq("tenant_id", data.tenantId).neq("status", "rascunho").order("created_at", { ascending: false }).limit(100),
      sb.from("email_suppressions").select("reason").eq("tenant_id", data.tenantId),
    ]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: counts } = await supabaseAdmin.from("email_recipients").select("campaign_id,status,opened_at,clicked_at,unsubscribed_at").eq("tenant_id", data.tenantId).not("campaign_id", "is", null).limit(20000);
    const byCamp: Record<string, Record<string, number>> = {};
    for (const r of counts ?? []) { const c = (byCamp[r.campaign_id!] ??= {}); c[r.status] = (c[r.status] ?? 0) + 1; }
    const { campaignMetrics } = await import("./email-core");
    const metrics = campaignMetrics(counts ?? []);
    const { tenantEmailSettings, domainStatus, appOrigin } = await import("./email.server");
    const settings = await tenantEmailSettings(data.tenantId);
    const dom = await domainStatus(settings.from, settings.sendConfirmedFrom);
    const supCount: Record<string, number> = {};
    for (const s of sup.data ?? []) supCount[s.reason] = (supCount[s.reason] ?? 0) + 1;
    return {
      templates: (tpls.data ?? []).map((t) => ({ ...t, versions: (vers.data ?? []).filter((v) => v.template_id === t.id) })),
      campaigns: (camps.data ?? []).map((c) => ({ ...c, counts: byCamp[c.id] ?? {}, metrics: metrics[c.id] ?? null })),
      recipients: recs.data ?? [],
      suppressions: supCount,
      sender: { replyTo: settings.replyTo ?? null, from: settings.from ?? null, verified: dom.verified, state: dom.state, detail: dom.detail, configured: !!process.env["RESEND_API_KEY"], webhook: !!process.env["RESEND_WEBHOOK_SECRET"], webhookUrl: `${appOrigin()}/api/public/email/webhook` },
    };
  });

export const saveEmailSender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; from: string; replyTo?: string }) => ({ tenantId: str(i?.tenantId, 64), from: str(i?.from, 200), replyTo: str(i?.replyTo, 200) }))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin"] });
    if (!ok) throw new Error("Somente administradores");
    if (data.from && !/^[^<>]{1,80}<[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+>$|^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.from)) throw new Error("Use o formato Nome <email@dominio.com>");
    if (data.replyTo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.replyTo)) throw new Error("Responder para: informe um e-mail válido");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("tenants").select("settings").eq("id", data.tenantId).single();
    const prev = ((t?.settings as Record<string, unknown>) ?? {}) as { email?: { sendConfirmedFrom?: string } };
    // Salvar não depende da consulta de domínios (a conexão pode ter só permissão de envio).
    const settings = { ...prev, email: { from: data.from || undefined, sendConfirmedFrom: prev.email?.sendConfirmedFrom, replyTo: data.replyTo || undefined } };
    const { error } = await supabaseAdmin.from("tenants").update({ settings }).eq("id", data.tenantId);
    if (error) throw new Error("Não foi possível salvar o remetente");
    const { domainStatus } = await import("./email.server");
    const st = await domainStatus(data.from, prev.email?.sendConfirmedFrom);
    return { ...st, detail: `Remetente salvo. ${st.detail}` };
  });

/** Teste explícito do remetente salvo: envia só para o destinatário de teste; aceito → libera o remetente. */
export const testEmailSender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin"] });
    if (!ok) throw new Error("Somente administradores");
    const lovableKey = process.env["LOVABLE_API_KEY"]; const resendKey = process.env["RESEND_API_KEY"];
    if (!lovableKey || !resendKey) throw new Error("Conexão Resend não configurada no servidor");
    const { tenantEmailSettings } = await import("./email.server");
    const s = await tenantEmailSettings(data.tenantId);
    const from = s.from!;
    const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
      body: JSON.stringify({ from, to: [EMAIL_TEST_TO], subject: "O3 Trade OS · teste do remetente", html: `<p>Teste do remetente <b>${from.replace(/[<>&]/g, "")}</b> enviado pelo O3 Trade OS.</p>`, text: `Teste do remetente ${from} enviado pelo O3 Trade OS.` }),
    });
    const body = await res.text();
    if (!res.ok) {
      let msg = body.slice(0, 300); try { const j = JSON.parse(body); msg = j.message || j.error || msg; } catch { /* texto */ }
      console.error(`Resend teste do remetente recusado [${res.status}]`);
      throw new Error(`Envio de teste recusado pelo Resend (${res.status}): ${msg}`);
    }
    const id = (JSON.parse(body) as { id?: string }).id;
    if (!id) throw new Error("Resend não retornou ID do envio");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("tenants").select("settings").eq("id", data.tenantId).single();
    const prev = ((t?.settings as Record<string, unknown>) ?? {}) as { email?: Record<string, unknown> };
    await supabaseAdmin.from("tenants").update({ settings: { ...prev, email: { ...(prev.email ?? {}), from, sendConfirmedFrom: from } } }).eq("id", data.tenantId);
    return { id, detail: `Aceito pelo Resend para ${EMAIL_TEST_TO} (entrega ainda não confirmada). Remetente liberado.` };
  });

export const saveEmailTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: str(i.tenantId, 64), id: str(i.id, 64) || null, name: str(i.name, 120), kind: i.kind === "transacional" ? "transacional" as const : "marketing" as const,
    mode: i.mode === "html" ? "html" as const : "simple" as const, subject: str(i.subject, 200), preheader: str(i.preheader, 200), blocks: cleanBlocks(i.blocks), html: typeof i.html === "string" ? sanitizeEmailHtml(i.html) : "",
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    if (!data.name || !data.subject) throw new Error("Informe nome e assunto");
    if (data.kind === "transacional") { const p = transactionalPromoError(data.subject, data.mode === "html" ? htmlToText(data.html) : data.blocks.text ?? ""); if (p) throw new Error(p); }
    let id = data.id;
    if (!id) {
      const { data: t, error } = await sb.from("email_templates").insert({ tenant_id: data.tenantId, name: data.name, kind: data.kind }).select("id").single();
      if (error) throw new Error(error.message);
      id = t.id;
    }
    const { data: cur } = await sb.from("email_templates").select("current_version").eq("tenant_id", data.tenantId).eq("id", id).single();
    const version = (cur?.current_version ?? 0) + 1;
    const { error: ve } = await sb.from("email_template_versions").insert({ tenant_id: data.tenantId, template_id: id, version, mode: data.mode, subject: data.subject, preheader: data.preheader || null, blocks: data.mode === "simple" ? data.blocks : null, html: data.mode === "html" ? data.html : null, created_by: context.userId });
    if (ve) throw new Error(ve.message);
    await sb.from("email_templates").update({ name: data.name, kind: data.kind, current_version: version, updated_at: new Date().toISOString() }).eq("id", id);
    return { id, version };
  });

/** Instala os modelos de operação que faltam (idempotente por finalidade). */
async function installMissingPresets(sb: DB, tenantId: string, userId: string) {
  const { data: have } = await sb.from("email_templates").select("purpose").eq("tenant_id", tenantId).not("purpose", "is", null);
  const got = new Set((have ?? []).map((x) => x.purpose));
  let n = 0;
  for (const p of TRANSACTIONAL_PRESETS) {
    if (got.has(p.purpose)) continue;
    const { data: t } = await sb.from("email_templates").insert({ tenant_id: tenantId, name: p.name, kind: "transacional", purpose: p.purpose, current_version: 1 }).select("id").single();
    if (!t) continue;
    await sb.from("email_template_versions").insert({ tenant_id: tenantId, template_id: t.id, version: 1, mode: "simple", subject: p.subject, blocks: { title: p.title, text: p.text, ...(p.buttonLabel ? { buttonLabel: p.buttonLabel } : {}), footer: "Você recebeu este e-mail por causa de uma ação sua conosco." }, created_by: userId });
    n++;
  }
  return n;
}

export const installEmailPresets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    return { installed: await installMissingPresets(context.supabase, data.tenantId, context.userId) };
  });

type Audience = CampaignAudience;
const LIST_RE = /^(lifecycle|source|segment|saved):.{1,80}$/;
function cleanAudience(v: unknown): CampaignAudience {
  const o = (v ?? {}) as Record<string, unknown>;
  const lists = (x: unknown) => (Array.isArray(x) ? x.filter((r): r is string => typeof r === "string" && LIST_RE.test(r)).slice(0, 50) : []);
  const mode = o.mode === "all" || o.mode === "pick" ? o.mode : "lists";
  const basis = o.basis === "legitimate_interest" || o.basis === "contract" ? o.basis : "consent";
  return { mode, include: lists(o.include), exclude: lists(o.exclude), contactIds: mode === "pick" ? validPickedIds(o.contactIds) : [], basis };
}
async function audienceContacts(tenantId: string, a: Audience) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const n = normalizeAudience(a);
  let q = db.from("contacts").select("id,name,lifecycle,source_last,opted_out_at,company:companies(name,segment)").eq("tenant_id", tenantId).is("archived_at", null).limit(5000);
  if (n.mode === "pick") q = q.in("id", n.contactIds.slice(0, 200));
  if (a.companyId) q = q.eq("company_id", a.companyId);
  const { data: raw } = await q;
  // listas salvas usadas na seleção: membros calculados agora (engajamento, formulários, páginas...)
  const savedIds = [...new Set([...n.include, ...n.exclude].filter((r) => r.startsWith("saved:")).map((r) => r.slice(6)))];
  const savedOf = new Map<string, string[]>();
  if (savedIds.length) {
    const { tenantSavedLists, savedListMembers } = await import("./engagement.server");
    const members = await savedListMembers(tenantId, (await tenantSavedLists(db, tenantId)).filter((l) => savedIds.includes(l.id)));
    for (const [lid, set] of members) for (const cid of set) savedOf.set(cid, [...(savedOf.get(cid) ?? []), lid]);
  }
  const cs = filterAudience((raw ?? []).map((c) => ({ ...c, source: c.source_last, segment: (c.company as { segment: string | null } | null)?.segment ?? null, saved: savedOf.get(c.id) })), n);
  const ids = cs.map((c) => c.id);
  const [{ data: idn }, { data: prefs }, { data: sup }] = await Promise.all([
    ids.length ? db.from("contact_identities").select("contact_id,normalized_value").eq("tenant_id", tenantId).eq("channel", "email").in("contact_id", ids) : Promise.resolve({ data: [] as { contact_id: string; normalized_value: string }[] }),
    ids.length ? db.from("contact_preferences").select("contact_id,channel,purpose,status").eq("tenant_id", tenantId).in("contact_id", ids) : Promise.resolve({ data: [] as { contact_id: string; channel: string; purpose: string; status: string }[] }),
    db.from("email_suppressions").select("email,reason").eq("tenant_id", tenantId),
  ]);
  const { emailEligibility } = await import("./email-core");
  return cs.map((c) => {
    const email = (idn ?? []).find((x) => x.contact_id === c.id)?.normalized_value ?? null;
    const mine = (prefs ?? []).filter((p) => p.contact_id === c.id);
    const elig = emailEligibility({ kind: "marketing", email, prefs: mine, basis: n.basis, contactOptedOut: !!c.opted_out_at, suppressed: email ? (sup ?? []).find((s) => s.email === email.toLowerCase())?.reason ?? null : null });
    const hasMarketingPref = mine.some((p) => p.channel === "email" && p.purpose === "marketing");
    return { id: c.id, name: c.name, company: (c.company as { name: string } | null)?.name ?? "", email, elig, hasMarketingPref };
  });
}

/** Listas de segmentação disponíveis (etapa do funil, origem, segmento da empresa) com contagem. */
export const emailLists = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: cs } = await db.from("contacts").select("lifecycle,source_last,company:companies(segment)").eq("tenant_id", data.tenantId).is("archived_at", null).limit(20000);
    const count: Record<string, number> = {};
    const add = (k: string | null | undefined, v: string | null | undefined) => { if (v && v.trim()) { const key = `${k}:${v.trim()}`; count[key] = (count[key] ?? 0) + 1; } };
    for (const c of cs ?? []) { add("lifecycle", c.lifecycle); add("source", c.source_last); add("segment", (c.company as { segment: string | null } | null)?.segment); }
    const LIFE: Record<string, string> = { lead: "Leads", mql: "MQL", sql: "SQL", oportunidade: "Oportunidades", cliente: "Clientes" };
    const GROUP: Record<string, string> = { lifecycle: "Etapa do funil", source: "Origem", segment: "Segmento da empresa" };
    const lists = Object.entries(count).map(([ref, n]) => { const [k, ...rest] = ref.split(":"); const v = rest.join(":"); return { ref, group: GROUP[k], label: k === "lifecycle" ? LIFE[v] ?? v : v, count: n }; })
      .sort((x, y) => x.group.localeCompare(y.group) || y.count - x.count).slice(0, 200);
    const { tenantSavedLists, savedListMembers } = await import("./engagement.server");
    const saved = await tenantSavedLists(db, data.tenantId);
    const members = saved.length ? await savedListMembers(data.tenantId, saved) : new Map<string, Set<string>>();
    const savedItems = saved.map((l) => ({ ref: `saved:${l.id}`, group: "Listas salvas", label: l.name, count: members.get(l.id)?.size ?? 0 }));
    return { total: (cs ?? []).length, lists: [...savedItems, ...lists] };
  });

export const createEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), name: str(i.name, 120), templateId: str(i.templateId, 64), audience: cleanAudience(i.audience) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const { data: t } = await sb.from("email_templates").select("id,kind,current_version").eq("tenant_id", data.tenantId).eq("id", data.templateId).maybeSingle();
    if (!t || !t.current_version) throw new Error("Escolha um modelo salvo");
    if (t.kind !== "marketing") throw new Error("Campanhas usam modelos de marketing");
    const { data: c, error } = await sb.from("email_campaigns").insert({ tenant_id: data.tenantId, name: data.name || "Campanha", template_id: t.id, template_version: t.current_version, audience: data.audience, created_by: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: c.id };
  });

/** Rascunho: troca nome, modelo e destinatários enquanto a campanha não foi confirmada. */
export const updateEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), name: str(i.name, 120), templateId: str(i.templateId, 64), audience: cleanAudience(i.audience) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const { data: t } = await sb.from("email_templates").select("id,kind,current_version").eq("tenant_id", data.tenantId).eq("id", data.templateId).maybeSingle();
    if (!t || !t.current_version || t.kind !== "marketing") throw new Error("Escolha um modelo de marketing salvo");
    const { data: c, error } = await sb.from("email_campaigns").update({ name: data.name || "Campanha", template_id: t.id, template_version: t.current_version, audience: data.audience, updated_at: new Date().toISOString() }).eq("tenant_id", data.tenantId).eq("id", data.id).eq("status", "rascunho").select("id").maybeSingle();
    if (error) throw new Error(error.message);
    if (!c) throw new Error("Campanha já confirmada: crie outra para mudar os destinatários");
    return { id: c.id };
  });

export const reviewEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i?.tenantId, 64), id: str(i?.id, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const { data: c } = await context.supabase.from("email_campaigns").select("audience").eq("tenant_id", data.tenantId).eq("id", data.id).single();
    const list = await audienceContacts(data.tenantId, (c?.audience ?? {}) as Audience);
    const excluded: Record<string, number> = {};
    for (const x of list) if (!x.elig.ok) excluded[x.elig.reason] = (excluded[x.elig.reason] ?? 0) + 1;
    return { total: list.length, eligible: list.filter((x) => x.elig.ok).length, excluded, sample: list.filter((x) => x.elig.ok).slice(0, 5).map((x) => ({ name: x.name, email: x.email })) };
  });

export const confirmEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string; scheduledAt?: string | null; ab?: unknown }) => ({ tenantId: str(i?.tenantId, 64), id: str(i?.id, 64), scheduledAt: i?.scheduledAt ? new Date(i.scheduledAt).toISOString() : null, ab: cleanAb(i?.ab) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const { data: c } = await sb.from("email_campaigns").select("id,status,audience,template_id,template_version").eq("tenant_id", data.tenantId).eq("id", data.id).single();
    if (!c || c.status !== "rascunho") throw new Error("Campanha já confirmada");
    const { data: v } = await sb.from("email_template_versions").select("mode,subject,preheader,blocks,html").eq("template_id", c.template_id!).eq("version", c.template_version!).single();
    if (!v) throw new Error("Versão do modelo não encontrada");
    const { renderEmail, tenantBrand } = await import("./email.server");
    const brand = await tenantBrand(data.tenantId);
    const list = await audienceContacts(data.tenantId, (c.audience ?? {}) as Audience);
    const runAt = data.scheduledAt && data.scheduledAt > new Date().toISOString() ? data.scheduledAt : new Date().toISOString();
    const rows = list.map((x) => {
      const r = renderEmail(v as never, { nome: x.name, empresa: x.company }, brand);
      return { tenant_id: data.tenantId, campaign_id: c.id, kind: "marketing", contact_id: x.id, email: x.email ?? "sem-email", status: x.elig.ok ? "pendente" : "suprimido", reason: x.elig.ok ? null : x.elig.reason, idempotency_key: `camp-${c.id}-${x.id}`, subject: r.subject, html: r.html, text_body: htmlToText(r.html), run_at: runAt, created_by: context.userId };
    });
    // teste A/B: parte da lista recebe A, parte B; o resto espera o vencedor (status rascunho + related.ab "rest")
    let abInfo: Record<string, unknown> | null = null;
    if (data.ab) {
      const ok = rows.map((r, i) => ({ r, i, x: list[i] })).filter((o) => o.r.status === "pendente");
      // ordem embaralhada estável por campanha + lead
      const h = (t: string) => { let k = 0; for (const ch of t) k = (k * 31 + ch.charCodeAt(0)) | 0; return k; };
      ok.sort((p, q) => h(c.id + p.x.id) - h(c.id + q.x.id));
      const sp = abSplit(ok.length, data.ab.testPct);
      if (sp.b > 0) {
        const vB = { ...(v as object), subject: data.ab.subjectB };
        ok.forEach((o, k) => {
          const row = o.r as Record<string, unknown>;
          if (k < sp.a) row.related = { ab: "A" };
          else if (k < sp.a + sp.b) { const rb = renderEmail(vB as never, { nome: o.x.name, empresa: o.x.company }, brand); Object.assign(row, { subject: rb.subject, html: rb.html, text_body: htmlToText(rb.html), related: { ab: "B" } }); }
          else Object.assign(row, { status: "rascunho", related: { ab: "rest" } }); // a fila só envia "pendente"
        });
        abInfo = { ...data.ab, split: sp, decideAt: new Date(new Date(runAt).getTime() + data.ab.waitHours * 3600000).toISOString() };
      }
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabaseAdmin.from("email_recipients").upsert(rows.slice(i, i + 500), { onConflict: "tenant_id,idempotency_key", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
    // base legal fica registrada em quem ainda não tinha essa informação (como no RD Station)
    const basis = normalizeAudience(c.audience as Audience).basis;
    if (basis !== "consent") {
      const fresh = list.filter((x) => x.elig.ok && !x.hasMarketingPref).map((x) => ({ tenant_id: data.tenantId, contact_id: x.id, channel: "email", purpose: "marketing", status: "opt_in", legal_basis: basis, source: `campanha:${c.id}`, evidence_at: new Date().toISOString() }));
      for (let i = 0; i < fresh.length; i += 500) await supabaseAdmin.from("contact_preferences").insert(fresh.slice(i, i + 500));
    }
    if (abInfo) {
      await sb.from("email_campaigns").update({ audience: { ...((c.audience ?? {}) as object), ab: abInfo } as never }).eq("id", c.id);
      if ((abInfo.split as { rest: number }).rest > 0) await supabaseAdmin.from("jobs").upsert({ tenant_id: data.tenantId, kind: "ab_winner", exec_key: `ab:${c.id}`, payload: { campaignId: c.id }, run_at: abInfo.decideAt as string }, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true });
    }
    await sb.from("email_campaigns").update({ status: runAt > new Date().toISOString() ? "agendada" : "enviando", scheduled_at: runAt, confirmed_by: context.userId, confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", c.id);
    return { queued: rows.filter((r) => r.status === "pendente").length, suppressed: rows.filter((r) => r.status !== "pendente").length };
  });

export const cancelEmailCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i?.tenantId, 64), id: str(i?.id, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("email_recipients").update({ status: "cancelado", reason: "campanha cancelada" }).eq("tenant_id", data.tenantId).eq("campaign_id", data.id).in("status", ["pendente", "rascunho"]);
    await context.supabase.from("email_campaigns").update({ status: "cancelada", updated_at: new Date().toISOString() }).eq("tenant_id", data.tenantId).eq("id", data.id);
    return { ok: true };
  });

/** Processa a fila agora (o cron só alcança o app publicado). */
export const processEmailsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ids } = await supabaseAdmin.from("email_recipients").select("id").eq("tenant_id", data.tenantId).eq("status", "pendente").lte("run_at", new Date().toISOString()).limit(50);
    const { processEmailQueue, promoteScheduledCampaigns } = await import("./email.server");
    const r = await processEmailQueue(50, (ids ?? []).map((x) => x.id));
    await promoteScheduledCampaigns();
    const by: Record<string, number> = {};
    for (const x of r) by[x.status] = (by[x.status] ?? 0) + 1;
    return { processed: r.length, by };
  });

// ---------- Lead: histórico, preferências, sugestões e rascunhos ----------
export const leadEmailPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; contactId: string }) => ({ tenantId: str(i?.tenantId, 64), contactId: str(i?.contactId, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const [hist, prefs, appts, subs, tickets, deals] = await Promise.all([
      sb.from("email_recipients").select("id,kind,purpose,subject,status,reason,created_at,related").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId).order("created_at", { ascending: false }).limit(30),
      sb.from("contact_preferences").select("channel,purpose,status,source,evidence_at,legal_basis").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId),
      sb.from("appointments").select("id,starts_at,status").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId).order("starts_at", { ascending: false }).limit(3),
      sb.from("form_submissions").select("id,created_at,page_id").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId).order("created_at", { ascending: false }).limit(5),
      sb.from("tickets").select("id,subject,status,created_at").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId).neq("status", "resolvido").limit(3),
      sb.from("deals").select("id,title,updated_at,status,stage:stages(slug,name)").eq("tenant_id", data.tenantId).eq("primary_contact_id", data.contactId).eq("status", "aberto").limit(3),
    ]);
    const signals: LeadSignal[] = [];
    for (const a of appts.data ?? []) if (["agendado", "confirmado", "scheduled", "confirmed"].includes(String(a.status))) signals.push({ kind: "reuniao", at: a.starts_at, label: `em ${new Date(a.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`, ref: a.id });
    const pageIds = [...new Set((subs.data ?? []).map((s) => s.page_id).filter(Boolean))] as string[];
    const { data: pages } = pageIds.length ? await sb.from("pages").select("id,kind,title").in("id", pageIds) : { data: [] as { id: string; kind: string; title: string }[] };
    for (const s of subs.data ?? []) { const p = (pages ?? []).find((x) => x.id === s.page_id) ?? null; if (p?.kind === "material") signals.push({ kind: "material", at: s.created_at, label: p.title, ref: s.id }); if (p?.kind === "evento" || p?.kind === "webinar") signals.push({ kind: "inscricao", at: s.created_at, label: p.title, ref: s.id }); }
    for (const t of tickets.data ?? []) signals.push({ kind: "ticket", at: t.created_at, label: t.subject, ref: t.id });
    for (const d of deals.data ?? []) if ((d.stage as { slug: string } | null)?.slug?.includes("proposta")) signals.push({ kind: "proposta", at: d.updated_at, label: d.title, ref: d.id });
    const lastTouch = (hist.data ?? [])[0]?.created_at;
    if (!lastTouch && !(appts.data ?? []).length && (deals.data ?? []).length) signals.push({ kind: "retomada", at: (deals.data ?? [])[0].updated_at, label: (deals.data ?? [])[0].title });
    const { contactEmail } = await import("./email.server");
    // evidência LGPD de cada conversão (texto exibido, base legal, cookies), mais recente primeiro
    const { data: privacy } = await sb.from("contact_privacy_events").select("legal_basis,marketing_opt_in,displayed_text,cookie_consent,occurred_at,page_url").eq("tenant_id", data.tenantId).eq("contact_id", data.contactId).order("occurred_at", { ascending: false }).limit(5);
    return { email: await contactEmail(data.tenantId, data.contactId), history: hist.data ?? [], prefs: prefs.data ?? [], privacy: privacy ?? [], suggestions: suggestEmails(signals) };
  });

export const setContactPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64), channel: i.channel === "whatsapp" ? "whatsapp" : "email", purpose: i.purpose === "operacional" ? "operacional" : "marketing", status: i.status === "opt_in" ? "opt_in" : "opt_out", source: str(i.source, 200) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    if (data.status === "opt_in" && !data.source) throw new Error("Informe a evidência do aceite (ex.: “pediu por e-mail em 10/11”)");
    const { data: c } = await sb.from("contacts").select("id").eq("tenant_id", data.tenantId).eq("id", data.contactId).maybeSingle();
    if (!c) throw new Error("Contato não encontrado");
    const { error } = await sb.from("contact_preferences").upsert({ tenant_id: data.tenantId, contact_id: data.contactId, channel: data.channel, purpose: data.purpose, status: data.status, source: data.source || "manual", evidence_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "tenant_id,contact_id,channel,purpose" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const createEmailDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), contactId: str(i.contactId, 64), purpose: str(i.purpose, 60), kind: i.kind === "marketing" ? "marketing" as const : "transacional" as const, reason: str(i.reason, 300), source: str(i.source, 60), ref: str(i.ref, 64) || null }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const { transactionalTemplate, renderEmail, contactEmail, tenantBrand } = await import("./email.server");
    const tpl = (await transactionalTemplate(data.tenantId, data.purpose)) ?? { mode: "simple" as const, subject: "Olá, {{primeiro_nome}}", blocks: { title: "Olá, {{primeiro_nome}}", text: "Escreva aqui sua mensagem.", footer: "O3 Trade" } };
    const { data: c } = await sb.from("contacts").select("name,company:companies(name)").eq("tenant_id", data.tenantId).eq("id", data.contactId).single();
    const r = renderEmail(tpl, { nome: c?.name ?? "", empresa: (c?.company as { name: string } | null)?.name ?? "" }, await tenantBrand(data.tenantId));
    const email = await contactEmail(data.tenantId, data.contactId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("email_recipients").insert({ tenant_id: data.tenantId, kind: data.kind, purpose: data.purpose, contact_id: data.contactId, email: email ?? "sem-email", status: "rascunho", idempotency_key: `draft-${crypto.randomUUID()}`, subject: r.subject, html: r.html, text_body: htmlToText(r.html), related: { reason: data.reason, source: data.source, ref: data.ref }, created_by: context.userId }).select("id,subject,text_body").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const sendEmailDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), id: str(i.id, 64), subject: str(i.subject, 200), text: str(i.text, 8000) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: d } = await supabaseAdmin.from("email_recipients").select("id,kind,contact_id,email,status").eq("tenant_id", data.tenantId).eq("id", data.id).maybeSingle();
    if (!d || d.status !== "rascunho") throw new Error("Rascunho não encontrado");
    if (d.kind === "transacional") { const p = transactionalPromoError(data.subject, data.text); if (p) throw new Error(p); }
    const { eligibilityFor, processEmailQueue, tenantBrand } = await import("./email.server");
    const { renderSimpleEmail } = await import("./email-core");
    const brand = await tenantBrand(data.tenantId);
    const elig = await eligibilityFor(data.tenantId, d.contact_id, d.email === "sem-email" ? null : d.email, d.kind as "marketing");
    const html = renderSimpleEmail({ text: data.text, footer: brand.companyName }, "", { brand });
    await supabaseAdmin.from("email_recipients").update({ subject: data.subject, html, text_body: data.text, status: elig.ok ? "pendente" : "suprimido", reason: elig.ok ? null : elig.reason, idempotency_key: `lead-${d.id}`, run_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", d.id);
    if (!elig.ok) return { status: "suprimido", reason: elig.reason };
    const r = await processEmailQueue(1, [d.id]);
    const { data: after } = await supabaseAdmin.from("email_recipients").select("status,reason").eq("id", d.id).single();
    return { status: after?.status ?? r[0]?.status, reason: after?.reason ?? null };
  });

/** Busca leads com e-mail para escolher à mão (envio simples/urgente). */
export const searchEmailLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; q: string }) => ({ tenantId: str(i?.tenantId, 64), q: str(i?.q, 80) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const term = data.q.replace(/[%,()]/g, " ").trim();
    let q = sb.from("contact_identities").select("contact_id,normalized_value").eq("tenant_id", data.tenantId).eq("channel", "email").limit(30);
    if (term) {
      const { data: byName } = await sb.from("contacts").select("id").eq("tenant_id", data.tenantId).ilike("name", `%${term}%`).limit(30);
      const ids = (byName ?? []).map((c) => c.id);
      q = ids.length ? q.or(`normalized_value.ilike.%${term}%,contact_id.in.(${ids.join(",")})`) : q.ilike("normalized_value", `%${term}%`);
    }
    const { data: idn } = await q;
    const ids = [...new Set((idn ?? []).map((x) => x.contact_id))];
    if (!ids.length) return [];
    const { data: cs } = await sb.from("contacts").select("id,name,company:companies(name)").eq("tenant_id", data.tenantId).in("id", ids);
    return (cs ?? []).map((c) => ({ id: c.id, name: c.name ?? "", company: (c.company as { name: string } | null)?.name ?? "", email: (idn ?? []).find((x) => x.contact_id === c.id)?.normalized_value ?? "" }));
  });

/** Dados da campanha para a revisão: prévia renderizada + público. */
export const campaignPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: str(i?.tenantId, 64), id: str(i?.id, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const { data: c } = await sb.from("email_campaigns").select("id,name,status,template_id,template_version").eq("tenant_id", data.tenantId).eq("id", data.id).single();
    if (!c) throw new Error("Campanha não encontrada");
    const { data: v } = await sb.from("email_template_versions").select("mode,subject,preheader,blocks,html").eq("template_id", c.template_id!).eq("version", c.template_version!).single();
    const { renderEmail, tenantEmailSettings, tenantBrand } = await import("./email.server");
    const r = renderEmail(v as never, { nome: "Ana Souza", empresa: "Empresa Exemplo" }, await tenantBrand(data.tenantId));
    return { id: c.id, name: c.name, status: c.status, subject: r.subject, html: r.html, from: (await tenantEmailSettings(data.tenantId)).from ?? "" };
  });

/** Envia a versão da campanha só para o e-mail de quem está logado. */
/** Envia a versão indicada só para o e-mail do próprio usuário, marcada como [Teste]. */
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Destinatários do teste: até 5 endereços válidos; sem nenhum, vai para o e-mail do próprio usuário. */
function testRecipients(raw: unknown, claims: unknown): string[] {
  const list = (Array.isArray(raw) ? raw : []).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  const bad = list.find((x) => !EMAIL_RE.test(x));
  if (bad) throw new Error(`E-mail inválido: ${bad}`);
  if (list.length > 5) throw new Error("Envie o teste para no máximo 5 e-mails");
  if (list.length) return [...new Set(list)];
  const me = String((claims as { email?: string }).email ?? "").toLowerCase();
  if (!EMAIL_RE.test(me)) throw new Error("Informe um e-mail para o teste");
  return [me];
}

async function sendTestVersion(sb: DB, tenantId: string, userId: string, to: string[], templateId: string, version: number, key: string) {
  const { data: v } = await sb.from("email_template_versions").select("mode,subject,preheader,blocks,html").eq("tenant_id", tenantId).eq("template_id", templateId).eq("version", version).single();
  if (!v) throw new Error("Versão do e-mail não encontrada");
  const { renderEmail, processEmailQueue, tenantBrand } = await import("./email.server");
  const brand = await tenantBrand(tenantId);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rows = to.map((email) => {
    const r = renderEmail(v as never, { nome: email.split("@")[0], empresa: "" }, brand);
    return { tenant_id: tenantId, kind: "transacional", purpose: "teste_campanha", email, status: "pendente", idempotency_key: `test-${key}-${crypto.randomUUID()}`, subject: `[Teste] ${r.subject}`, html: r.html, text_body: htmlToText(r.html), created_by: userId };
  });
  const { data: ins, error } = await supabaseAdmin.from("email_recipients").insert(rows).select("id");
  if (error) throw new Error(error.message);
  const ids = (ins ?? []).map((x) => x.id);
  await processEmailQueue(ids.length, ids);
  const { data: after } = await supabaseAdmin.from("email_recipients").select("email,status,reason").in("id", ids);
  const ok = (after ?? []).filter((x) => x.status === "aceito" || x.status === "entregue").map((x) => x.email);
  const failed = (after ?? []).filter((x) => !ok.includes(x.email)).map((x) => `${x.email}: ${x.reason ?? x.status}`);
  return { to: to.join(", "), sent: ok, failed, status: failed.length ? (ok.length ? "parcial" : "falhou") : "aceito", reason: failed.join(" · ") || null };
}

export const sendCampaignTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string; to?: string[] }) => ({ tenantId: str(i?.tenantId, 64), id: str(i?.id, 64), to: i?.to }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const to = testRecipients(data.to, context.claims);
    const { data: c } = await sb.from("email_campaigns").select("id,template_id,template_version").eq("tenant_id", data.tenantId).eq("id", data.id).single();
    if (!c) throw new Error("Campanha não encontrada");
    return sendTestVersion(sb, data.tenantId, context.userId, to, c.template_id!, c.template_version!, c.id);
  });

/** Teste direto da etapa Escrever: usa a versão atual do modelo, sem precisar de campanha. */
export const sendTemplateTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; templateId: string; to?: string[] }) => ({ tenantId: str(i?.tenantId, 64), templateId: str(i?.templateId, 64), to: i?.to }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId, true);
    const to = testRecipients(data.to, context.claims);
    const { data: t } = await sb.from("email_templates").select("id,current_version").eq("tenant_id", data.tenantId).eq("id", data.templateId).single();
    if (!t?.current_version) throw new Error("Salve o e-mail antes de testar");
    return sendTestVersion(sb, data.tenantId, context.userId, to, t.id, t.current_version, t.id);
  });

/** Pede aceite por e-mail (confirmação dupla) para contatos sem aceite. */
export const requestEmailOptin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; contactIds?: string[]; campaignId?: string }) => ({ tenantId: str(i?.tenantId, 64), contactIds: Array.isArray(i?.contactIds) ? i.contactIds.filter((x) => UUID.test(String(x))).slice(0, 500) : [], campaignId: i?.campaignId && UUID.test(i.campaignId) ? i.campaignId : null }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    let ids = data.contactIds;
    if (data.campaignId) {
      await access(sb, data.tenantId, true);
      const { data: c } = await sb.from("email_campaigns").select("audience").eq("tenant_id", data.tenantId).eq("id", data.campaignId).single();
      const list = await audienceContacts(data.tenantId, (c?.audience ?? {}) as Audience);
      ids = list.filter((x) => !x.elig.ok && x.elig.reason === "sem aceite de marketing").map((x) => x.id).slice(0, 500);
    }
    if (!ids.length) return { sent: 0, skipped: {} as Record<string, number> };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: own } = await db.from("contacts").select("id").eq("tenant_id", data.tenantId).in("id", ids);
    const okIds = (own ?? []).map((x) => x.id);
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [{ data: idn }, { data: prefs }, { data: sup }, { data: recent }] = await Promise.all([
      db.from("contact_identities").select("contact_id,normalized_value").eq("tenant_id", data.tenantId).eq("channel", "email").in("contact_id", okIds),
      db.from("contact_preferences").select("contact_id,status").eq("tenant_id", data.tenantId).eq("channel", "email").eq("purpose", "marketing").in("contact_id", okIds),
      db.from("email_suppressions").select("email,reason").eq("tenant_id", data.tenantId),
      db.from("email_recipients").select("contact_id,created_at").eq("tenant_id", data.tenantId).eq("purpose", "pedido_aceite").gte("created_at", since).in("contact_id", okIds),
    ]);
    const { optinRequestBlock } = await import("./email-core");
    const { enqueueTransactional, appOrigin, processEmailQueue } = await import("./email.server");
    const skipped: Record<string, number> = {};
    let sent = 0;
    for (const id of okIds) {
      const email = (idn ?? []).find((x) => x.contact_id === id)?.normalized_value ?? null;
      const block = optinRequestBlock({ email, prefStatus: (prefs ?? []).find((p) => p.contact_id === id)?.status ?? null, suppressed: email ? (sup ?? []).find((s) => s.email === email.toLowerCase())?.reason ?? null : null, lastRequestAt: (recent ?? []).find((r) => r.contact_id === id)?.created_at ?? null });
      if (block) { skipped[block] = (skipped[block] ?? 0) + 1; continue; }
      const key = `optin-${id}-${new Date().toISOString().slice(0, 10)}`;
      // o botão usa o token próprio do envio; substituído após inserir
      await enqueueTransactional({ tenantId: data.tenantId, contactId: id, purpose: "pedido_aceite", idempotencyKey: key, related: { by: context.userId }, button: { label: "Quero receber novidades", url: "https://optin.placeholder/TOKEN" } });
      const { data: row } = await db.from("email_recipients").select("id,html,unsubscribe_token").eq("tenant_id", data.tenantId).eq("idempotency_key", key).maybeSingle();
      if (row) {
        const link = `${appOrigin()}/api/public/email/optin/${row.unsubscribe_token}`;
        const html = (row.html ?? "").replace("https://optin.placeholder/TOKEN", link);
        await db.from("email_recipients").update({ html, text_body: htmlToText(html) }).eq("id", row.id);
        if (sent < 20) await processEmailQueue(1, [row.id]);
      }
      sent++;
    }
    return { sent, skipped };
  });

/** Saúde do domínio de envio (SPF, DKIM, DMARC, retorno): o que falta para não cair no spam. */
export const emailDomainHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: str(i?.tenantId, 64) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId);
    const { tenantEmailSettings, domainHealth } = await import("./email.server");
    return domainHealth((await tenantEmailSettings(data.tenantId)).from);
  });

/** Criar com IA: gera assunto, pré-cabeçalho e corpo no editor simples (não envia nada). */
export const generateEmailDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: str(i.tenantId, 64), brief: str(i.brief, 2000), goal: str(i.goal, 60), tone: str(i.tone, 60) }))
  .handler(async ({ data, context }) => {
    await access(context.supabase, data.tenantId, true);
    if (data.brief.length < 10) throw new Error("Descreva o e-mail em pelo menos uma frase");
    const { generateCached } = await import("./ai.server");
    const system = "Você escreve e-mails de marketing B2B em português do Brasil para a O3 Trade, pagamentos internacionais e câmbio para empresas. Tom claro, direto e humano, sem exageros, sem emojis, sem promessas que não estejam no briefing. Comece o texto com 'Olá, {{primeiro_nome}}.' Use parágrafos curtos separados por linha em branco. Não invente números, preços nem datas. Responda SOMENTE com JSON: {\"subject\": até 60 caracteres, \"preheader\": até 90, \"label\": etiqueta curta, \"title\": título, \"text\": corpo, \"buttonLabel\": chamada do botão em até 3 palavras}.";
    const prompt = `Objetivo: ${data.goal || "informar"}\nTom: ${data.tone || "profissional"}\nBriefing: ${data.brief}`;
    const r = await generateCached({ userId: context.userId, system, prompt, generationType: "email_draft", sourceType: "tenant", sourceId: data.tenantId });
    const out = parseAiEmail(r.text);
    if (!out) throw new Error("A IA não devolveu um e-mail utilizável. Tente reformular o briefing.");
    return out;
  });

// Alertas por e-mail para admins e gestores: SLA de resposta (a cada 5 min) e resumo diário.
// Envio pela fila de e-mail (email_recipients), como os demais transacionais. Só servidor.
import { cleanAlertSettings, digestText, slaBreaches, slaText, type AlertSettings, type Waiting } from "./alerts-core";
import { inRange, quarterOf, quarterRange, todayInTz } from "./forecast-core";

type DB = Awaited<ReturnType<typeof admin>>;
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function tenantAlertSettings(db: DB, tenantId: string): Promise<AlertSettings> {
  const { data } = await db.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
  return cleanAlertSettings((data?.settings as { alerts?: unknown } | null)?.alerts);
}

async function staffEmails(db: DB, tenantId: string): Promise<string[]> {
  const { data: ms } = await db.from("memberships").select("user_id").eq("tenant_id", tenantId).eq("status", "active").in("role", ["admin", "gestor"]);
  const ids = (ms ?? []).map((m) => m.user_id);
  if (!ids.length) return [];
  const { data: ps } = await db.from("profiles").select("email").in("id", ids);
  // domínios internos/de teste (ex.: usuário do preview) nunca recebem: devolução prejudica a reputação do domínio
  return [...new Set((ps ?? []).map((p) => (p.email ?? "").toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && !/\.(local|test|invalid|example|localhost)$/.test(e)))];
}

/** Conversas privadas esperando resposta e grupos de suporte cuja última mensagem é do cliente. */
export async function waitingItems(db: DB, tenantId: string): Promise<Waiting[]> {
  const out: Waiting[] = [];
  const { data: convs } = await db.from("conversations").select("id,title,last_message_at").eq("tenant_id", tenantId).eq("is_group", false).eq("awaiting_reply", true).limit(200);
  for (const c of convs ?? []) if (c.last_message_at) out.push({ id: c.id, name: c.title || "Contato", kind: "conversa", since: c.last_message_at });
  const { data: groups } = await db.from("community_groups").select("chat_key,name").eq("tenant_id", tenantId).eq("category", "suporte").eq("monitored", true);
  if (groups?.length) {
    const { data: gc } = await db.from("conversations").select("id,chat_key").eq("tenant_id", tenantId).eq("is_group", true).in("chat_key", groups.map((g) => g.chat_key));
    for (const c of gc ?? []) {
      const { data: last } = await db.from("messages").select("from_me,sent_at").eq("conversation_id", c.id).eq("internal_note", false).order("sent_at", { ascending: false }).limit(1).maybeSingle();
      if (last && !last.from_me) out.push({ id: c.id, name: groups.find((g) => g.chat_key === c.chat_key)?.name ?? "Grupo", kind: "grupo", since: last.sent_at });
    }
  }
  return out.sort((a, b) => a.since.localeCompare(b.since));
}

async function queueStaffEmail(db: DB, tenantId: string, purpose: string, key: string, content: { subject: string; title: string; text: string }, path: string) {
  const to = await staffEmails(db, tenantId);
  if (!to.length) return 0;
  const { renderEmail, tenantBrand, appOrigin } = await import("./email.server");
  const { htmlToText } = await import("./email-core");
  const r = renderEmail({ mode: "simple", subject: content.subject, blocks: { label: "Azify OS", title: content.title, text: content.text, buttonLabel: "Abrir no Azify OS", buttonUrl: `${appOrigin()}${path}`, footer: "Você recebe este aviso por ser admin ou gestor. Ajuste em Configurações → Alertas." } }, {}, await tenantBrand(tenantId));
  const rows = to.map((email) => ({ tenant_id: tenantId, kind: "transacional", purpose, email, status: "pendente", idempotency_key: `${key}-${tenantId.slice(0, 8)}-${email}`, /* única entre empresas: a chave vai ao Resend */ subject: r.subject, html: r.html, text_body: htmlToText(r.html), run_at: new Date().toISOString() }));
  const { data } = await db.from("email_recipients").upsert(rows, { onConflict: "tenant_id,idempotency_key", ignoreDuplicates: true }).select("id");
  return data?.length ?? 0;
}

/** Cada atendimento avisa uma vez por mensagem pendente (marca em jobs: sla:<id>:<desde>). */
export async function runSlaAlerts(now = Date.now()) {
  const db = await admin();
  const { data: tenants } = await db.from("tenants").select("id,settings");
  let sent = 0;
  for (const t of tenants ?? []) {
    const cfg = cleanAlertSettings((t.settings as { alerts?: unknown } | null)?.alerts);
    if (!cfg.slaEnabled) continue;
    const late = slaBreaches(await waitingItems(db, t.id), now, cfg.slaMinutes);
    if (!late.length) continue;
    const marks = late.map((w) => ({ tenant_id: t.id, kind: "sla_mark", status: "concluido", exec_key: `sla:${w.id}:${w.since}`, run_at: new Date(now).toISOString() }));
    const { data: fresh } = await db.from("jobs").upsert(marks, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true }).select("exec_key");
    const isNew = new Set((fresh ?? []).map((f) => f.exec_key));
    const toSend = late.filter((w) => isNew.has(`sla:${w.id}:${w.since}`));
    if (!toSend.length) continue;
    const key = `sla-${toSend.map((w) => `${w.id}:${w.since}`).join("|").slice(0, 180)}`;
    sent += await queueStaffEmail(db, t.id, "alerta_sla", key, slaText(toSend, cfg.slaMinutes, now), toSend.every((w) => w.kind === "grupo") ? "/suporte" : "/conversas");
  }
  return sent;
}

/** Agenda o resumo uma vez por dia, na hora configurada no fuso da empresa (job digest:<dia>). */
export async function scheduleDigests(db: DB, tenants: { id: string; timezone: string | null; settings: unknown }[], now = new Date()) {
  for (const t of tenants) {
    const cfg = cleanAlertSettings((t.settings as { alerts?: unknown } | null)?.alerts);
    if (!cfg.digestEnabled) continue;
    const tz = t.timezone || "America/Sao_Paulo";
    const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now));
    if (hour < cfg.digestHour) continue;
    await db.from("jobs").upsert({ tenant_id: t.id, kind: "digest", exec_key: `digest:${todayInTz(tz, now)}`, run_at: now.toISOString() }, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true });
  }
}

export async function sendDigest(db: DB, tenantId: string, now = new Date(), suffix = "") {
  const { data: t } = await db.from("tenants").select("name,timezone,currency").eq("id", tenantId).single();
  const tz = t?.timezone || "America/Sao_Paulo", currency = t?.currency || "BRL";
  const today = todayInTz(tz, now);
  const q = quarterOf(today), qr = quarterRange(q.year, q.quarter);
  const [{ data: goals }, { data: won }, waiting, { count: meetings }, moodR] = await Promise.all([
    db.from("sales_goals").select("metric,amount").eq("tenant_id", tenantId).eq("year", q.year).eq("quarter", q.quarter),
    db.from("deals").select("setup_amount,mrr_amount,closed_at,currency").eq("tenant_id", tenantId).eq("status", "ganho").gte("closed_at", qr.start).lt("closed_at", qr.end),
    waitingItems(db, tenantId),
    db.from("appointments").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).in("status", ["confirmado", "agendado"]).gte("starts_at", `${today}T00:00:00`).lt("starts_at", `${today}T23:59:59`),
    db.from("community_groups").select("name,mood_index").eq("tenant_id", tenantId).eq("monitored", true).lt("mood_index", 40),
  ]);
  const sumGoal = (m: string) => { const xs = (goals ?? []).filter((g) => g.metric === m).map((g) => Number(g.amount)); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; };
  const wonOf = (k: "setup_amount" | "mrr_amount") => (won ?? []).filter((d) => d.currency === currency && inRange(d.closed_at, qr)).reduce((a, d) => a + Number(d[k] ?? 0), 0);
  const content = digestText({
    company: t?.name ?? "Azify", quarter: qr.label, currency,
    goals: [{ metric: "Setup", goal: sumGoal("setup"), won: wonOf("setup_amount") }, { metric: "MRR", goal: sumGoal("mrr"), won: wonOf("mrr_amount") }],
    waiting, meetingsToday: meetings ?? 0,
    // sem a coluna de humor (migração pendente) o resumo segue sem essa parte
    moodNegative: moodR.error ? [] : ((moodR.data ?? []) as { name: string; mood_index: number }[]).map((g) => ({ name: g.name, index: g.mood_index })),
  }, now.getTime());
  return queueStaffEmail(db, tenantId, "resumo_diario", `digest-${today}${suffix ? `-${suffix}` : ""}`, content, "/visao-geral");
}

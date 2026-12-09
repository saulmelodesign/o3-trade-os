// Notificações por e-mail: um resumo semanal consolidado (metas, sem resposta, humor, agenda, semana).
// Envio pela fila de e-mail (email_recipients), como os demais transacionais. Só servidor.
import { cleanNotificationSettings, isRealEmail, resolveRecipients, weeklyDue, weeklyText, type NotificationSettings, type Waiting } from "./alerts-core";
import { inRange, quarterOf, quarterRange, todayInTz } from "./forecast-core";

type DB = Awaited<ReturnType<typeof admin>>;
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function tenantNotificationSettings(db: DB, tenantId: string): Promise<NotificationSettings> {
  const { data } = await db.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
  return cleanNotificationSettings(data?.settings);
}

/** Admins e gestores ativos (nome + e-mail): base dos destinatários. */
export async function staffList(db: DB, tenantId: string): Promise<{ name: string; email: string; role: string }[]> {
  const { data: ms } = await db.from("memberships").select("user_id,role").eq("tenant_id", tenantId).eq("status", "active").in("role", ["admin", "gestor"]);
  const ids = (ms ?? []).map((m) => m.user_id);
  if (!ids.length) return [];
  const { data: ps } = await db.from("profiles").select("id,email,display_name").in("id", ids);
  return (ps ?? []).filter((p) => p.email && isRealEmail(p.email)).map((p) => ({ name: p.display_name || p.email!, email: p.email!.toLowerCase(), role: (ms ?? []).find((m) => m.user_id === p.id)?.role ?? "" }));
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

async function queueEmail(db: DB, tenantId: string, to: string[], purpose: string, key: string, content: { subject: string; title: string; text: string }, path: string) {
  if (!to.length) return 0;
  const { renderEmail, tenantBrand, appOrigin } = await import("./email.server");
  const { htmlToText } = await import("./email-core");
  const r = renderEmail({ mode: "simple", subject: content.subject, blocks: { label: "O3 Trade OS", title: content.title, text: content.text, buttonLabel: "Abrir no O3 Trade OS", buttonUrl: `${appOrigin()}${path}`, footer: "Você recebe este resumo semanal pelo O3 Trade OS. Ajuste em Configurações → Notificações." } }, {}, await tenantBrand(tenantId));
  const rows = to.map((email) => ({ tenant_id: tenantId, kind: "transacional", purpose, email, status: "pendente", idempotency_key: `${key}-${tenantId.slice(0, 8)}-${email}` /* única entre empresas: a chave vai ao Resend */, subject: r.subject, html: r.html, text_body: htmlToText(r.html), run_at: new Date().toISOString() }));
  const { data } = await db.from("email_recipients").upsert(rows, { onConflict: "tenant_id,idempotency_key", ignoreDuplicates: true }).select("id");
  return data?.length ?? 0;
}

/** Agenda o resumo semanal no dia e hora configurados, no fuso da empresa (job weekly:<data>, uma vez por semana). */
export async function scheduleWeekly(db: DB, tenants: { id: string; timezone: string | null; settings: unknown }[], now = new Date()) {
  for (const t of tenants) {
    const cfg = cleanNotificationSettings(t.settings);
    const tz = t.timezone || "America/Sao_Paulo";
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
    const hour = Number(parts.find((p) => p.type === "hour")?.value);
    if (!weeklyDue(wd, hour, cfg)) continue;
    await db.from("jobs").upsert({ tenant_id: t.id, kind: "weekly_report", exec_key: `weekly:${todayInTz(tz, now)}`, run_at: now.toISOString() }, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true });
  }
}

/** Monta e enfileira o resumo semanal consolidado. `suffix` permite prévia sem bloquear o envio da semana. */
export async function sendWeekly(db: DB, tenantId: string, now = new Date(), suffix = "") {
  const { data: t } = await db.from("tenants").select("name,timezone,currency,settings").eq("id", tenantId).single();
  const cfg = cleanNotificationSettings(t?.settings);
  const to = resolveRecipients(cfg, (await staffList(db, tenantId)).map((s) => s.email));
  if (!to.length) return 0;
  const tz = t?.timezone || "America/Sao_Paulo", currency = t?.currency || "BRL";
  const today = todayInTz(tz, now);
  const q = quarterOf(today), qr = quarterRange(q.year, q.quarter);
  const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString(), weekAhead = new Date(now.getTime() + 7 * 86400000).toISOString();
  const [{ data: goals }, { data: won }, waiting, { count: meetings }, moodR, { count: newLeads }, { data: wonWeek }] = await Promise.all([
    db.from("sales_goals").select("metric,amount").eq("tenant_id", tenantId).eq("year", q.year).eq("quarter", q.quarter),
    db.from("deals").select("setup_amount,mrr_amount,closed_at,currency").eq("tenant_id", tenantId).eq("status", "ganho").gte("closed_at", qr.start).lt("closed_at", qr.end),
    waitingItems(db, tenantId),
    db.from("appointments").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).in("status", ["confirmado", "agendado"]).gte("starts_at", now.toISOString()).lt("starts_at", weekAhead),
    db.from("community_groups").select("name,mood_index").eq("tenant_id", tenantId).eq("monitored", true).lt("mood_index", 40),
    db.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).gte("created_at", weekAgo),
    db.from("deals").select("setup_amount,mrr_amount,currency").eq("tenant_id", tenantId).eq("status", "ganho").gte("closed_at", weekAgo),
  ]);
  const sumGoal = (m: string) => { const xs = (goals ?? []).filter((g) => g.metric === m).map((g) => Number(g.amount)); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; };
  const wonOf = (k: "setup_amount" | "mrr_amount") => (won ?? []).filter((d) => d.currency === currency && inRange(d.closed_at, qr)).reduce((a, d) => a + Number(d[k] ?? 0), 0);
  const ww = (wonWeek ?? []).filter((d) => d.currency === currency);
  const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit" });
  const content = weeklyText({
    company: t?.name ?? "O3 Trade", quarter: qr.label, currency, periodLabel: `${fmt(new Date(weekAgo))} a ${fmt(now)}`,
    goals: [{ metric: "Setup", goal: sumGoal("setup"), won: wonOf("setup_amount") }, { metric: "MRR", goal: sumGoal("mrr"), won: wonOf("mrr_amount") }],
    waiting, slaMinutes: cfg.slaMinutes, meetingsNextWeek: meetings ?? 0,
    moodNegative: moodR.error ? [] : ((moodR.data ?? []) as { name: string; mood_index: number }[]).map((g) => ({ name: g.name, index: g.mood_index })),
    week: { newLeads: newLeads ?? 0, dealsWon: ww.length, wonSetup: ww.reduce((a, d) => a + Number(d.setup_amount ?? 0), 0), wonMrr: ww.reduce((a, d) => a + Number(d.mrr_amount ?? 0), 0) },
  }, cfg.include, now.getTime());
  return queueEmail(db, tenantId, to, "resumo_semanal", `weekly-${today}${suffix ? `-${suffix}` : ""}`, content, "/visao-geral");
}

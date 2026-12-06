// Suporte: ticket com vínculos (grupo, conversa, e-mail), anotações internas e respostas com destino.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { SLA_HOURS, replyTargetError, type Destination } from "./support-core";

type DB = SupabaseClient<Database>;
const s = (v: unknown, n = 500) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const UUID = /^[0-9a-f-]{36}$/i;
async function access(sb: DB, tenantId: string) {
  if (!UUID.test(tenantId)) throw new Error("Empresa inválida");
  const { data } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!data) throw new Error("Sem acesso a esta empresa");
  const { data: seller } = await sb.rpc("is_seller", { _tenant: tenantId });
  if (seller) throw new Error("Sem acesso ao suporte");
}
async function ticketOf(sb: DB, tenantId: string, id: string) {
  const { data } = await sb.from("tickets").select("id,contact_id,subject,status").eq("tenant_id", tenantId).eq("id", id).maybeSingle();
  if (!data) throw new Error("Ticket não encontrado nesta empresa");
  return data;
}

export const ticketDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({ tenantId: s(i?.tenantId, 64), id: s(i?.id, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const t = await ticketOf(sb, data.tenantId, data.id);
    const [links, notes, replies, groups, convs, idn] = await Promise.all([
      sb.from("ticket_links").select("id,kind,ref,label").eq("tenant_id", data.tenantId).eq("ticket_id", t.id),
      sb.from("ticket_notes").select("id,body,author_id,created_at").eq("tenant_id", data.tenantId).eq("ticket_id", t.id).order("created_at", { ascending: false }),
      sb.from("ticket_replies").select("id,destination,ref,body,status,detail,created_at").eq("tenant_id", data.tenantId).eq("ticket_id", t.id).order("created_at", { ascending: false }),
      sb.from("community_groups").select("id,name").eq("tenant_id", data.tenantId).eq("monitored", true).order("name").limit(200),
      t.contact_id ? sb.from("conversations").select("id,title,chat_key").eq("tenant_id", data.tenantId).eq("contact_id", t.contact_id).limit(10) : Promise.resolve({ data: [] as { id: string; title: string | null; chat_key: string }[] }),
      t.contact_id ? sb.from("contact_identities").select("normalized_value").eq("tenant_id", data.tenantId).eq("contact_id", t.contact_id).eq("channel", "email") : Promise.resolve({ data: [] as { normalized_value: string }[] }),
    ]);
    return { links: links.data ?? [], notes: notes.data ?? [], replies: replies.data ?? [], options: { groups: groups.data ?? [], conversations: (convs.data ?? []).map((c) => ({ id: c.id, label: c.title ?? c.chat_key })), emails: (idn.data ?? []).map((x) => x.normalized_value) } };
  });

export const linkTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId, 64), ticketId: s(i.ticketId, 64), kind: s(i.kind, 20) as Destination, ref: s(i.ref, 200) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const t = await ticketOf(sb, data.tenantId, data.ticketId);
    let label = data.ref;
    if (data.kind === "whatsapp_group") {
      const { data: g } = await sb.from("community_groups").select("id,name").eq("tenant_id", data.tenantId).eq("id", data.ref).maybeSingle();
      if (!g) throw new Error("Grupo não pertence a esta empresa");
      label = g.name;
    } else if (data.kind === "conversation") {
      const { data: c } = await sb.from("conversations").select("id,title,chat_key,contact_id").eq("tenant_id", data.tenantId).eq("id", data.ref).maybeSingle();
      if (!c) throw new Error("Conversa não pertence a esta empresa");
      label = c.title ?? c.chat_key;
    } else if (data.kind === "email") {
      // só e-mails já cadastrados no contato do ticket; estar no From não dá acesso ao histórico
      const { data: idn } = t.contact_id ? await sb.from("contact_identities").select("normalized_value").eq("tenant_id", data.tenantId).eq("contact_id", t.contact_id).eq("channel", "email").eq("normalized_value", data.ref.toLowerCase()) : { data: [] };
      if (!idn?.length) throw new Error("E-mail não pertence ao contato do ticket");
      label = data.ref.toLowerCase();
    } else throw new Error("Tipo inválido");
    const { error } = await sb.from("ticket_links").insert({ tenant_id: data.tenantId, ticket_id: t.id, kind: data.kind, ref: data.kind === "email" ? data.ref.toLowerCase() : data.ref, label });
    if (error && error.code !== "23505") throw new Error(error.message);
    return { ok: true };
  });

export const addTicketNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId, 64), ticketId: s(i.ticketId, 64), body: s(i.body, 4000) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    if (!data.body) throw new Error("Anotação vazia");
    await ticketOf(sb, data.tenantId, data.ticketId);
    const { error } = await sb.from("ticket_notes").insert({ tenant_id: data.tenantId, ticket_id: data.ticketId, body: data.body, author_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const replyTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId, 64), ticketId: s(i.ticketId, 64), destination: s(i.destination, 20), ref: s(i.ref, 200), body: s(i.body, 4000), key: s(i.key, 64) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    if (!data.body) throw new Error("Resposta vazia");
    if (!/^[\w-]{8,64}$/.test(data.key)) throw new Error("Chave inválida");
    const t = await ticketOf(sb, data.tenantId, data.ticketId);
    const { data: links } = await sb.from("ticket_links").select("kind,ref").eq("tenant_id", data.tenantId).eq("ticket_id", t.id);
    const err = replyTargetError(data.destination, data.ref, (links ?? []) as { kind: Destination; ref: string }[]);
    if (err) throw new Error(err);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rep, error } = await supabaseAdmin.from("ticket_replies").insert({ tenant_id: data.tenantId, ticket_id: t.id, destination: data.destination, ref: data.ref, body: data.body, author_id: context.userId }).select("id").single();
    if (error) throw new Error(error.message);
    let status = "pendente", detail: string | null = null;
    if (data.destination === "email") {
      const { transactionalPromoError, renderSimpleEmail } = await import("./email-core");
      const promo = transactionalPromoError(t.subject, data.body);
      if (promo) throw new Error(promo);
      const { tenantBrand } = await import("./email.server");
      const html = renderSimpleEmail({ title: t.subject, text: data.body, footer: "Resposta ao seu atendimento." }, "", { brand: await tenantBrand(data.tenantId) });
      await supabaseAdmin.from("email_recipients").insert({ tenant_id: data.tenantId, kind: "transacional", purpose: "ticket_atualizado", contact_id: t.contact_id, email: data.ref, idempotency_key: `ticket-${data.key}`, subject: `Re: ${t.subject}`, html, text_body: data.body, related: { ticket_id: t.id }, created_by: context.userId });
      const { data: rec } = await supabaseAdmin.from("email_recipients").select("id").eq("tenant_id", data.tenantId).eq("idempotency_key", `ticket-${data.key}`).single();
      const { processEmailQueue } = await import("./email.server");
      await processEmailQueue(1, rec ? [rec.id] : []);
      const { data: after } = rec ? await supabaseAdmin.from("email_recipients").select("status,reason").eq("id", rec.id).single() : { data: null };
      status = after?.status ?? "pendente"; detail = after?.reason ?? null;
    } else {
      const { enqueue, processOutbox } = await import("./revenue.server");
      if (data.destination === "whatsapp_group") {
        const { data: g } = await sb.from("community_groups").select("chat_key").eq("tenant_id", data.tenantId).eq("id", data.ref).single();
        await enqueue(supabaseAdmin, { tenant_id: data.tenantId, action_key: `ticket:${data.key}`, kind: "group_post", target: g!.chat_key, payload: { text: data.body, ticketId: t.id } });
      } else {
        const { data: c } = await sb.from("conversations").select("id,chat_key").eq("tenant_id", data.tenantId).eq("id", data.ref).single();
        const { data: msg } = await supabaseAdmin.from("messages").insert({ tenant_id: data.tenantId, conversation_id: c!.id, from_me: true, sent_by: "Suporte", body: data.body, status: "pendente" }).select("id").single();
        await enqueue(supabaseAdmin, { tenant_id: data.tenantId, action_key: `ticket:${data.key}`, kind: "manual", target: c!.chat_key, conversation_id: c!.id, payload: { text: data.body, messageId: msg?.id, conversationId: c!.id } });
      }
      await processOutbox(5);
      const { data: ob } = await supabaseAdmin.from("outbox").select("status,error").eq("tenant_id", data.tenantId).eq("action_key", `ticket:${data.key}`).maybeSingle();
      status = ob?.status ?? "pendente"; detail = ob?.error ?? null;
    }
    await supabaseAdmin.from("ticket_replies").update({ status, detail }).eq("id", rep.id);
    const patch: Database["public"]["Tables"]["tickets"]["Update"] = { status: t.status === "aberto" || t.status === "reaberto" ? "em_andamento" : t.status };
    const { data: cur } = await sb.from("tickets").select("first_response_at").eq("id", t.id).single();
    if (!cur?.first_response_at) patch.first_response_at = new Date().toISOString();
    await sb.from("tickets").update(patch).eq("id", t.id);
    return { status, detail };
  });

export const createTicketFromGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: s(i.tenantId, 64), groupId: s(i.groupId, 64), subject: s(i.subject, 200), quote: s(i.quote, 2000), contactId: s(i.contactId, 64) || null, priority: ["baixa", "media", "alta", "urgente"].includes(i.priority as string) ? (i.priority as string) : "media" }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const { data: g } = await sb.from("community_groups").select("id,name").eq("tenant_id", data.tenantId).eq("id", data.groupId).maybeSingle();
    if (!g) throw new Error("Grupo não pertence a esta empresa");
    if (!data.contactId) throw new Error("Escolha o contato do ticket");
    { const { data: c } = await sb.from("contacts").select("id").eq("tenant_id", data.tenantId).eq("id", data.contactId).maybeSingle(); if (!c) throw new Error("Contato inválido"); }
    const { data: t, error } = await sb.from("tickets").insert({ tenant_id: data.tenantId, contact_id: data.contactId!, subject: data.subject || `Suporte · ${g.name}`, priority: data.priority, sla_due_at: new Date(Date.now() + (SLA_HOURS[data.priority] ?? 24) * 3600000).toISOString() }).select("id").single();
    if (error) throw new Error(error.message);
    await sb.from("ticket_links").insert({ tenant_id: data.tenantId, ticket_id: t.id, kind: "whatsapp_group", ref: g.id, label: g.name });
    if (data.quote) await sb.from("ticket_notes").insert({ tenant_id: data.tenantId, ticket_id: t.id, body: `Mensagem de origem no grupo “${g.name}”:\n${data.quote}`, author_id: context.userId });
    return { id: t.id };
  });

// ---------- Indicadores consolidados dos grupos de suporte (Suporte + Visão geral usam a mesma função) ----------
export type SupportOverview = {
  groups: number;
  groupsAnalyzed: number;
  messagesAnalyzed: number;
  averageMessagesPerGroup: number | null;
  pending: { text: string; sender: string | null; at: string; group: string }[];
  sentiment: { positive: number; neutral: number; negative: number } | null;
  alertGroups: { id: string; name: string; reason: string }[];
  resolutionRate: number | null;
  responseRate: number | null;
  problems: { text: string; groups: number; count: number }[];
  solutions: { text: string; groups: number; detail: string | null }[];
  updatedAt: string;
};

async function supportGroupsOf(sb: DB, tenantId: string) {
  const { data } = await sb.from("community_groups").select("id,chat_key,name").eq("tenant_id", tenantId).eq("category", "suporte").limit(60);
  return (data ?? []).filter((g) => g.chat_key) as { id: string; chat_key: string; name: string | null }[];
}

export const getSupportOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenantId: string; refresh?: boolean }) => ({ tenantId: s(d.tenantId, 40), refresh: !!d.refresh }))
  .handler(async ({ data, context }): Promise<SupportOverview> => {
    const sb = context.supabase as DB;
    await access(sb, data.tenantId);
    const groups = await supportGroupsOf(sb, data.tenantId);
    const { data: teamConnections, error: teamError } = await sb.from("integrations").select("phone").eq("tenant_id", data.tenantId).not("phone", "is", null);
    if (teamError) throw new Error(teamError.message);
    const teamPhones = (teamConnections ?? []).flatMap((x) => x.phone ? [x.phone] : []);
    const { getSupportInsightsImpl } = await import("./support-insights.server");
    const { pct, supportGroupAlert, mergeCommon } = await import("./mvp-insights");
    const { data: conversations, error: conversationError } = groups.length
      ? await sb.from("conversations").select("id,chat_key").eq("tenant_id", data.tenantId).in("chat_key", groups.map((g) => g.chat_key)).eq("is_group", true).limit(120)
      : { data: [], error: null };
    if (conversationError) throw new Error(conversationError.message);
    const convByKey = new Map((conversations ?? []).map((c) => [c.chat_key, c.id]));
    const res: { g: (typeof groups)[number]; r: Awaited<ReturnType<typeof getSupportInsightsImpl>> }[] = [];
    // Mesma fonte da ficha do grupo; o hash poupa IA se as mensagens não mudaram.
    for (let i = 0; i < groups.length; i += 4) {
      res.push(...(await Promise.all(groups.slice(i, i + 4).map(async (g, j) => {
        const conversationId = convByKey.get(g.chat_key);
        const { data: rows, error } = conversationId
          ? await sb.from("messages").select("body,sender_name,sender_phone,from_me,sent_at").eq("tenant_id", data.tenantId).eq("conversation_id", conversationId).eq("internal_note", false).gte("sent_at", new Date(Date.now() - 7 * 86400000).toISOString()).order("sent_at", { ascending: false }).limit(300)
          : { data: [], error: null };
        if (error) throw new Error(error.message);
        const messages = (rows ?? []).filter((m) => m.body?.trim()).reverse();
        return { g, r: await getSupportInsightsImpl(g.chat_key, 7, data.refresh && i + j < 8, { messages, userId: context.userId, sourceId: `${data.tenantId}:${g.id}`, teamPhones }) };
      }))));
    }
    const ok = res.filter((x) => x.r.analyzed > 0);
    const withMood = ok.filter((x) => !x.r.error && x.r.sentiment.positive + x.r.sentiment.neutral + x.r.sentiment.negative > 0);
    const total = withMood.reduce((a, x) => a + x.r.analyzed, 0);
    const w = (k: "positive" | "neutral" | "negative") => Math.round(withMood.reduce((a, x) => a + x.r.sentiment[k] * x.r.analyzed, 0) / total);
    const now = new Date();
    const alertGroups = ok.flatMap((x) => {
      const oldest = x.r.pending[0]?.at ?? null;
      if (!supportGroupAlert({ negative: x.r.sentiment.negative, critical: x.r.criticalUsers.length, oldestPendingAt: oldest }, now)) return [];
      const why = x.r.sentiment.negative >= 30 ? `humor negativo ${x.r.sentiment.negative}%` : x.r.criticalUsers.length ? `${x.r.criticalUsers.length} usuário(s) crítico(s)` : "pergunta sem resposta há mais de 4h";
      return [{ id: x.g.chat_key, name: x.g.name ?? "Grupo", reason: why }];
    });
    const sum = (k: "questions" | "answered" | "resolved") => ok.reduce((a, x) => a + x.r[k], 0);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ids = groups.map((g) => g.chat_key);
    const { data: pb } = ids.length
      ? await supabaseAdmin.from("group_playbook_items").select("group_id,kind,title,content").in("group_id", ids).neq("status", "descartado").in("kind", ["problema", "faq"]).limit(1000)
      : { data: [] as { group_id: string; kind: string; title: string; content: string }[] };
    const problems = mergeCommon([
      ...ok.flatMap((x) => x.r.frictionTopics.map((t) => ({ text: t.topic, group: x.g.chat_key }))),
      ...(pb ?? []).filter((p) => p.kind === "problema").map((p) => ({ text: p.title, group: p.group_id })),
    ]);
    const solutions = mergeCommon((pb ?? []).map((p) => ({ text: p.title, group: p.group_id, detail: p.content })));
    return {
      groups: groups.length,
      groupsAnalyzed: ok.length,
      messagesAnalyzed: ok.reduce((a, x) => a + x.r.analyzed, 0),
      averageMessagesPerGroup: ok.length ? Math.round(ok.reduce((a, x) => a + x.r.analyzed, 0) / ok.length * 10) / 10 : null,
      pending: ok.flatMap((x) => x.r.pending.map((p) => ({ ...p, group: x.g.name ?? "Grupo" }))).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 12),
      sentiment: total ? { positive: w("positive"), neutral: w("neutral"), negative: w("negative") } : null,
      alertGroups,
      resolutionRate: pct(sum("resolved"), sum("answered")),
      responseRate: pct(sum("answered"), sum("questions")),
      problems: problems.map(({ text, groups, count }) => ({ text, groups, count })),
      solutions: solutions.map(({ text, groups, detail }) => ({ text, groups, detail })),
      updatedAt: now.toISOString(),
    };
  });

/** Playbook "Geral": cruza os playbooks de todos os grupos de suporte e junta problemas iguais. */
export const getGeneralPlaybook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenantId: string }) => ({ tenantId: s(d.tenantId, 40) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase as DB;
    await access(sb, data.tenantId);
    const groups = await supportGroupsOf(sb, data.tenantId);
    if (!groups.length) return { items: [] as { text: string; groups: number; count: number; detail: string | null }[], groups: 0 };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { mergeCommon } = await import("./mvp-insights");
    const { data: pb } = await supabaseAdmin.from("group_playbook_items").select("group_id,kind,title,content").in("group_id", groups.map((g) => g.chat_key)).neq("status", "descartado").in("kind", ["problema", "faq", "escalar"]).limit(2000);
    return { items: mergeCommon((pb ?? []).map((p) => ({ text: p.title, group: p.group_id, detail: p.content })), 40), groups: groups.length };
  });

// ---------- Comunicado urgente para os grupos de suporte ----------
// Vai pela fila (outbox, kind group_post) com envios espaçados; a tela acompanha e destrava a fila.
async function canBroadcast(sb: DB, tenantId: string) {
  await access(sb, tenantId);
  const { data } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor", "atendente"] });
  if (!data) throw new Error("Seu papel não permite enviar comunicados");
}
export const sendUrgentNotice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; chatKeys: string[]; text: string; batch: string }) => {
    if (!/^[\w-]{8,64}$/.test(i?.batch ?? "")) throw new Error("Envio inválido");
    return { tenantId: s(i?.tenantId, 64), chatKeys: Array.isArray(i?.chatKeys) ? i.chatKeys.map((k) => s(k, 120)) : [], text: typeof i?.text === "string" ? i.text : "", batch: i.batch };
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await canBroadcast(sb, data.tenantId);
    const { urgentNoticePlan } = await import("./support-core");
    const plan = urgentNoticePlan(data.chatKeys, data.text);
    if ("error" in plan) throw new Error(plan.error);
    // só grupos desta empresa, monitorados e classificados como suporte
    const { data: groups } = await sb.from("community_groups").select("chat_key,name").eq("tenant_id", data.tenantId).eq("monitored", true).eq("category", "suporte").in("chat_key", plan.sends.map((x) => x.chatKey));
    const allowed = new Set((groups ?? []).map((g) => g.chat_key));
    const sends = plan.sends.filter((x) => allowed.has(x.chatKey));
    if (!sends.length) throw new Error("Nenhum grupo de suporte válido selecionado");
    const { data: prof } = await sb.from("profiles").select("display_name,email").eq("id", context.userId).maybeSingle();
    const who = prof?.display_name || prof?.email || "Equipe";
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { enqueue, processOutbox } = await import("./revenue.server");
    const { data: convs } = await db.from("conversations").select("id,chat_key,integration_id").eq("tenant_id", data.tenantId).eq("is_group", true).in("chat_key", sends.map((x) => x.chatKey));
    for (const x of sends) {
      const conv = (convs ?? []).find((c) => c.chat_key === x.chatKey);
      let messageId: string | undefined;
      if (conv) {
        const { data: m } = await db.from("messages").insert({ tenant_id: data.tenantId, conversation_id: conv.id, integration_id: conv.integration_id, from_me: true, sent_by: who, body: plan.text, status: "pendente" }).select("id").single();
        messageId = m?.id;
      }
      await enqueue(db, { tenant_id: data.tenantId, action_key: `urgent:${data.batch}:${x.chatKey}`, kind: "group_post", target: x.chatKey, conversation_id: conv?.id ?? null, run_at: x.runAt, payload: { text: plan.text, ...(messageId ? { messageId } : {}), urgent: true } });
    }
    await processOutbox(3);
    return { queued: sends.length, skipped: plan.sends.length - sends.length };
  });

export const urgentNoticeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; batch: string }) => {
    if (!/^[\w-]{8,64}$/.test(i?.batch ?? "")) throw new Error("Envio inválido");
    return { tenantId: s(i?.tenantId, 64), batch: i.batch };
  })
  .handler(async ({ data, context }) => {
    await canBroadcast(context.supabase, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { processOutbox } = await import("./revenue.server");
    await processOutbox(3); // destrava os envios que já chegaram na hora, mesmo sem a rotina do servidor
    const { data: rows } = await db.from("outbox").select("status,error").eq("tenant_id", data.tenantId).like("action_key", `urgent:${data.batch}:%`);
    const by: Record<string, number> = {};
    for (const r of rows ?? []) by[r.status] = (by[r.status] ?? 0) + 1;
    const errors = [...new Set((rows ?? []).filter((r) => r.status === "falhou" || r.status === "suprimido").map((r) => r.error).filter(Boolean))].slice(0, 3);
    return { total: rows?.length ?? 0, sent: by["enviado"] ?? 0, pending: (by["pendente"] ?? 0) + (by["enviando"] ?? 0), failed: (by["falhou"] ?? 0) + (by["suprimido"] ?? 0) + (by["incerto"] ?? 0), errors };
  });

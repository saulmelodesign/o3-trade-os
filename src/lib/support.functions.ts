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
      const html = renderSimpleEmail({ title: t.subject, text: data.body, footer: "Resposta ao seu atendimento." });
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

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_BOOKING, cleanClosers, closerRules, generateSlots, type BookingRules, type CloserConfig } from "./revenue-core";
import { idSchema } from "./ids";

// Agenda por closer: quem recebe reuniões (tenants.settings.closers), horários livres de cada um e o agendamento
// feito de dentro da conversa (reaproveita scheduleInviteCore: convite .ics, WhatsApp/e-mail e lembretes).
type SB = import("@supabase/supabase-js").SupabaseClient;
const ctxSb = (c: unknown) => (c as { supabase: SB }).supabase;
const ACTIVE = ["reserva", "confirmado", "solicitado"];

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

async function member(context: unknown, tenantId: string, manage = false) {
  const sb = ctxSb(context);
  const { data: ok } = await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (!ok) throw new Error("Sem acesso a esta empresa");
  if (manage) {
    const { data: m } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!m) throw new Error("Somente administradores e gestores");
  }
}

async function loadSettings(tenantId: string) {
  const db = await admin();
  const { data: t } = await db.from("tenants").select("timezone,settings").eq("id", tenantId).single();
  const settings = (t?.settings as Record<string, unknown> | null) ?? {};
  const rules = { ...DEFAULT_BOOKING, ...(settings.booking as object), timezone: t?.timezone || "America/Sao_Paulo" } as BookingRules;
  return { db, settings, rules, closers: cleanClosers(settings.closers) };
}

/** Equipe ativa (exceto atendentes), com nome e foto, para escolher quem é closer. */
async function team(db: Awaited<ReturnType<typeof admin>>, tenantId: string) {
  const { data: ms } = await db.from("memberships").select("id,user_id,role").eq("tenant_id", tenantId).eq("status", "active").neq("role", "atendente");
  const ids = (ms ?? []).map((m) => m.user_id);
  const { data: ps } = ids.length ? await db.from("profiles").select("id,display_name,email,avatar_url").in("id", ids) : { data: [] };
  return (ms ?? []).map((m) => { const p = (ps ?? []).find((x) => x.id === m.user_id); return { membershipId: m.id, role: m.role, name: p?.display_name || p?.email?.split("@")[0] || "Sem nome", avatar: p?.avatar_url ?? null }; });
}

export const getClosersConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema }).parse(i))
  .handler(async ({ data, context }) => {
    await member(context, data.tenantId, true);
    const { db, closers, rules } = await loadSettings(data.tenantId);
    return { team: await team(db, data.tenantId), closers, rules };
  });

export const saveClosersConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, closers: z.array(z.record(z.string(), z.unknown())).max(50) }).parse(i))
  .handler(async ({ data, context }) => {
    await member(context, data.tenantId, true);
    const { db, settings } = await loadSettings(data.tenantId);
    const valid = new Set((await team(db, data.tenantId)).map((t) => t.membershipId));
    const closers = cleanClosers(data.closers).filter((c) => valid.has(c.membershipId));
    const { error } = await db.from("tenants").update({ settings: { ...settings, closers } as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return closers;
  });

async function slotsFor(tenantId: string, date: string, ignoreId?: string) {
  const { db, rules, closers } = await loadSettings(tenantId);
  const active = closers.filter((c) => c.enabled);
  const people = (await team(db, tenantId)).filter((t) => active.some((c) => c.membershipId === t.membershipId));
  const from = new Date(new Date(date + "T00:00:00Z").getTime() - 86400000).toISOString();
  const to = new Date(new Date(date + "T00:00:00Z").getTime() + 2 * 86400000).toISOString();
  const { data: busy } = active.length ? await db.from("appointments").select("id,owner_membership_id,starts_at,ends_at").eq("tenant_id", tenantId).in("status", ACTIVE).in("owner_membership_id", active.map((c) => c.membershipId)).gte("starts_at", from).lte("starts_at", to) : { data: [] };
  return { rules, list: people.map((p) => {
    const cfg = active.find((c) => c.membershipId === p.membershipId) as CloserConfig;
    const mine = (busy ?? []).filter((b) => b.owner_membership_id === p.membershipId && b.id !== ignoreId).map((b) => ({ start: new Date(b.starts_at), end: new Date(b.ends_at) }));
    return { ...p, slots: generateSlots(date, closerRules(rules, cfg), mine).map((s) => s.toISOString()) };
  }) };
}

/** Horários livres de cada closer no dia (no fuso da empresa). */
export const closerSlots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(i))
  .handler(async ({ data, context }) => {
    await member(context, data.tenantId);
    const r = await slotsFor(data.tenantId, data.date);
    return { timezone: r.rules.timezone, duration: r.rules.duration, closers: r.list };
  });

/**
 * Agendamento único (conversa ou página Agenda): closer + horário livre dele.
 * Com conversa individual → convite .ics, WhatsApp/e-mail e lembretes (notify). Sem conversa → só registra na agenda.
 * Com appointmentId → remarca a mesma reunião (pode trocar de closer).
 */
export const bookWithCloser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    tenantId: idSchema, conversationId: idSchema.optional(), contactId: idSchema.optional(), appointmentId: idSchema.optional(), dealId: idSchema.nullish(),
    closerId: idSchema, startsAt: z.string().datetime(), notify: z.boolean(), meetingUrl: z.string().max(500).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await member(context, data.tenantId);
    const sb = ctxSb(context);
    // tudo lido pelo cliente com RLS: vendedor só agenda nas conversas/contatos que enxerga
    const { data: appt } = data.appointmentId ? await sb.from("appointments").select("id,conversation_id,contact_id,status,version").eq("tenant_id", data.tenantId).eq("id", data.appointmentId).maybeSingle() : { data: null };
    if (data.appointmentId && !appt) throw new Error("Reunião não encontrada");
    if (appt && !ACTIVE.includes(appt.status)) throw new Error("Essa reunião não está ativa; crie uma nova");
    const contactId = data.contactId ?? appt?.contact_id ?? null;
    let convId = data.conversationId ?? appt?.conversation_id ?? null;
    if (!convId && contactId && !appt) {
      const { data: c } = await sb.from("conversations").select("id").eq("tenant_id", data.tenantId).eq("contact_id", contactId).eq("is_group", false).order("last_message_at", { ascending: false }).limit(1).maybeSingle();
      convId = c?.id ?? null;
    }
    const { data: conv } = convId ? await sb.from("conversations").select("id,title,contact:contacts(name)").eq("tenant_id", data.tenantId).eq("id", convId).maybeSingle() : { data: null };
    if (convId && !conv) throw new Error("Conversa não encontrada");
    const { data: contact } = contactId ? await sb.from("contacts").select("id,name").eq("tenant_id", data.tenantId).eq("id", contactId).maybeSingle() : { data: null };
    if (!conv && !contact) throw new Error("Escolha o lead");

    const { rules, list } = await slotsFor(data.tenantId, new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(data.startsAt)), appt?.id);
    const closer = list.find((c) => c.membershipId === data.closerId);
    if (!closer) throw new Error("Essa pessoa não está recebendo reuniões");
    if (!closer.slots.includes(new Date(data.startsAt).toISOString())) throw new Error("Esse horário não está mais livre. Escolha outro.");
    const contactName = (conv?.contact as { name?: string } | null)?.name || contact?.name || conv?.title || "contato";
    const title = `Reunião ${contactName} · ${closer.name}`;
    const friendly = (e: Error): never => { throw new Error(/agendamento local nesse horário|23505|duplicate/.test(e.message) ? `${closer.name.split(" ")[0]} já tem reunião nesse horário. Escolha outro.` : e.message); };

    if (conv) {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: rules.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(data.startsAt));
      const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
      const { data: prof } = await sb.from("profiles").select("display_name,email").eq("id", (context as { userId: string }).userId).maybeSingle();
      const { scheduleInviteCore } = await import("./invites.server");
      const r = await scheduleInviteCore(await admin(), {
        tenantId: data.tenantId, conversationId: conv.id, appointmentId: appt && appt.conversation_id === conv.id ? appt.id : undefined,
        date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}`, durationMin: rules.duration, title, meetingUrl: data.meetingUrl,
        ownerMembershipId: closer.membershipId, notify: data.notify, actor: prof?.display_name || prof?.email || "Equipe",
      }).catch(friendly);
      return { ...r, closer: closer.name, startsAt: data.startsAt, invited: data.notify };
    }

    // lead sem conversa no WhatsApp: registra na agenda interna, sem convite
    const db = await admin();
    const start = new Date(data.startsAt), end = new Date(start.getTime() + rules.duration * 60000);
    const fields = { title, starts_at: start.toISOString(), ends_at: end.toISOString(), owner_membership_id: closer.membershipId, meeting_url: data.meetingUrl?.trim() || null, updated_at: new Date().toISOString() };
    if (appt) {
      const { error } = await db.from("appointments").update({ ...fields, status: "confirmado", version: appt.version + 1 }).eq("id", appt.id);
      if (error) friendly(new Error(error.code === "23505" ? "23505" : error.message));
      await db.from("jobs").update({ status: "cancelado" }).eq("tenant_id", data.tenantId).eq("status", "pendente").contains("payload", { appointmentId: appt.id });
      return { appointmentId: appt.id, closer: closer.name, startsAt: data.startsAt, invited: false };
    }
    const { newPublicToken } = await import("./ics");
    const { data: ins, error } = await db.from("appointments").insert({ ...fields, tenant_id: data.tenantId, contact_id: contact!.id, deal_id: data.dealId ?? null, status: "confirmado", calendar_mode: "interno", version: 1, public_token: newPublicToken(), token_expires_at: new Date(end.getTime() + 30 * 86400000).toISOString(), description: "Agendado pela Agenda (lead sem conversa no WhatsApp)." }).select("id").single();
    if (error) friendly(new Error(error.code === "23505" ? "23505" : error.message));
    return { appointmentId: ins!.id, closer: closer.name, startsAt: data.startsAt, invited: false };
  });

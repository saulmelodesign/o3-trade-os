// Convites de agenda: grava no mesmo appointments do CRM, gera link/.ics e entrega por canal com idempotência.
import { buildIcs, fmtSaoPaulo, inviteActionKey, newPublicToken, planDelivery, saoPauloToUtc, type InviteChannel, type InviteKind, type InviteRecipient } from "./ics";
import { EMAIL_TEST_FROM, EMAIL_TEST_TO } from "./email-core";

type DB = any;
export function publicBase() {
  return (process.env.LOVABLE_PROJECT_URL ?? "https://project--12b3cc87-37fe-4181-928b-c80463c534cd-dev.lovable.app").replace(/\/$/, "");
}
export function inviteLink(token: string) { return `${publicBase()}/convite/${token}`; }

export function icsForAppointment(ap: { id: string; version: number; starts_at: string; ends_at: string; title: string; description?: string | null; location?: string | null; meeting_url?: string | null; status: string; updated_at?: string }) {
  return buildIcs({ uid: `${ap.id}@o3-trade-os`, sequence: ap.version - 1, start: new Date(ap.starts_at), end: new Date(ap.ends_at), stamp: new Date(ap.updated_at ?? Date.now()), title: ap.title, description: ap.description, location: ap.location, url: ap.meeting_url, cancelled: ap.status === "cancelado" });
}

type ScheduleIn = { tenantId: string; conversationId: string; date: string; time: string; durationMin: number; title: string; location?: string | null; meetingUrl?: string | null; appointmentId?: string | null; actor: string; notify?: boolean; ownerMembershipId?: string | null };

export async function scheduleInviteCore(db: DB, i: ScheduleIn) {
  const { data: conv } = await db.from("conversations").select("id,tenant_id,contact_id,chat_key,is_group,integration_id").eq("id", i.conversationId).eq("tenant_id", i.tenantId).maybeSingle();
  if (!conv) throw new Error("Conversa não encontrada nesta empresa");
  if (conv.is_group) throw new Error("Convites só em conversas individuais");
  const dur = Math.round(Number(i.durationMin));
  if (!(dur >= 15 && dur <= 480)) throw new Error("Duração entre 15 e 480 minutos");
  const start = saoPauloToUtc(i.date, i.time);
  const end = new Date(start.getTime() + dur * 60000);
  if (start.getTime() < Date.now() - 5 * 60000) throw new Error("Escolha um horário futuro");
  const { data: integ } = await db.from("integrations").select("owner_membership_id").eq("id", conv.integration_id).maybeSingle();
  const owner = i.ownerMembershipId ?? integ?.owner_membership_id ?? null;
  const fields = { title: i.title.trim().slice(0, 120) || "Reunião", starts_at: start.toISOString(), ends_at: end.toISOString(), location: i.location?.trim() || null, meeting_url: i.meetingUrl?.trim() || null, updated_at: new Date().toISOString() };

  let ap: Record<string, any>; let kind: InviteKind;
  if (i.appointmentId) {
    const { data: old } = await db.from("appointments").select("*").eq("id", i.appointmentId).eq("tenant_id", i.tenantId).eq("conversation_id", conv.id).maybeSingle();
    if (!old) throw new Error("Agendamento não encontrado nesta conversa");
    if (old.status === "cancelado") throw new Error("Agendamento cancelado; crie um novo");
    const { data: upd, error } = await db.from("appointments").update({ ...fields, ...(i.ownerMembershipId ? { owner_membership_id: i.ownerMembershipId } : {}), version: old.version + 1, status: "confirmado", token_expires_at: new Date(end.getTime() + 30 * 86400000).toISOString() }).eq("id", old.id).select("*").single();
    if (error) throw new Error(error.message);
    await invalidateOld(db, i.tenantId, old.id, old.version);
    ap = upd; kind = "remarcacao";
  } else {
    // repetir o mesmo pedido não cria outro agendamento
    const { data: same } = await db.from("appointments").select("*").eq("tenant_id", i.tenantId).eq("conversation_id", conv.id).eq("starts_at", fields.starts_at).eq("status", "confirmado").maybeSingle();
    if (same) ap = same;
    else {
      const { data: ins, error } = await db.from("appointments").insert({ ...fields, tenant_id: i.tenantId, contact_id: conv.contact_id, conversation_id: conv.id, owner_membership_id: owner, status: "confirmado", calendar_mode: "interno", version: 1, public_token: newPublicToken(), token_expires_at: new Date(end.getTime() + 30 * 86400000).toISOString(), description: `Agendado por ${i.actor} pela conversa no WhatsApp.` }).select("*").single();
      if (error) throw new Error(error.code === "23505" ? "Já existe um agendamento local nesse horário. Escolha outro." : error.message);
      ap = ins;
    }
    kind = "convite";
  }
  const { data: overlap } = await db.from("appointments").select("id").eq("tenant_id", i.tenantId).eq("status", "confirmado").neq("id", ap.id).lt("starts_at", fields.ends_at).gt("ends_at", fields.starts_at).limit(1);
  // notify=false: só registra na agenda (sem convite nem lembretes para o contato)
  if (i.notify === false) return { appointmentId: ap.id, version: ap.version, link: inviteLink(ap.public_token), localConflict: !!overlap?.length, deliveries: [] };
  await scheduleReminders(db, ap, conv.chat_key);
  const deliveries = await dispatchInvite(db, ap, conv, kind);
  return { appointmentId: ap.id, version: ap.version, link: inviteLink(ap.public_token), localConflict: !!overlap?.length, deliveries };
}

export async function cancelInviteCore(db: DB, tenantId: string, conversationId: string, appointmentId: string) {
  const { data: conv } = await db.from("conversations").select("id,contact_id,chat_key,is_group,integration_id,tenant_id").eq("id", conversationId).eq("tenant_id", tenantId).maybeSingle();
  if (!conv) throw new Error("Conversa não encontrada nesta empresa");
  const { data: old } = await db.from("appointments").select("*").eq("id", appointmentId).eq("tenant_id", tenantId).eq("conversation_id", conv.id).maybeSingle();
  if (!old || old.status === "cancelado") throw new Error("Agendamento não encontrado ou já cancelado");
  const { data: ap } = await db.from("appointments").update({ status: "cancelado", version: old.version + 1, updated_at: new Date().toISOString() }).eq("id", old.id).select("*").single();
  await invalidateOld(db, tenantId, old.id, old.version);
  return { deliveries: await dispatchInvite(db, ap, conv, "cancelamento") };
}

/** Remarcar/cancelar: lembretes e envios pendentes das versões antigas não saem mais. */
async function invalidateOld(db: DB, tenantId: string, apptId: string, oldVersion: number) {
  await db.from("jobs").update({ status: "cancelado", error: "agendamento alterado" }).eq("tenant_id", tenantId).eq("status", "pendente").contains("payload", { appointmentId: apptId });
  await db.from("outbox").update({ status: "cancelado", error: "versão substituída" }).eq("tenant_id", tenantId).eq("status", "pendente").like("action_key", `invite:${apptId}:v%`).not("action_key", "like", `invite:${apptId}:v${oldVersion + 1}:%`);
  await db.from("appointment_deliveries").update({ status: "cancelado", reason: "versão substituída", updated_at: new Date().toISOString() }).eq("appointment_id", apptId).lte("version", oldVersion).in("status", ["pendente", "pendencia"]);
}

async function scheduleReminders(db: DB, ap: Record<string, any>, phone: string) {
  const start = new Date(ap.starts_at).getTime();
  const rows = [1440, 60].map((m) => ({ m, at: start - m * 60000 })).filter((r) => r.at > Date.now() + 60000).map((r) => ({
    tenant_id: ap.tenant_id, kind: "reminder", exec_key: `rem:${ap.id}:v${ap.version}:${r.m}`, run_at: new Date(r.at).toISOString(),
    payload: { appointmentId: ap.id, version: ap.version, contactId: ap.contact_id, conversationId: ap.conversation_id, target: phone, text: `Lembrete: ${ap.title} em ${fmtSaoPaulo(new Date(ap.starts_at))} (horário de Brasília).` },
  }));
  if (rows.length) await db.from("jobs").upsert(rows, { onConflict: "tenant_id,exec_key", ignoreDuplicates: true });
}

function messageFor(kind: InviteKind, ap: Record<string, any>) {
  const when = fmtSaoPaulo(new Date(ap.starts_at));
  if (kind === "cancelamento") return `Reunião cancelada: ${ap.title} (${when}). Se já adicionou à agenda, remova o evento.`;
  const head = kind === "remarcacao" ? "Reunião remarcada" : "Reunião confirmada";
  const extra = kind === "remarcacao" ? "\nSe já tinha adicionado à agenda, baixe o convite de novo para atualizar." : "";
  return `${head}: ${ap.title}\n${when} (horário de Brasília)${ap.meeting_url ? `\nLink: ${ap.meeting_url}` : ""}\nAdicionar à agenda: ${inviteLink(ap.public_token)}${extra}`;
}

async function dispatchInvite(db: DB, ap: Record<string, any>, conv: Record<string, any>, kind: InviteKind) {
  // destinatários e endereços conhecidos
  const { data: email } = conv.contact_id ? await db.from("contact_identities").select("normalized_value").eq("tenant_id", ap.tenant_id).eq("channel", "email").eq("contact_id", conv.contact_id).limit(1) : { data: [] };
  const { data: integs } = await db.from("integrations").select("id,is_central,status,paused,mode,phone,owner_membership_id").eq("tenant_id", ap.tenant_id);
  const convInteg = (integs ?? []).find((x: any) => x.id === conv.integration_id);
  const central = (integs ?? []).find((x: any) => x.is_central);
  const up = (x: any) => !!x && !x.paused && (x.mode === "demo" || x.status === "conectado");
  let sellerEmail: string | null = null, sellerPhone: string | null = null;
  if (ap.owner_membership_id) {
    const { data: m } = await db.from("memberships").select("user_id").eq("id", ap.owner_membership_id).maybeSingle();
    if (m) { const { data: u } = await db.auth.admin.getUserById(m.user_id); sellerEmail = u?.user?.email ?? null; }
    sellerPhone = (integs ?? []).find((x: any) => x.owner_membership_id === ap.owner_membership_id)?.phone ?? null;
  }
  const plan: { recipient: InviteRecipient; channel: InviteChannel; address: string | null; via: any }[] = [
    { recipient: "cliente", channel: "whatsapp", address: conv.chat_key, via: convInteg },
    { recipient: "cliente", channel: "email", address: email?.[0]?.normalized_value ?? null, via: null },
    { recipient: "vendedor", channel: "whatsapp", address: ap.owner_membership_id ? sellerPhone : null, via: central },
    { recipient: "vendedor", channel: "email", address: ap.owner_membership_id ? sellerEmail : null, via: null },
  ];
  const text = messageFor(kind, ap);
  const out: { recipient: string; channel: string; status: string; reason: string | null }[] = [];
  for (const d of plan) {
    const pl = planDelivery(d.channel, d.address, { allowedEmail: EMAIL_TEST_TO, whatsappAvailable: d.channel === "whatsapp" ? up(d.via) : true });
    const reason = !d.address && d.recipient === "vendedor" && !ap.owner_membership_id ? "Sem vendedor responsável" : pl.reason;
    const { data: row } = await db.from("appointment_deliveries").upsert({ tenant_id: ap.tenant_id, appointment_id: ap.id, version: ap.version, recipient: d.recipient, channel: d.channel, kind, status: pl.status, reason }, { onConflict: "appointment_id,version,recipient,channel,kind", ignoreDuplicates: true }).select("id,status,reason");
    if (!row?.length) { out.push({ recipient: d.recipient, channel: d.channel, status: "já registrado", reason: null }); continue; } // repetição: não reenvia
    out.push({ recipient: d.recipient, channel: d.channel, status: pl.status, reason });
    if (pl.status !== "pendente") continue;
    if (d.channel === "whatsapp") {
      const { enqueue } = await import("./revenue.server");
      await enqueue(db, { tenant_id: ap.tenant_id, action_key: inviteActionKey(ap.id, ap.version, d.recipient, "whatsapp", kind), kind: "notificacao", target: String(d.address).replace(/\D/g, ""), conversation_id: d.recipient === "cliente" ? conv.id : null, payload: { text, deliveryId: row[0].id, integrationId: d.via?.id ?? null } });
    } else {
      const r = await sendInviteEmail(String(d.address), kind, ap, text, inviteActionKey(ap.id, ap.version, d.recipient, "email", kind));
      await db.from("appointment_deliveries").update({ status: r.ok ? "aceito" : "falhou", reason: r.ok ? "Aceito pelo provedor (não confirma entrega)" : r.error, provider_id: r.id ?? null, updated_at: new Date().toISOString() }).eq("id", row[0].id);
      out[out.length - 1].status = r.ok ? "aceito" : "falhou";
    }
  }
  return out;
}

async function sendInviteEmail(to: string, kind: InviteKind, ap: Record<string, any>, text: string, key: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (to.trim().toLowerCase() !== EMAIL_TEST_TO) return { ok: false, error: "Bloqueado: modo teste" };
  const lovableKey = process.env["LOVABLE_API_KEY"], resendKey = process.env["RESEND_API_KEY"];
  if (!lovableKey || !resendKey) return { ok: false, error: "E-mail não configurado no servidor" };
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111"><p>${esc(text).replace(/\n/g, "<br>")}</p>${kind !== "cancelamento" ? `<p><a href="${esc(inviteLink(ap.public_token))}" style="display:inline-block;padding:10px 16px;background:#1d4ed8;color:#fff;border-radius:6px;text-decoration:none">Adicionar à agenda</a></p>` : ""}</div>`;
  const ics = icsForAppointment(ap as any);
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(ics)));
  try {
    const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey, "Idempotency-Key": key.slice(0, 250) },
      body: JSON.stringify({ from: EMAIL_TEST_FROM, to: [EMAIL_TEST_TO], subject: kind === "cancelamento" ? `Cancelado: ${ap.title}` : ap.title, html, text, attachments: [{ filename: "convite.ics", content: b64, content_type: "text/calendar; charset=utf-8; method=PUBLISH" }] }),
    });
    const body = await res.text();
    if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 200)}` };
    return { ok: true, id: (JSON.parse(body) as { id?: string }).id };
  } catch { return { ok: false, error: "Falha de rede com o provedor de e-mail" }; }
}

// Z-API webhook receiver. Configure URLs in painel Z-API → Webhooks:
//   Recebido / Enviado / Status / Presença / Notificação →
//   https://project--12b3cc87-37fe-4181-928b-c80463c534cd-dev.lovable.app/api/public/zapi-webhook
//   (use -dev.lovable.app enquanto o app não for publicado; após publicar,
//    pode trocar para project--...lovable.app sem o -dev)
//
// Z-API posts a distinct JSON per event type; we normalise into whatsapp_messages
// + whatsapp_events + whatsapp_reactions.

import { createFileRoute } from "@tanstack/react-router";

type AnyJson = Record<string, unknown>;

function asString(v: unknown): string | null {
  if (typeof v === "string" && v.length) return v;
  return null;
}
function asBool(v: unknown): boolean { return Boolean(v); }
function phoneDigits(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "");
}

async function logEvent(supabaseAdmin: any, eventType: string, instanceId: string | null, payload: AnyJson) {
  try {
    const { error } = await supabaseAdmin.from("whatsapp_events").insert({
      event_type: eventType,
      instance_id: instanceId,
      payload: payload as never,
    } as never);
    if (error) console.error("[zapi-webhook] whatsapp_events insert error:", error);
  } catch (e) {
    console.error("[zapi-webhook] whatsapp_events insert exception:", e);
  }
}

export const Route = createFileRoute("/api/public/zapi-webhook")({
  server: {
    handlers: {
      GET: async () => new Response("Z-API webhook online", { status: 200 }),
      POST: async ({ request }) => {
        let payload: AnyJson;
        try { payload = (await request.json()) as AnyJson; }
        catch { return new Response("invalid json", { status: 400 }); }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const eventType = asString(payload.type) ?? asString(payload.event) ?? "unknown";
        const instanceId = asString(payload.instanceId);

        // Sempre loga o evento (não falha o webhook se der erro)
        await logEvent(supabaseAdmin, eventType, instanceId, payload);

        // ReceivedCallback OR MessageStatusCallback OR NotificationCallback
        const phone = asString(payload.phone) ?? asString(payload.chatId);
        const messageId = asString(payload.messageId) ?? asString(payload.id);
        const fromMe = asBool(payload.fromMe);
        const isGroup = asBool(payload.isGroup) || (phone?.includes("-") ?? false);

        if (eventType.toLowerCase().includes("status")) {
          const status = (asString(payload.status) ?? "").toLowerCase();
          const mapped = status.includes("read") || status.includes("played") ? "read"
            : status.includes("receiv") ? "delivered"
            : status.includes("sent") ? "sent" : null;
          if (messageId && mapped) {
            try {
              const { error } = await supabaseAdmin.from("whatsapp_messages")
                .update({ delivery_status: mapped } as never)
                .eq("message_id", messageId);
              if (error) console.error("[zapi-webhook] status update error:", error);
            } catch (e) {
              console.error("[zapi-webhook] status update exception:", e);
            }
          }
          return Response.json({ ok: true });
        }

        if (eventType.toLowerCase().includes("reaction") || payload.reaction) {
          const reactionValue = asString((payload.reaction as AnyJson)?.value) ?? asString(payload.reaction);
          const targetId = asString((payload.reaction as AnyJson)?.referencedMessage) ?? messageId;
          if (targetId && reactionValue) {
            try {
              const { error } = await supabaseAdmin.from("whatsapp_reactions").insert({
                message_id: targetId, phone: phone ?? "", emoji: reactionValue,
              } as never);
              if (error) console.error("[zapi-webhook] reaction insert error:", error);
            } catch (e) {
              console.error("[zapi-webhook] reaction insert exception:", e);
            }
            try {
              const { error } = await supabaseAdmin.from("whatsapp_messages")
                .update({ reaction: reactionValue } as never).eq("message_id", targetId);
              if (error) console.error("[zapi-webhook] reaction msg update error:", error);
            } catch (e) {
              console.error("[zapi-webhook] reaction msg update exception:", e);
            }
          }
          return Response.json({ ok: true });
        }

        if (eventType.toLowerCase().includes("presence")) {
          return Response.json({ ok: true });
        }

        if (!phone) return Response.json({ ok: true });

        try {
          const { normalizeMessage, extractButtonReply } = await import("@/lib/whatsapp-normalize.server");
          const norm = normalizeMessage(payload, phone);
          const senderPhone = norm?.sender_phone ?? null;
          const body = norm?.body ?? null;
          if (norm) {
            try {
              const { error } = await supabaseAdmin.from("whatsapp_messages").upsert(
                norm as never,
                { onConflict: "message_id", ignoreDuplicates: false },
              );
              if (error) console.error("[zapi-webhook] message upsert error:", error);
            } catch (e) {
              console.error("[zapi-webhook] message upsert exception:", e);
            }

            // CRM: registra cliques em botões interativos.
            try {
              const reply = extractButtonReply(payload);
              if (reply && !fromMe) {
                const { error } = await supabaseAdmin.from("whatsapp_button_events").upsert(
                  {
                    group_id: isGroup ? phone : null,
                    chat_id: phone,
                    phone: phoneDigits(senderPhone) || null,
                    message_id: messageId,
                    source_message_id: reply.sourceMessageId,
                    button_id: reply.buttonId,
                    button_text: reply.buttonText,
                    clicked_at: norm.sent_at,
                  } as never,
                  { onConflict: "message_id", ignoreDuplicates: true },
                );
                if (error) console.error("[zapi-webhook] button event error:", error);
              }
            } catch (e) {
              console.error("[zapi-webhook] button event exception:", e);
            }


            // Captura automática de identidade: nome original + LID + foto.
            const cleanedName = typeof norm.sender_name === "string" ? norm.sender_name.trim() : "";
            const senderLid =
              asString(payload.participantLid) ??
              asString(payload.senderLid) ??
              asString(payload.chatLid) ??
              null;
            let senderDigits = phoneDigits(norm.sender_phone);
            try {
              const { recordContactIdentity, resolvePhoneFromLid } = await import(
                "@/lib/contact-identity.server"
              );
              if (!senderDigits && senderLid) {
                senderDigits = (await resolvePhoneFromLid(supabaseAdmin, senderLid)) ?? "";
              }
              if (!fromMe && senderDigits) {
                const vname = asString(payload.vname) ?? asString((payload.senderVname as string) ?? null);
                const originalName =
                  vname ??
                  asString(payload.senderName) ??
                  asString(payload.notifyName) ??
                  asString(payload.notify) ??
                  asString(payload.pushName) ??
                  asString(payload.pushname) ??
                  cleanedName ??
                  null;
                await recordContactIdentity(supabaseAdmin, {
                  phone: senderDigits,
                  lid: senderLid,
                  name: originalName,
                  source: vname ? "vname" : "sender_name",
                  // `payload.photo` é a foto do CHAT (em grupo, a foto do grupo).
                  // Só a foto do próprio remetente pode virar avatar da pessoa.
                  avatarUrl: asString(payload.senderPhoto) ?? (isGroup ? null : asString(payload.photo)) ?? null,

                  groupId: isGroup ? phone : null,
                  seenMessage: true,
                });
              }
            } catch (e) {
              console.error("[zapi-webhook] contact identity update exception:", e);
            }

          }

          // Autopilot: inbound mensagem (DM ou grupo) com texto → tenta responder com IA
          if (!fromMe && body) {
            try {
              const { maybeAutoReply } = await import("@/lib/autopilot.server");
              await maybeAutoReply(phone, isGroup ? (senderPhone ?? phone) : phone);
            } catch (err) {
              console.error("[autopilot] error", err);
            }
          }
        } catch (e) {
          console.error("[zapi-webhook] normalize/autopilot exception:", e);
        }

        return Response.json({ ok: true });
      },
    },
  },
});

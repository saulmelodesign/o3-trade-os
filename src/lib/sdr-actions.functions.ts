// Server functions for: history backfill, new conversation, autopilot toggle,
// and the autopilot reply pipeline used by the Z-API webhook.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function zapi() {
  return await import("./zapi.server");
}

function normalize(phone: string) {
  return phone.replace(/\D/g, "");
}

type HistorySyncResult = {
  imported: number;
  fetched: number;
  unsupported?: boolean;
  error?: string;
};

function isMultiDeviceUnsupported(status: number, raw: string) {
  return status === 400 && raw.toLowerCase().includes("multi device version");
}

// ---------- Backfill ----------
export const syncChatHistory = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ phone: z.string().min(6), amount: z.number().int().min(10).max(200).optional() }).parse(d),
  )
  .handler(async ({ data }): Promise<HistorySyncResult> => {
    const sb = await admin();
    const z = await zapi();
    const phone = normalize(data.phone);
    const res = await z.fetchChatMessages(phone, data.amount ?? 100);
    if (!res.ok || !Array.isArray(res.data)) {
      if (isMultiDeviceUnsupported(res.status, res.raw)) {
        return {
          imported: 0,
          fetched: 0,
          unsupported: true,
          error: "A instância atual da Z-API está em modo multi-device e não libera busca retroativa de histórico.",
        };
      }

      console.error("Falha ao buscar histórico na Z-API", { status: res.status, raw: res.raw.slice(0, 500) });
      return {
        imported: 0,
        fetched: 0,
        error: `Z-API ${res.status}: ${res.raw.slice(0, 200)}`,
      };
    }
    let imported = 0;
    for (const m of res.data) {
      const messageId = m.messageId ?? m.zaapId ?? null;
      if (!messageId) continue;
      let body: string | null = null;
      let mediaUrl: string | null = null;
      let mediaMime: string | null = null;
      let type = m.type ?? "text";
      if (typeof m.text === "string") body = m.text;
      else if (m.text?.message) body = m.text.message;
      else if (m.image) { body = m.image.caption ?? "(imagem)"; mediaUrl = m.image.imageUrl ?? null; mediaMime = m.image.mimeType ?? null; type = "image"; }
      else if (m.video) { body = m.video.caption ?? "(vídeo)"; mediaUrl = m.video.videoUrl ?? null; mediaMime = m.video.mimeType ?? null; type = "video"; }
      else if (m.audio) { body = "(áudio)"; mediaUrl = m.audio.audioUrl ?? null; mediaMime = m.audio.mimeType ?? null; type = "audio"; }
      else if (m.document) { body = m.document.fileName ?? "(documento)"; mediaUrl = m.document.documentUrl ?? null; mediaMime = m.document.mimeType ?? null; type = "document"; }

      const sentAt = m.momment
        ? new Date(m.momment * (m.momment > 1e12 ? 1 : 1000)).toISOString()
        : new Date().toISOString();

      const { error } = await sb.from("whatsapp_messages").upsert(
        {
          message_id: messageId,
          chat_id: phone,
          is_group: Boolean(m.isGroup),
          group_id: m.isGroup ? phone : null,
          sender_phone: m.participantPhone ?? m.phone ?? phone,
          sender_name: m.senderName ?? m.chatName ?? null,
          direction: m.fromMe ? "out" : "in",
          from_me: Boolean(m.fromMe),
          body,
          message_type: type,
          media_url: mediaUrl,
          media_mime: mediaMime,
          sent_at: sentAt,
          delivery_status: m.fromMe ? "sent" : null,
        } as never,
        { onConflict: "message_id", ignoreDuplicates: false },
      );
      if (!error) imported++;
    }
    return { imported, fetched: res.data.length };
  });

// ---------- Nova conversa ----------
export const startNewConversation = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      phone: z.string().min(8),
      name: z.string().min(1).optional(),
      message: z.string().min(1),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; exists: boolean; messageId: string | null }> => {
    const sb = await admin();
    const z = await zapi();
    const phone = normalize(data.phone);

    const check = await z.isOnWhatsapp([phone]);
    const exists = Array.isArray(check.data) && check.data.some((c) => c.exists);
    if (!exists) return { ok: false, exists: false, messageId: null };

    if (data.name) {
      await sb.from("whatsapp_contact_aliases")
        .upsert({ phone, alias: data.name }, { onConflict: "phone" });
    }

    const send = await z.sendText(phone, data.message, 1);
    return {
      ok: send.ok,
      exists: true,
      messageId: send.data?.messageId ?? send.data?.id ?? null,
    };
  });

// ---------- Autopilot ----------
export const listAutopilot = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ chat_id: string; enabled: boolean }[]> => {
    const sb = await admin();
    const { data } = await sb.from("whatsapp_autopilot").select("chat_id, enabled");
    return (data ?? []) as { chat_id: string; enabled: boolean }[];
  },
);

export const setAutopilot = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ chatId: z.string().min(1), phone: z.string().min(1), enabled: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    await sb.from("whatsapp_autopilot").upsert(
      { chat_id: data.chatId, phone: normalize(data.phone), enabled: data.enabled },
      { onConflict: "chat_id" },
    );
    return { ok: true };
  });

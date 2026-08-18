// Shared normalisation of Z-API message payloads.
// Used by both the webhook (real-time) and the backfill (REST history) paths
// so they produce identical rows in `whatsapp_messages`.

type AnyJson = Record<string, unknown>;

function asString(v: unknown): string | null {
  if (typeof v === "string" && v.length) return v;
  return null;
}
function cleanName(v: unknown): string | null {
  const s = asString(v)?.replace(/^\s*~[\s\u00a0]*/, "").trim() ?? null;
  if (!s) return null;
  if (s.startsWith("+")) return null;
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 8 && digits === s.replace(/\s/g, "")) return null;
  return s;
}
function asBool(v: unknown): boolean { return Boolean(v); }
function asNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

export function tsToIso(t: unknown): string {
  const n = asNum(t);
  if (n) return new Date(n * (n > 1e12 ? 1 : 1000)).toISOString();
  return new Date().toISOString();
}

// Botões interativos (Z-API): `buttonsMessage` no envio e
// `buttonsResponseMessage` na resposta do participante.
type ButtonOption = { id: string | null; text: string };

export function extractButtonOptions(p: AnyJson): ButtonOption[] {
  const bm = (p.buttonsMessage ?? p.buttonsMessages ?? p.buttonList ?? null) as AnyJson | null;
  const raw = (bm?.buttons ?? bm?.buttonList ?? null) as unknown;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((b) => {
      const o = b as AnyJson;
      const label =
        asString(o.buttonText) ??
        asString((o.buttonText as AnyJson | undefined)?.displayText) ??
        asString(o.label) ??
        asString(o.text) ??
        asString(o.title);
      if (!label) return null;
      return { id: asString(o.buttonId) ?? asString(o.id), text: label } as ButtonOption;
    })
    .filter((v): v is ButtonOption => v !== null);
}

export type ButtonReply = {
  buttonId: string | null;
  buttonText: string;
  sourceMessageId: string | null;
};

export function extractButtonReply(p: AnyJson): ButtonReply | null {
  const r = (p.buttonsResponseMessage ??
    p.buttonReply ??
    p.templateButtonReplyMessage ??
    p.listResponseMessage ??
    null) as AnyJson | null;
  if (!r) return null;
  const text =
    asString(r.message) ??
    asString(r.buttonText) ??
    asString(r.selectedDisplayText) ??
    asString(r.title) ??
    asString(r.text);
  const buttonId =
    asString(r.buttonId) ?? asString(r.selectedButtonId) ?? asString(r.selectedRowId) ?? null;
  if (!text && !buttonId) return null;
  return {
    buttonId,
    buttonText: text ?? buttonId ?? "",
    sourceMessageId:
      asString(r.referencedMessage) ??
      asString((r.referencedMessage as AnyJson | undefined)?.messageId) ??
      asString((p.referencedMessage as AnyJson | undefined)?.messageId) ??
      asString(p.referenceMessageId) ??
      null,

  };
}

export function extractBody(p: AnyJson): {
  body: string | null; type: string; mediaUrl: string | null; mediaMime: string | null;
} {
  const reply = extractButtonReply(p);
  if (reply) {
    return { body: reply.buttonText, type: "button_reply", mediaUrl: null, mediaMime: null };
  }
  const buttonsMsg = (p.buttonsMessage ?? p.buttonsMessages ?? null) as AnyJson | null;
  if (buttonsMsg) {
    const options = extractButtonOptions(p);
    const head = asString(buttonsMsg.message) ?? asString(buttonsMsg.text) ?? asString(p.body) ?? "";
    const list = options.length ? `\n\n[botões: ${options.map((o) => o.text).join(" · ")}]` : "";
    return { body: `${head}${list}`.trim() || "(mensagem com botões)", type: "buttons", mediaUrl: null, mediaMime: null };
  }
  const textMaybe = (p.text as AnyJson | undefined)?.message ?? p.body ?? p.message ?? null;
  if (typeof textMaybe === "string" && textMaybe) {
    return { body: textMaybe, type: "text", mediaUrl: null, mediaMime: null };
  }
  const image = p.image as AnyJson | undefined;
  if (image) return { body: asString(image.caption) ?? "(imagem)", type: "image",
    mediaUrl: asString(image.imageUrl) ?? asString(image.url), mediaMime: asString(image.mimeType) };
  const video = p.video as AnyJson | undefined;
  if (video) return { body: asString(video.caption) ?? "(vídeo)", type: "video",
    mediaUrl: asString(video.videoUrl) ?? asString(video.url), mediaMime: asString(video.mimeType) };
  const audio = p.audio as AnyJson | undefined;
  if (audio) return { body: "(áudio)", type: "audio",
    mediaUrl: asString(audio.audioUrl) ?? asString(audio.url), mediaMime: asString(audio.mimeType) };
  const doc = p.document as AnyJson | undefined;
  if (doc) return { body: asString(doc.fileName) ?? "(documento)", type: "document",
    mediaUrl: asString(doc.documentUrl) ?? asString(doc.url), mediaMime: asString(doc.mimeType) };
  const sticker = p.sticker as AnyJson | undefined;
  if (sticker) return { body: "(sticker)", type: "sticker",
    mediaUrl: asString(sticker.stickerUrl) ?? null, mediaMime: null };
  const contact = p.contact as AnyJson | undefined;
  if (contact) return { body: `(contato: ${asString(contact.displayName) ?? asString(contact.name) ?? "compartilhado"})`,
    type: "contact", mediaUrl: null, mediaMime: null };
  if (p.callId) return { body: "(chamada)", type: "call", mediaUrl: null, mediaMime: null };
  const notification = asString(p.notification);
  if (notification) {
    const params = (p.notificationParameters ?? null) as unknown;
    const who = Array.isArray(params) && params.length ? ` — ${params.join(", ")}` : "";
    return { body: `(aviso do grupo: ${notification}${who})`, type: "notification", mediaUrl: null, mediaMime: null };
  }
  return { body: null, type: asString(p.messageType) ?? "unknown", mediaUrl: null, mediaMime: null };

}


export type NormalizedMessage = {
  message_id: string | null;
  chat_id: string;
  is_group: boolean;
  group_id: string | null;
  sender_phone: string | null;
  sender_name: string | null;
  direction: "in" | "out";
  from_me: boolean;
  body: string | null;
  message_type: string;
  media_url: string | null;
  media_mime: string | null;
  reply_to_message_id: string | null;
  sent_at: string;
  delivery_status: string | null;
};

// `defaultChatId` lets the REST backfill (which queries by phone/groupId) fill the
// chat_id when the per-message payload omits it.
export function normalizeMessage(p: AnyJson, defaultChatId?: string): NormalizedMessage | null {
  const phone = asString(p.phone) ?? asString(p.chatId) ?? defaultChatId ?? null;
  if (!phone) return null;
  const messageId = asString(p.messageId) ?? asString(p.id) ?? asString(p.zaapId);
  const fromMe = asBool(p.fromMe);
  const isGroup = asBool(p.isGroup) || phone.includes("-");
  const senderPhone = isGroup
    ? (asString(p.participantPhone) ??
      asString(p.senderPhone) ??
      asString(p.sender_phone) ??
      asString(p.participant) ??
      asString(p.author) ??
      null)
    : phone;
  const senderName =
    cleanName(p.senderName) ??
    cleanName(p.sender_name) ??
    cleanName(p.notifyName) ??
    cleanName(p.notify) ??
    cleanName(p.pushName) ??
    cleanName(p.pushname) ??
    cleanName(p.chatName);
  const replyTo = asString((p.referencedMessage as AnyJson | undefined)?.messageId) ?? null;
  const { body, type, mediaUrl, mediaMime } = extractBody(p);
  return {
    message_id: messageId,
    chat_id: phone,
    is_group: isGroup,
    group_id: isGroup ? phone : null,
    sender_phone: senderPhone,
    sender_name: senderName,
    direction: fromMe ? "out" : "in",
    from_me: fromMe,
    body, message_type: type,
    media_url: mediaUrl, media_mime: mediaMime,
    reply_to_message_id: replyTo,
    sent_at: tsToIso(p.momment ?? p.messageTimestamp ?? p.timestamp ?? p.t),
    delivery_status: fromMe ? "sent" : null,
  };
}

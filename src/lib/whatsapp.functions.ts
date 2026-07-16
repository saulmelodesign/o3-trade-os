import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function zapi() {
  return await import("./zapi.server");
}

// Connection status — used by follow-up page badge
export const getWhatsappStatus = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const z = await zapi();
    const res = await z.getInstanceStatus();
    return {
      connected: Boolean(res.data?.connected),
      status: res.status,
      body: res.raw,
    };
  } catch (err) {
    return { connected: false, status: 0, body: String(err) };
  }
});

// Para grupos, o chatId contém "-" (ex.: "120363419034872636-group"); não remover não-dígitos nesse caso.
function normalizePhone(input: string): string {
  return input.includes("-") ? input.trim() : input.replace(/\D/g, "");
}

const sendTextSchema = z.object({
  phone: z.string().min(8),
  message: z.string().min(1),
  delayMessage: z.number().int().min(0).max(15).optional(),
});

export const sendWhatsappText = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => sendTextSchema.parse(data))
  .handler(async ({ data }) => {
    const z = await zapi();
    const phone = normalizePhone(data.phone);
    const res = await z.sendText(phone, data.message, data.delayMessage ?? 2);
    return { ok: res.ok, status: res.status, body: res.raw, messageId: res.data?.messageId ?? res.data?.id ?? null };
  });

const sendImageSchema = z.object({
  phone: z.string().min(8),
  image: z.string().min(10), // URL ou data:base64
  caption: z.string().optional(),
});
export const sendWhatsappImage = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => sendImageSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const phone = normalizePhone(data.phone);
    const res = await z.sendImage(phone, data.image, data.caption);
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const reactionSchema = z.object({
  phone: z.string().min(8),
  messageId: z.string().min(1),
  reaction: z.string().min(1).max(8),
});
export const sendWhatsappReaction = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => reactionSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendReaction(normalizePhone(data.phone), data.messageId, data.reaction);
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const buttonsSchema = z.object({
  phone: z.string().min(8),
  message: z.string().min(1),
  buttons: z.array(z.object({ id: z.string(), label: z.string() })).min(1).max(3),
});
export const sendWhatsappButtons = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => buttonsSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendButtons(normalizePhone(data.phone), data.message, data.buttons);
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const pixSchema = z.object({
  phone: z.string().min(8),
  keyType: z.enum(["CPF", "CNPJ", "EMAIL", "PHONE", "EVP"]),
  key: z.string().min(2),
  merchantName: z.string().min(2),
});
export const sendWhatsappPix = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => pixSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendPix(normalizePhone(data.phone), {
      keyType: data.keyType, key: data.key, merchantName: data.merchantName,
    });
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const pollSchema = z.object({
  phone: z.string().min(8),
  name: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(12),
});
export const sendWhatsappPoll = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => pollSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendPoll(normalizePhone(data.phone), data.name, data.options);
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const linkSchema = z.object({
  phone: z.string().min(8),
  message: z.string().min(1),
  linkUrl: z.string().url(),
  title: z.string().optional(),
  description: z.string().optional(),
  image: z.string().url().optional(),
  linkType: z.enum(["LARGE", "SMALL"]).optional(),
});
export const sendWhatsappLink = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => linkSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendLink(normalizePhone(data.phone), {
      message: data.message,
      linkUrl: data.linkUrl,
      title: data.title,
      description: data.description,
      image: data.image,
      linkType: data.linkType,
    });
    return { ok: res.ok, status: res.status, body: res.raw };
  });

const docSchema = z.object({
  phone: z.string().min(8),
  documentBase64: z.string().min(20),
  fileName: z.string().min(1),
  ext: z.string().default("pdf"),
});
export const sendWhatsappDocument = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => docSchema.parse(d))
  .handler(async ({ data }) => {
    const z = await zapi();
    const res = await z.sendDocument(
      normalizePhone(data.phone),
      data.documentBase64,
      data.fileName,
      data.ext,
    );
    return { ok: res.ok, status: res.status, body: res.raw };
  });

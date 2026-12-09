// Z-API HTTP client. Server-only — never import from client code.
// Docs: https://developer.z-api.io/

const BASE = "https://api.z-api.io";

// Aceita o valor puro ou a URL completa da API colada no lugar do ID/token.
function extract(raw: string | undefined, key: "instances" | "token"): string | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  const m = v.match(new RegExp(`/${key}/([A-Za-z0-9]+)`));
  return m ? m[1] : v;
}

function creds() {
  const id = extract(process.env.ZAPI_INSTANCE_ID, "instances");
  const token = extract(process.env.ZAPI_TOKEN, "token");
  const clientToken = process.env.ZAPI_CLIENT_TOKEN?.trim();
  if (!id || !token || !clientToken) {
    throw new Error("ZAPI_INSTANCE_ID / ZAPI_TOKEN / ZAPI_CLIENT_TOKEN ausentes");
  }
  return { id, token, clientToken };
}

function url(path: string) {
  const { id, token } = creds();
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${BASE}/instances/${id}/token/${token}${p}`;
}

async function req<T = unknown>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: T | null; raw: string }> {
  const { clientToken } = creds();
  const headers: Record<string, string> = {
    "Client-Token": clientToken,
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  const body = init.json !== undefined ? JSON.stringify(init.json) : (init.body as BodyInit | undefined);
  if (init.json !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(url(path), { ...init, headers, body });
  const raw = await res.text();
  let data: T | null = null;
  try { data = raw ? (JSON.parse(raw) as T) : null; } catch { /* keep raw */ }
  return { ok: res.ok, status: res.status, data, raw };
}

export const zapiGET = <T>(path: string) => req<T>(path, { method: "GET" });
export const zapiPOST = <T>(path: string, json?: unknown) => req<T>(path, { method: "POST", json });

// ---------- Domain helpers ----------

export type ZChat = {
  phone?: string;
  lid?: string;
  name?: string;
  short?: string;
  notify?: string;
  pushname?: string;
  pushName?: string;
  vname?: string;
  profileThumbnail?: string;
  imageUrl?: string;
  unread?: number;
  lastMessageTime?: number;
  isGroup?: boolean;
  archived?: boolean;
  pinned?: boolean;
};
export type ZContact = {
  phone?: string;
  lid?: string;
  name?: string;     // nome salvo na agenda do dono da instância
  short?: string;
  notify?: string;   // pushname — nome original do WhatsApp do contato
  notifyName?: string;
  pushname?: string; // alias em alguns payloads Z-API
  pushName?: string;
  vname?: string;    // nome verificado (WhatsApp Business)
  imgUrl?: string;
};
export type ZGroup = {
  phone?: string;       // group id (xxxxx-yyyy@g.us in some payloads, or just digits)
  name?: string;
  subject?: string;
  description?: string;
  imageUrl?: string;
  owner?: string;
  isGroup?: boolean;
  participants?: { phone: string; lid?: string; senderLid?: string; isAdmin?: boolean; isSuperAdmin?: boolean; name?: string; short?: string; pushName?: string; pushname?: string; notify?: string; vname?: string }[];
};

export type ZApiResponse<T = unknown> = { ok: boolean; status: number; data: T | null; raw: string };

export async function getInstanceStatus() {
  return zapiGET<{ connected: boolean; smartphoneConnected?: boolean }>("/status");
}

export async function getInstanceQr() {
  return zapiGET<{ value?: string; connected?: boolean; error?: string }>("/qr-code/image");
}

// Desconecta o celular da instância; para usar outro número, basta ler um novo QR Code.
export async function disconnectInstance() {
  return zapiGET<{ value?: boolean }>("/disconnect");
}

export async function getInstanceDevice() {
  return zapiGET<{ phone?: string }>("/device");
}

// GET /me — instance metadata, including the currently configured webhook URLs.
export type ZInstanceInfo = {
  connected?: boolean;
  receivedAndDeliveryCallbackUrl?: string;
  deliveryCallbackUrl?: string;
  messageStatusCallbackUrl?: string;
  presenceChatCallbackUrl?: string;
  disconnectedCallbackUrl?: string;
  connectedCallbackUrl?: string;
  receiveCallbackSentByMe?: boolean;
};
export async function getInstanceInfo() {
  return zapiGET<ZInstanceInfo>("/me");
}

const WEBHOOK_ENDPOINTS = [
  "update-webhook-received",
  "update-webhook-delivery",
  "update-webhook-disconnected",
  "update-webhook-message-status",
  "update-webhook-chat-presence",
  "update-webhook-connected",
  // Também notifica as mensagens enviadas pelo próprio número.
  "update-webhook-received-delivery",
] as const;

// Aponta TODOS os webhooks da instância para a URL deste app.
export async function setWebhookUrls(value: string) {
  const results: { endpoint: string; ok: boolean; status: number }[] = [];
  for (const endpoint of WEBHOOK_ENDPOINTS) {
    const res = await req(`/${endpoint}`, { method: "PUT", json: { value } });
    results.push({ endpoint, ok: res.ok, status: res.status });
  }
  return results;
}


export async function listChats(page = 1, pageSize = 100) {
  // GET /chats?page=&pageSize=
  return zapiGET<ZChat[]>(`/chats?page=${page}&pageSize=${pageSize}`);
}
export async function getChatMetadata(phone: string) {
  return zapiGET<ZChat>(`/chats/${encodeURIComponent(phone)}`);
}
export async function listContacts(page = 1, pageSize = 200) {
  return zapiGET<ZContact[]>(`/contacts?page=${page}&pageSize=${pageSize}`);
}
export async function getContactMetadata(phone: string) {
  return zapiGET<ZContact>(`/contacts/${encodeURIComponent(phone)}`);
}
export async function getProfilePicture(phone: string) {
  return zapiGET<{ link?: string }>(`/profile-picture?phone=${encodeURIComponent(phone)}`);
}
export async function listGroups(page = 1, pageSize = 100) {
  return zapiGET<ZGroup[]>(`/groups?page=${page}&pageSize=${pageSize}`);
}
export async function getGroupMetadata(groupId: string) {
  return zapiGET<ZGroup>(`/group-metadata/${encodeURIComponent(groupId)}`);
}
export async function getLightGroupMetadata(groupId: string) {
  return zapiGET<ZGroup>(`/light-group-metadata/${encodeURIComponent(groupId)}`);
}

// ---- send ----
export async function sendText(phone: string, message: string, delayMessage = 2) {
  return zapiPOST<{ messageId?: string; id?: string; zaapId?: string }>("/send-text", {
    phone, message, delayMessage,
  });
}
export async function sendImage(phone: string, image: string, caption?: string) {
  return zapiPOST("/send-image", { phone, image, caption });
}
export async function sendDocument(phone: string, document: string, fileName: string, ext = "pdf") {
  return zapiPOST(`/send-document/${ext}`, { phone, document, fileName });
}
export async function sendReaction(phone: string, messageId: string, reaction: string) {
  return zapiPOST("/send-reaction", { phone, messageId, reaction });
}
export async function sendButtons(
  phone: string,
  message: string,
  buttons: { id: string; label: string }[],
) {
  return zapiPOST("/send-button-list", {
    phone,
    message,
    buttonList: { buttons: buttons.map((b) => ({ id: b.id, label: b.label })) },
  });
}
export async function sendPix(
  phone: string,
  pix: { keyType: "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP"; key: string; merchantName: string },
) {
  return zapiPOST("/send-pix", { phone, ...pix });
}
export async function sendPoll(phone: string, name: string, options: string[]) {
  const poll = options.map((option) => ({ name: option }));
  // Payload atual documentado pela Z-API: { phone, message, poll: [{ name }] }.
  const first = await zapiPOST("/send-poll", { phone, message: name, poll, pollMaxOptions: 1 });
  if (first.ok) return first;
  // Fallbacks para instâncias com contrato legado.
  const second = await zapiPOST("/send-poll", { phone, name, options });
  if (second.ok) return second;
  const third = await zapiPOST("/send-poll", { phone, poll: { name, options } });
  if (third.ok) return third;
  return first;
}

export type ZLinkPayload = {
  message: string;
  linkUrl: string;
  title?: string;
  description?: string;
  image?: string;
  linkType?: "LARGE" | "SMALL";
};
export async function sendLink(phone: string, payload: ZLinkPayload) {
  return zapiPOST("/send-link", { phone, ...payload });
}
export async function markAsRead(phone: string, messageId: string) {
  return zapiPOST("/read-message", { phone, messageId });
}
export async function setTyping(phone: string) {
  return zapiPOST("/send-message-status", { phone, status: "composing" });
}
export async function isOnWhatsapp(phones: string[]) {
  return zapiPOST<{ phone: string; exists: boolean }[]>("/phone-exists-batch", { phones });
}

// Fetch latest chat messages (history backfill).
// Z-API: GET /chat-messages/{phone}?amount=N
export type ZChatMessage = {
  messageId?: string;
  zaapId?: string;
  phone?: string;
  participantPhone?: string;
  senderPhone?: string;
  sender_phone?: string;
  senderName?: string;
  sender_name?: string;
  notifyName?: string;
  pushName?: string;
  pushname?: string;
  chatName?: string;
  fromMe?: boolean;
  isGroup?: boolean;
  momment?: number;
  type?: string;
  text?: { message?: string } | string;
  image?: { caption?: string; imageUrl?: string; mimeType?: string };
  video?: { caption?: string; videoUrl?: string; mimeType?: string };
  audio?: { audioUrl?: string; mimeType?: string };
  document?: { fileName?: string; documentUrl?: string; mimeType?: string };
};
export async function fetchChatMessages(phone: string, amount = 50) {
  return zapiGET<ZChatMessage[]>(`/chat-messages/${encodeURIComponent(phone)}?amount=${amount}`);
}

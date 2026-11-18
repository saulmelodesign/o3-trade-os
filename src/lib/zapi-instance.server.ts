// Cliente Z-API por instância (vendedores). Credenciais só no servidor; nunca logar URL com token.
const BASE = "https://api.z-api.io";
export type InstanceCreds = { instanceId: string; token: string; clientToken: string };

export async function loadCreds(db: any, integrationId: string): Promise<InstanceCreds | null> {
  const { data: integ } = await db.from("integrations").select("instance_id,is_central").eq("id", integrationId).maybeSingle();
  if (!integ || integ.is_central || !integ.instance_id) return null;
  const { data: c } = await db.from("integration_credentials").select("instance_token,client_token").eq("integration_id", integrationId).maybeSingle();
  if (!c) return null;
  return { instanceId: integ.instance_id, token: c.instance_token, clientToken: c.client_token };
}

async function call<T>(c: InstanceCreds, method: string, path: string, json?: unknown) {
  const res = await fetch(`${BASE}/instances/${c.instanceId}/token/${c.token}${path}`, {
    method, headers: { "Client-Token": c.clientToken, Accept: "application/json", ...(json !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: json !== undefined ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(15000),
  });
  const raw = await res.text();
  let data: T | null = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { /* texto */ }
  return { ok: res.ok, status: res.status, data, raw: raw.replace(/token\/[A-Za-z0-9]+/g, "token/***") };
}

export const instStatus = (c: InstanceCreds) => call<{ connected?: boolean; smartphoneConnected?: boolean; error?: string }>(c, "GET", "/status");
export const instQr = (c: InstanceCreds) => call<{ value?: string; connected?: boolean }>(c, "GET", "/qr-code/image");
export const instDisconnect = (c: InstanceCreds) => call(c, "GET", "/disconnect");
export const instDevice = (c: InstanceCreds) => call<{ phone?: string }>(c, "GET", "/device");
export const instSendText = (c: InstanceCreds, phone: string, message: string) => call<{ messageId?: string; id?: string; zaapId?: string }>(c, "POST", "/send-text", { phone, message, delayMessage: 2 });
export async function instSetWebhooks(c: InstanceCreds, value: string) {
  return call(c, "PUT", "/update-every-webhooks", { value, notifySentByMe: true });
}

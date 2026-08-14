// WhatsApp integration health: is the instance connected, are the webhooks
// pointing at THIS app, and how complete is the name/avatar coverage.
// Server-only.

export type IntegrationHealth = {
  connected: boolean;
  expectedWebhookUrl: string;
  webhookUrls: { label: string; url: string | null; ok: boolean }[];
  webhooksOk: boolean;
  notifySentByMe: boolean;
  lastEventAt: string | null;
  lastGroupMessageAt: string | null;
  totalContacts: number;
  withOriginalName: number;
  awaitingFirstMessage: number;
  withAvatar: number;
  error?: string;
};

function expectedUrl(): string {
  const explicit = process.env.PUBLIC_WEBHOOK_URL;
  if (explicit) return explicit;
  const projectId = process.env.VITE_SUPABASE_PROJECT_ID;
  const base = process.env.LOVABLE_PROJECT_URL ?? "https://project--4bafbe0b-416b-4a89-a468-b376a76713fd-dev.lovable.app";
  void projectId;
  return `${base.replace(/\/$/, "")}/api/public/zapi-webhook`;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function getIntegrationHealthImpl(): Promise<IntegrationHealth> {
  const sb = await admin();
  const target = expectedUrl();

  let connected = false;
  let webhookUrls: IntegrationHealth["webhookUrls"] = [];
  let notifySentByMe = false;
  let error: string | undefined;

  try {
    const z = await import("./zapi.server");
    const [status, info] = await Promise.all([z.getInstanceStatus(), z.getInstanceInfo()]);
    connected = Boolean(status.data?.connected);
    const i = info.data ?? {};
    const entries: [string, string | undefined][] = [
      ["Ao receber", i.receivedAndDeliveryCallbackUrl],
      ["Ao enviar", i.deliveryCallbackUrl],
      ["Status da mensagem", i.messageStatusCallbackUrl],
      ["Presença", i.presenceChatCallbackUrl],
      ["Ao desconectar", i.disconnectedCallbackUrl],
      ["Ao conectar", i.connectedCallbackUrl],
    ];
    webhookUrls = entries.map(([label, url]) => ({
      label,
      url: url ?? null,
      ok: (url ?? "") === target,
    }));
    notifySentByMe = Boolean(i.receiveCallbackSentByMe);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const [{ data: lastEvent }, { data: lastMsg }, { data: identities }] = await Promise.all([
    sb.from("whatsapp_events").select("received_at").order("received_at", { ascending: false }).limit(1).maybeSingle(),
    sb
      .from("whatsapp_messages")
      .select("sent_at")
      .eq("is_group", true)
      .neq("message_type", "group-seed")
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb.from("whatsapp_contact_identity").select("name, confidence, avatar_url, awaiting_first_message"),
  ]);

  const rows = identities ?? [];
  const withOriginalName = rows.filter(
    (r: { name?: string | null; confidence?: number | null }) =>
      Boolean(r.name) && Number(r.confidence ?? 0) >= 70,
  ).length;

  return {
    connected,
    expectedWebhookUrl: target,
    webhookUrls,
    webhooksOk: webhookUrls.length > 0 && webhookUrls.every((w) => w.ok),
    notifySentByMe,
    lastEventAt: (lastEvent as { received_at?: string } | null)?.received_at ?? null,
    lastGroupMessageAt: (lastMsg as { sent_at?: string } | null)?.sent_at ?? null,
    totalContacts: rows.length,
    withOriginalName,
    awaitingFirstMessage: rows.filter((r: { awaiting_first_message?: boolean; name?: string | null }) => !r.name && r.awaiting_first_message !== false).length,
    withAvatar: rows.filter((r: { avatar_url?: string | null }) => Boolean(r.avatar_url)).length,
  };
}

export async function applyWebhookUrlsImpl(): Promise<{ ok: boolean; applied: number; failed: number; url: string }> {
  const z = await import("./zapi.server");
  const url = expectedUrl();
  const results = await z.setWebhookUrls(url);
  const applied = results.filter((r) => r.ok).length;
  return { ok: applied === results.length, applied, failed: results.length - applied, url };
}

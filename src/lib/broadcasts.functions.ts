// Broadcast scheduling for WhatsApp groups via Z-API.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function zapi() {
  return await import("./zapi.server");
}

// Extracts the YouTube video id from common URL shapes (youtu.be, watch?v=,
// /shorts/, /embed/). Returns null when no id is found.
function extractYoutubeId(text: string): string | null {
  const m = text.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|v\/))([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}
function youtubeThumb(id: string) {
  return `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
}

export type BroadcastRow = {
  id: string;
  target_group_ids: string[];
  body: string;
  media_url: string | null;
  media_type: string | null;
  media_filename: string | null;
  scheduled_at: string;
  status: string;
  sent_count: number;
  total_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export const listBroadcasts = createServerFn({ method: "GET" }).handler(
  async (): Promise<BroadcastRow[]> => {
    const sb = await admin();
    const { data, error } = await sb
      .from("whatsapp_broadcasts")
      .select("*")
      .order("scheduled_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []) as BroadcastRow[];
  },
);

export const scheduleBroadcast = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      targetGroupIds: z.array(z.string().min(1)).min(1),
      body: z.string().min(1),
      mediaUrl: z.string().url().optional().nullable(),
      mediaType: z.enum(["image", "document"]).optional().nullable(),
      mediaFilename: z.string().optional().nullable(),
      scheduledAt: z.string().optional(), // ISO; default = now
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const when = data.scheduledAt ?? new Date().toISOString();
    const { data: row, error } = await sb
      .from("whatsapp_broadcasts")
      .insert({
        target_group_ids: data.targetGroupIds,
        body: data.body,
        media_url: data.mediaUrl ?? null,
        media_type: data.mediaType ?? null,
        media_filename: data.mediaFilename ?? null,
        scheduled_at: when,
        total_count: data.targetGroupIds.length,
        status: "scheduled",
      } as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as BroadcastRow;
  });

export const cancelBroadcast = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb
      .from("whatsapp_broadcasts")
      .update({ status: "cancelled" } as never)
      .eq("id", data.id)
      .eq("status", "scheduled");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Runs all broadcasts where status=scheduled AND scheduled_at <= now().
// Called by the pg_cron hook and can also be invoked manually from the UI.
export const runDueBroadcasts = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ran: number; sent: number }> => {
    const sb = await admin();
    const z = await zapi();
    const nowIso = new Date().toISOString();

    const { data: due } = await sb
      .from("whatsapp_broadcasts")
      .select("*")
      .eq("status", "scheduled")
      .lte("scheduled_at", nowIso)
      .limit(20);

    const rows = (due ?? []) as BroadcastRow[];
    let totalSent = 0;

    for (const b of rows) {
      await sb.from("whatsapp_broadcasts")
        .update({ status: "sending" } as never).eq("id", b.id);

      let sent = 0;
      let lastErr: string | null = null;

      for (const gid of b.target_group_ids) {
        try {
          let res;
          if (b.media_url && b.media_type === "image") {
            res = await z.sendImage(gid, b.media_url, b.body);
          } else if (b.media_url && b.media_type === "document") {
            const ext = (b.media_filename?.split(".").pop() || "pdf").toLowerCase();
            res = await z.sendDocument(gid, b.media_url, b.media_filename || "arquivo", ext);
            // also send the text caption separately for documents
            if (b.body) await z.sendText(gid, b.body, 1);
          } else {
            // Sem mídia anexada: se o corpo tiver link de YouTube, enviamos
            // a thumbnail como imagem com a URL na legenda — o WhatsApp
            // exibe a prévia rica do vídeo automaticamente.
            const ytId = extractYoutubeId(b.body);
            if (ytId) {
              res = await z.sendImage(gid, youtubeThumb(ytId), b.body);
            } else {
              res = await z.sendText(gid, b.body, 1);
            }
          }
          if (res.ok) sent++;
          else lastErr = `${gid}: ${res.status} ${res.raw.slice(0, 120)}`;
        } catch (e) {
          lastErr = `${gid}: ${e instanceof Error ? e.message : String(e)}`;
        }
        // throttle slightly to avoid Z-API rate limits
        await new Promise((r) => setTimeout(r, 600));
      }

      const finalStatus =
        sent === b.target_group_ids.length ? "sent" :
        sent === 0 ? "failed" : "partial";

      await sb.from("whatsapp_broadcasts")
        .update({
          status: finalStatus,
          sent_count: sent,
          last_error: lastErr,
        } as never).eq("id", b.id);

      totalSent += sent;
    }

    return { ran: rows.length, sent: totalSent };
  },
);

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

function saoPauloParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    dateKey: `${get("year")}-${get("month")}-${get("day")}`,
    monthDay: `${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}

function nextDateKey(dateKey: string) {
  const d = new Date(`${dateKey}T03:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function firstName(name: string) {
  const cleaned = name.trim();
  return cleaned.split(/\s+/)[0] || cleaned;
}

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

export const enqueueTodayBirthdayBroadcasts = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ created: number; skipped: number; reason: string | null }> => {
    const sb = await admin();
    const now = new Date();
    const sp = saoPauloParts(now);
    if (sp.hour < 8) return { created: 0, skipped: 0, reason: "before_8am" };

    const dayStartUtc = `${sp.dateKey}T03:00:00.000Z`;
    const dayEndUtc = `${nextDateKey(sp.dateKey)}T03:00:00.000Z`;

    const [{ data: profiles }, { data: parts }, { data: aliases }, { data: groups }, { data: existing }] =
      await Promise.all([
        sb.from("community_member_profile").select("phone, birthday, display_name").not("birthday", "is", null),
        sb.from("whatsapp_group_participants").select("group_id, phone, name"),
        sb.from("whatsapp_contact_aliases").select("phone, alias"),
        sb.from("whatsapp_groups").select("group_id, name"),
        sb
          .from("whatsapp_broadcasts")
          .select("target_group_ids, body, status, scheduled_at")
          .gte("scheduled_at", dayStartUtc)
          .lt("scheduled_at", dayEndUtc)
          .ilike("body", `%Aniversariantes de hoje%${sp.dateKey}%`),
      ]);

    const birthdayPhones = new Set<string>();
    const profileName = new Map<string, string>();
    for (const p of profiles ?? []) {
      const birthday = String(p.birthday ?? "");
      if (birthday.slice(5, 10) !== sp.monthDay) continue;
      const phone = String(p.phone ?? "").replace(/\D/g, "");
      if (!phone) continue;
      birthdayPhones.add(phone);
      if (p.display_name) profileName.set(phone, p.display_name);
    }
    if (birthdayPhones.size === 0) return { created: 0, skipped: 0, reason: "no_birthdays" };

    const aliasName = new Map<string, string>();
    for (const a of aliases ?? []) {
      const phone = String(a.phone ?? "").replace(/\D/g, "");
      if (phone && a.alias) aliasName.set(phone, a.alias);
    }
    const groupName = new Map<string, string>();
    for (const g of groups ?? []) groupName.set(g.group_id, g.name ?? g.group_id);

    const alreadyQueued = new Set<string>();
    for (const b of existing ?? []) {
      for (const gid of ((b.target_group_ids as string[] | null) ?? [])) alreadyQueued.add(gid);
    }

    const byGroup = new Map<string, { phone: string; name: string }[]>();
    for (const p of parts ?? []) {
      const phone = String(p.phone ?? "").replace(/\D/g, "");
      if (!birthdayPhones.has(phone)) continue;
      const gid = p.group_id;
      if (!gid) continue;
      const arr = byGroup.get(gid) ?? [];
      arr.push({
        phone,
        name: profileName.get(phone) ?? aliasName.get(phone) ?? p.name ?? `+${phone}`,
      });
      byGroup.set(gid, arr);
    }

    let created = 0;
    let skipped = 0;
    for (const [gid, members] of byGroup) {
      if (alreadyQueued.has(gid)) {
        skipped++;
        continue;
      }
      const names = members.map((m) => firstName(m.name)).join(", ");
      const body = `🎂 Aniversariantes de hoje (${sp.dateKey})\n\nHoje é dia de celebrar ${names}! Deixe sua mensagem de carinho aqui no grupo. 🎉`;
      const { error } = await sb.from("whatsapp_broadcasts").insert({
        target_group_ids: [gid],
        body,
        scheduled_at: now.toISOString(),
        status: "scheduled",
        total_count: 1,
        media_url: null,
        media_type: null,
        media_filename: null,
      } as never);
      if (error) skipped++;
      else created++;
    }

    return { created, skipped, reason: null };
  },
);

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

export type BroadcastPayload = {
  buttons?: { id: string; label: string }[];
  poll?: { question: string; options: string[] };
  link?: { linkUrl: string; title?: string; description?: string; image?: string };
  phones?: string[];
};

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
  kind: string;
  payload: BroadcastPayload | null;
  recurrence?: string;
  created_at: string;
  updated_at: string;
};

export type BroadcastInput = {
  targetGroupIds: string[];
  body: string;
  mediaUrl?: string | null;
  mediaType?: "image" | "document" | null;
  mediaFilename?: string | null;
  scheduledAt?: string;
  recurrence?: "none" | "daily" | "weekly";
  kind?: "text" | "image" | "document" | "link" | "poll" | "buttons" | "birthday";
  payload?: BroadcastPayload | null;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function zapi() {
  return await import("./zapi.server");
}

function extractYoutubeId(text: string): string | null {
  const m = text.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|v\/))([A-Za-z0-9_-]{11})/);
  return m?.[1] ?? null;
}

function youtubeThumb(id: string) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

async function youtubeInfo(id: string): Promise<{ title: string | null; author: string | null }> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!r.ok) return { title: null, author: null };
    const j = (await r.json()) as { title?: string; author_name?: string };
    return { title: j.title ?? null, author: j.author_name ?? null };
  } catch { return { title: null, author: null }; }
}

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

export async function listBroadcastsImpl(): Promise<BroadcastRow[]> {
  const sb = await admin();
  const { data, error } = await sb
    .from("whatsapp_broadcasts")
    .select("*")
    .order("scheduled_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as BroadcastRow[];
}

export async function scheduleBroadcastImpl(data: BroadcastInput): Promise<BroadcastRow> {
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
      kind: data.kind ?? (data.mediaType === "image" ? "image" : data.mediaType === "document" ? "document" : "text"),
      payload: data.payload ?? {},
      recurrence: data.recurrence ?? "none",
    } as never)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return row as BroadcastRow;
}

export async function cancelBroadcastImpl(id: string) {
  const sb = await admin();
  const { error } = await sb
    .from("whatsapp_broadcasts")
    .update({ status: "cancelled" } as never)
    .eq("id", id)
    .eq("status", "scheduled");
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function enqueueTodayBirthdayBroadcastsImpl(): Promise<{ created: number; skipped: number; reason: string | null }> {
  const sb = await admin();
  const now = new Date();
  const sp = saoPauloParts(now);
  if (sp.hour < 8) return { created: 0, skipped: 0, reason: "before_8am" };

  const dayStartUtc = `${sp.dateKey}T03:00:00.000Z`;
  const dayEndUtc = `${nextDateKey(sp.dateKey)}T03:00:00.000Z`;

  const [{ data: profiles }, { data: parts }, { data: aliases }, { data: existing }] =
    await Promise.all([
      sb.from("community_member_profile").select("phone, birthday, display_name").not("birthday", "is", null),
      sb.from("whatsapp_group_participants").select("group_id, phone, name"),
      sb.from("whatsapp_contact_aliases").select("phone, alias"),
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
      kind: "birthday",
      payload: { phones: members.map((m) => m.phone) },
    } as never);
    if (error) skipped++;
    else created++;
  }

  return { created, skipped, reason: null };
}

export async function runDueBroadcastsImpl(): Promise<{ ran: number; sent: number }> {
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
  const { data: blockedRows } = await sb.from("whatsapp_groups")
    .select("group_id").eq("is_announcement", true).eq("instance_is_admin", false);
  const blocked = new Set((blockedRows ?? []).map((g) => g.group_id as string));
  let totalSent = 0;

  for (const b of rows) {
    await sb.from("whatsapp_broadcasts")
      .update({ status: "sending" } as never).eq("id", b.id);

    let sent = 0;
    let lastErr: string | null = null;

    for (const gid of b.target_group_ids) {
      if (blocked.has(gid)) {
        lastErr = `${gid}: número não é administrador do grupo de avisos`;
        continue;
      }
      try {
        let res;
        const payload = b.payload ?? {};
        if (b.kind === "buttons" && payload.buttons?.length) {
          res = await z.sendButtons(gid, b.body, payload.buttons);
        } else if (b.kind === "poll" && payload.poll?.options?.length) {
          res = await z.sendPoll(gid, payload.poll.question || b.body, payload.poll.options);
        } else if (b.kind === "link" && payload.link?.linkUrl) {
          res = await z.sendLink(gid, {
            message: b.body,
            linkUrl: payload.link.linkUrl,
            title: payload.link.title,
            description: payload.link.description,
            image: payload.link.image,
            linkType: "LARGE",
          });
        } else if (b.media_url && b.media_type === "image") {
          res = await z.sendImage(gid, b.media_url, b.body);
        } else if (b.media_url && b.media_type === "document") {
          const ext = (b.media_filename?.split(".").pop() || "pdf").toLowerCase();
          res = await z.sendDocument(gid, b.media_url, b.media_filename || "arquivo", ext);
          if (b.body) await z.sendText(gid, b.body, 1);
        } else {
          const ytId = extractYoutubeId(b.body);
          if (ytId) {
            const yt = await youtubeInfo(ytId);
            res = await z.sendLink(gid, {
              message: b.body,
              linkUrl: `https://www.youtube.com/watch?v=${ytId}`,
              title: yt.title ?? "YouTube",
              description: yt.author ?? undefined,
              image: youtubeThumb(ytId),
              linkType: "LARGE",
            });
          } else res = await z.sendText(gid, b.body, 1);
        }
        // Só conta como enviado se a Z-API devolveu o ID da mensagem.
        const d = (res.data ?? {}) as { messageId?: string; id?: string; zaapId?: string };
        if (res.ok && (d.messageId || d.id || d.zaapId)) sent++;
        else lastErr = `${gid}: ${res.status} ${res.raw.slice(0, 120)}`;
      } catch (e) {
        lastErr = `${gid}: ${e instanceof Error ? e.message : String(e)}`;
      }
      await new Promise((r) => setTimeout(r, 600));
    }

    const finalStatus = sent === b.target_group_ids.length ? "sent" : sent === 0 ? "failed" : "partial";

    await sb.from("whatsapp_broadcasts")
      .update({
        status: finalStatus,
        sent_count: sent,
        last_error: lastErr,
      } as never).eq("id", b.id);

    // Repetição: cria a próxima ocorrência a partir do horário original.
    const rec = b.recurrence ?? "none";
    if (rec === "daily" || rec === "weekly") {
      const next = new Date(b.scheduled_at);
      const step = rec === "daily" ? 1 : 7;
      do next.setUTCDate(next.getUTCDate() + step); while (next.getTime() <= Date.now());
      await sb.from("whatsapp_broadcasts").insert({
        target_group_ids: b.target_group_ids, body: b.body, media_url: b.media_url,
        media_type: b.media_type, media_filename: b.media_filename,
        scheduled_at: next.toISOString(), total_count: b.target_group_ids.length,
        status: "scheduled", kind: b.kind, payload: b.payload ?? {}, recurrence: rec,
      } as never);
    }

    totalSent += sent;
  }

  return { ran: rows.length, sent: totalSent };
}
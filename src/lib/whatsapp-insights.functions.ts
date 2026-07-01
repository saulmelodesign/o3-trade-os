import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function zapi() {
  return await import("./zapi.server");
}

// Sync chats via Z-API. Populates contact aliases (real names),
// profile pictures and seeds inbox rows so the UI lights up immediately.
// Limitation: Z-API does not expose pre-connection history — only chats
// the connected number currently has, with last preview message.
export const syncChatsFromZapi = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ imported: number; total: number; enriched: number; messages: number }> => {
    const sb = await admin();
    const z = await zapi();

    const { data: aliasRows } = await sb.from("whatsapp_contact_aliases").select("phone, alias");
    const knownAliases = new Set((aliasRows ?? []).map((r) => String(r.phone).replace(/\D/g, "")));

    let imported = 0;
    let total = 0;
    let enriched = 0;
    let messages = 0;
    let page = 1;
    const maxPages = 5;
    const phonesForBackfill: string[] = [];

    while (page <= maxPages) {
      const res = await z.listChats(page, 100);
      if (!res.ok || !Array.isArray(res.data)) break;
      const chats = res.data;
      total += chats.length;
      if (chats.length === 0) break;

      for (const c of chats) {
        if (!c.phone) continue;
        const isGroup = Boolean(c.isGroup) || c.phone.includes("@g.us") || c.phone.includes("-");
        if (isGroup) continue;
        const phone = c.phone.replace(/\D/g, "");
        if (!phone) continue;

        let name = c.name?.trim() || null;
        let picture: string | null = null;
        if (!name && !knownAliases.has(phone)) {
          try {
            const meta = await z.getContactMetadata(phone);
            const n = meta.data?.name?.trim() || meta.data?.short?.trim() || meta.data?.vname?.trim();
            if (n) name = n;
          } catch { /* noop */ }
        }
        try {
          const pic = await z.getProfilePicture(phone);
          picture = pic.data?.link ?? null;
        } catch { /* noop */ }

        if (name && !knownAliases.has(phone)) {
          await sb.from("whatsapp_contact_aliases")
            .upsert({ phone, alias: name }, { onConflict: "phone", ignoreDuplicates: true });
          knownAliases.add(phone);
          enriched++;
        }

        const sentAt = c.lastMessageTime
          ? new Date(c.lastMessageTime * (c.lastMessageTime > 1e12 ? 1 : 1000)).toISOString()
          : new Date().toISOString();

        const { error } = await sb.from("whatsapp_messages").upsert(
          {
            message_id: `seed:${phone}`,
            chat_id: phone,
            is_group: false,
            group_id: null,
            sender_phone: phone,
            sender_name: name,
            direction: "in",
            // body null: o seed só existe para a conversa aparecer na lista.
            // A Z-API multi-device não retorna histórico anterior à conexão,
            // então a UI mostra um estado vazio explicando isso.
            body: null,
            message_type: "seed",
            sent_at: sentAt,
            profile_pic_url: picture,
          } as never,
          { onConflict: "message_id", ignoreDuplicates: true },
        );
        if (!error) imported++;
        if (phonesForBackfill.length < 30) phonesForBackfill.push(phone);
      }
      if (chats.length < 100) break;
      page++;
    }

    // Backfill last 50 messages for top chats so the full history shows up
    // immediately, not only after the per-chat "Histórico" button.
    for (const phone of phonesForBackfill) {
      try {
        const res = await z.fetchChatMessages(phone, 50);
        if (!res.ok || !Array.isArray(res.data)) continue;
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
              is_group: false,
              group_id: null,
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
          if (!error) messages++;
        }
      } catch { /* skip this chat on error */ }
    }
    return { imported, total, enriched, messages };
  },
);

export type DbMessage = {
  id: string;
  message_id: string | null;
  chat_id: string;
  is_group: boolean;
  group_id: string | null;
  sender_phone: string | null;
  sender_name: string | null;
  direction: string;
  body: string | null;
  message_type: string | null;
  sentiment: string | null;
  sent_at: string;
  delivery_status?: string | null;
  reaction?: string | null;
  reply_to_message_id?: string | null;
  media_url?: string | null;
  media_mime?: string | null;
  profile_pic_url?: string | null;
  from_me?: boolean | null;
};

export type ConversationRow = {
  chat_id: string;
  contact_name: string;
  phone: string;
  last_message: string;
  last_message_at: string;
  unread: number;
  sentiment: string;
  total_messages: number;
  profile_pic_url: string | null;
};

export const listConversations = createServerFn({ method: "GET" }).handler(
  async (): Promise<ConversationRow[]> => {
    const sb = await admin();
    const { data, error } = await sb
      .from("whatsapp_messages")
      .select("*")
      .eq("is_group", false)
      .order("sent_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);

    const { data: aliasRows } = await sb.from("whatsapp_contact_aliases").select("phone, alias");
    const aliases = new Map<string, string>();
    for (const a of aliasRows ?? []) aliases.set(String(a.phone).replace(/\D/g, ""), a.alias);

    const byKey = new Map<string, DbMessage[]>();
    for (const m of (data ?? []) as DbMessage[]) {
      const phone = (m.sender_phone || m.chat_id).replace(/\D/g, "");
      const isLid = m.chat_id.includes("@lid");
      if (isLid) continue;
      const key = phone || m.chat_id;
      const arr = byKey.get(key) ?? [];
      arr.push(m);
      byKey.set(key, arr);
    }

    const rows: ConversationRow[] = [];
    for (const [, msgs] of byKey) {
      msgs.sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at));
      const realMsgs = msgs.filter((m) => m.message_type !== "seed");
      const last = realMsgs[0] ?? msgs[0];
      const phone = (last.sender_phone || last.chat_id).replace(/\D/g, "");
      const realName = msgs.map((m) => m.sender_name).find((n) => n && !/^\d+$/.test(n)) ?? null;
      const contact_name = aliases.get(phone) || realName || `+${phone}`;
      const inbound = realMsgs.filter((m) => m.direction === "in");
      const latestSentiments = inbound.slice(0, 5).map((m) => m.sentiment).filter(Boolean) as string[];
      const sentiment = mode(latestSentiments) ?? "Neutro";
      const profile_pic_url = msgs.map((m) => m.profile_pic_url).find(Boolean) ?? null;
      const lastBody = realMsgs.length === 0
        ? "(aguardando novas mensagens)"
        : (last.body ?? `(${last.message_type ?? "mídia"})`);
      rows.push({
        chat_id: last.chat_id,
        contact_name, phone,
        last_message: lastBody,
        last_message_at: last.sent_at,
        unread: inbound.filter((m) => Date.parse(m.sent_at) > Date.now() - 86_400_000).length,
        sentiment,
        total_messages: realMsgs.length,
        profile_pic_url,
      });
    }
    rows.sort((a, b) => Date.parse(b.last_message_at) - Date.parse(a.last_message_at));
    return rows;
  },
);

export const getConversationMessages = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ chatId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<DbMessage[]> => {
    const sb = await admin();
    const { data: rows, error } = await sb
      .from("whatsapp_messages")
      .select("*")
      .eq("chat_id", data.chatId)
      .neq("message_type", "seed")
      .order("sent_at", { ascending: true })
      .limit(500);
    if (error) throw new Error(error.message);
    return (rows ?? []) as DbMessage[];
  });

export type InsightsKpis = {
  totalMessages7d: number; inbound7d: number; outbound7d: number; activeChats7d: number;
  bestDay: string; bestHour: string; avgResponseMin: number;
  heatmap: { day: string; hour: number; value: number }[];
  sentimentMix: { Positivo: number; Neutro: number; Negativo: number };
};
const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const getInsightsKpis = createServerFn({ method: "GET" }).handler(
  async (): Promise<InsightsKpis> => {
    const sb = await admin();
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data, error } = await sb.from("whatsapp_messages").select("*").gte("sent_at", since)
      .order("sent_at", { ascending: true });
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as DbMessage[];
    const inbound = rows.filter((r) => r.direction === "in");
    const outbound = rows.filter((r) => r.direction === "out");

    const counts = new Map<string, number>();
    for (const r of rows) {
      const d = new Date(r.sent_at);
      counts.set(`${DAYS[d.getDay()]}|${d.getHours()}`, (counts.get(`${DAYS[d.getDay()]}|${d.getHours()}`) ?? 0) + 1);
    }
    const max = Math.max(1, ...counts.values());
    const heatmap: InsightsKpis["heatmap"] = [];
    for (const day of ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"])
      for (let h = 8; h <= 20; h++) heatmap.push({ day, hour: h, value: (counts.get(`${day}|${h}`) ?? 0) / max });

    let bestKey = ""; let bestVal = -1;
    for (const [k, v] of counts) if (v > bestVal) ((bestVal = v), (bestKey = k));
    const [bestDay = "—", bestHourStr = "0"] = bestKey.split("|");
    const bestHour = bestKey ? `${bestHourStr}h – ${Number(bestHourStr) + 1}h` : "—";

    const byChat = new Map<string, DbMessage[]>();
    for (const r of rows) (byChat.get(r.chat_id) ?? byChat.set(r.chat_id, []).get(r.chat_id)!).push(r);
    const deltas: number[] = [];
    for (const msgs of byChat.values())
      for (let i = 0; i < msgs.length - 1; i++)
        if (msgs[i].direction === "in" && msgs[i + 1].direction === "out")
          deltas.push(Date.parse(msgs[i + 1].sent_at) - Date.parse(msgs[i].sent_at));
    const avgResponseMin = deltas.length ? Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length / 60000) : 0;

    const mix = { Positivo: 0, Neutro: 0, Negativo: 0 };
    for (const r of inbound) { const s = (r.sentiment as keyof typeof mix) || "Neutro"; if (s in mix) mix[s]++; }

    return {
      totalMessages7d: rows.length, inbound7d: inbound.length, outbound7d: outbound.length,
      activeChats7d: byChat.size, bestDay, bestHour, avgResponseMin, heatmap, sentimentMix: mix,
    };
  },
);

export const classifyPendingSentiment = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ classified: number }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY ausente");
    const sb = await admin();
    const { data, error } = await sb.from("whatsapp_messages").select("id, body")
      .eq("direction", "in").is("sentiment", null).not("body", "is", null)
      .order("sent_at", { ascending: false }).limit(30);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { id: string; body: string }[];
    if (rows.length === 0) return { classified: 0 };

    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const prompt = `Classifique o sentimento de cada mensagem como Positivo, Neutro ou Negativo.
Responda APENAS um JSON: {"results":[{"id":"...","sentiment":"Positivo|Neutro|Negativo"}, ...]}.

Mensagens:
${rows.map((r) => `- id=${r.id} :: ${r.body.slice(0, 240)}`).join("\n")}`;

    const { text } = await generateText({ model, prompt, temperature: 0 });
    const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
    const parsed = JSON.parse(jsonStr) as { results?: { id: string; sentiment: string }[] };
    let n = 0;
    for (const r of parsed.results ?? []) {
      const s = ["Positivo", "Neutro", "Negativo"].includes(r.sentiment) ? r.sentiment : "Neutro";
      const { error: upErr } = await sb.from("whatsapp_messages").update({ sentiment: s }).eq("id", r.id);
      if (!upErr) n++;
    }
    return { classified: n };
  },
);

function mode<T>(arr: T[]): T | undefined {
  const c = new Map<T, number>();
  for (const x of arr) c.set(x, (c.get(x) ?? 0) + 1);
  let best: T | undefined; let bv = 0;
  for (const [k, v] of c) if (v > bv) ((bv = v), (best = k));
  return best;
}

// Back-compat alias for the W-API name still imported elsewhere.
export const syncChatsFromWapi = syncChatsFromZapi;

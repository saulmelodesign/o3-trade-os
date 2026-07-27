import { createServerFn } from "@tanstack/react-start";
import { resolveOriginalName, stripTildePrefix } from "./community-name";
import type { ZChat, ZGroup } from "./zapi.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function zapi() {
  return await import("./zapi.server");
}

export type TopMember = { name: string; count: number };
export type GroupRow = {
  group_id: string;
  name: string;
  picture_url: string | null;
  members: number;
  is_admin: boolean;
  messages7d: number;
  active_members7d: number;
  top_sender: string;
  last_message_at: string;
  sentiment: string;
  health_score: number;
  best_day: string;
  best_hour: string;
  top_members: TopMember[];
};

const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

type SyncResult = {
  groups: number;
  participants: number;
  aliases: number;
  connected: boolean;
  source: "groups" | "chats" | "mixed" | "none";
  error?: string;
};

function arrayFromPayload<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const obj = payload as { data?: unknown; items?: unknown; results?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.results)) return obj.results as T[];
  }
  return [];
}

function normalizeGroupId(value: unknown): string {
  return String(value ?? "").replace(/@g\.us$/i, "").trim();
}

function participantPhone(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function participantDisplay(p: Record<string, unknown>): string | null {
  return resolveOriginalName(
    {
      vname: p.vname as string | null | undefined,
      pushname: (p.pushname ?? p.pushName) as string | null | undefined,
      notify: (p.notify ?? p.notifyName) as string | null | undefined,
      short: p.short as string | null | undefined,
    },
    null,
  );
}

// Sync groups via Z-API. Populates whatsapp_groups + whatsapp_group_participants
// and learns participant names into whatsapp_contact_aliases.
export const syncGroupsFromZapi = createServerFn({ method: "POST" }).handler(
  async (): Promise<SyncResult> => {
    const sb = await admin();
    const z = await zapi();

    const status = await z.getInstanceStatus();
    if (!status.data?.connected) {
      return {
        groups: 0,
        participants: 0,
        aliases: 0,
        connected: false,
        source: "none",
        error: "A instância WhatsApp da Z-API não está conectada. Reconecte o número na Z-API e rode a sincronização novamente.",
      };
    }

    const groupMap = new Map<string, ZGroup>();
    let groupsEndpointOk = false;
    let chatsEndpointOk = false;

    for (let page = 1; page <= 30; page++) {
      const res = await z.listGroups(page, 20);
      if (!res.ok) break;
      groupsEndpointOk = true;
      const rows = arrayFromPayload<ZGroup>(res.data);
      for (const row of rows) {
        const gid = normalizeGroupId(row.phone);
        if (gid) groupMap.set(gid, { ...row, phone: gid });
      }
      if (rows.length < 20) break;
    }

    // Fallback obrigatório: a documentação informa que /chats também retorna IDs de grupos.
    for (let page = 1; page <= 40; page++) {
      const res = await z.listChats(page, 20);
      if (!res.ok) break;
      chatsEndpointOk = true;
      const rows = arrayFromPayload<ZChat>(res.data);
      for (const chat of rows) {
        const gid = normalizeGroupId(chat.phone);
        if (!gid || (!chat.isGroup && !gid.includes("-"))) continue;
        const previous = groupMap.get(gid);
        groupMap.set(gid, {
          ...previous,
          phone: gid,
          name: previous?.name ?? chat.name,
          subject: previous?.subject ?? chat.name,
          imageUrl: previous?.imageUrl ?? chat.imageUrl ?? chat.profileThumbnail,
        });
      }
      if (rows.length < 20) break;
    }

    let groupsSeen = 0; let participants = 0; let aliases = 0;
    for (const g of groupMap.values()) {
        const gid = normalizeGroupId(g.phone);
        if (!gid) continue;
        groupsSeen++;

        let meta = g;
        try {
          const m = await z.getGroupMetadata(gid);
          if (m.ok && m.data) meta = { ...g, ...m.data };
        } catch { /* noop */ }
        if (!meta.participants || meta.participants.length === 0) {
          try {
            const m = await z.getLightGroupMetadata(gid);
            if (m.ok && m.data) meta = { ...meta, ...m.data };
          } catch { /* noop */ }
        }

        const name = stripTildePrefix(meta.subject || meta.name || gid);
        const parts = meta.participants ?? [];

        await sb.from("whatsapp_groups").upsert(
          {
            group_id: gid,
            name,
            description: meta.description ?? null,
            picture_url: meta.imageUrl ?? null,
            owner_phone: meta.owner ?? null,
            participants_count: parts.length > 0 ? parts.length : undefined,
            is_admin: false,
            last_sync_at: new Date().toISOString(),
          } as never,
          { onConflict: "group_id" },
        );

        // Não apaga participantes quando a API retorna metadata incompleta.
        for (const p of parts as unknown as Record<string, unknown>[]) {
          const phone = participantPhone(p.phone);
          if (!phone) continue;
          const display = participantDisplay(p);
          await sb.from("whatsapp_group_participants").upsert(
            {
              group_id: gid, phone, name: display,
              is_admin: Boolean(p.isAdmin), is_super_admin: Boolean(p.isSuperAdmin),
              lid: p.lid ?? p.senderLid ?? null,
            } as never,
            { onConflict: "group_id,phone" },
          );
          participants++;
          if (display) {
            const { error } = await sb.from("whatsapp_contact_aliases")
              .upsert({ phone, alias: display, name_source: "group_metadata" } as never, { onConflict: "phone", ignoreDuplicates: true });
            if (!error) aliases++;
          }
        }

        // seed anchor row in messages so insights pick it up
        await sb.from("whatsapp_messages").upsert(
          {
            message_id: `seed:${gid}`,
            chat_id: gid, is_group: true, group_id: gid,
            sender_phone: null, sender_name: name,
            direction: "in", body: `(grupo "${name}" importado da Z-API)`,
            message_type: "group-seed", sent_at: new Date().toISOString(),
          } as never,
          { onConflict: "message_id", ignoreDuplicates: false },
        );
    }
    return {
      groups: groupsSeen,
      participants,
      aliases,
      connected: true,
      source: groupsEndpointOk && chatsEndpointOk ? "mixed" : groupsEndpointOk ? "groups" : chatsEndpointOk ? "chats" : "none",
    };
  },
);

export const syncGroupsFromWapi = syncGroupsFromZapi; // back-compat alias

export const listGroups = createServerFn({ method: "GET" }).handler(
  async (): Promise<GroupRow[]> => {
    const sb = await admin();

    const { data: gRows, error: gErr } = await sb.from("whatsapp_groups")
      .select("*").order("name", { ascending: true });
    if (gErr) throw new Error(gErr.message);

    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: msgs } = await sb.from("whatsapp_messages")
      .select("group_id, sender_phone, sender_name, sentiment, sent_at, message_type")
      .eq("is_group", true).gte("sent_at", since);

    const byGroup = new Map<string, NonNullable<typeof msgs>>();
    for (const m of msgs ?? []) {
      const k = m.group_id ?? "";
      if (!k) continue;
      const arr = byGroup.get(k) ?? [];
      arr.push(m);
      byGroup.set(k, arr);
    }

    return (gRows ?? []).map((g): GroupRow => {
      const recent = (byGroup.get(g.group_id) ?? []).filter((m) => m.message_type !== "group-seed");
      const senders = new Map<string, number>();
      const dayCounts = new Map<number, number>();
      const hourCounts = new Map<number, number>();
      for (const m of recent) {
        const k = m.sender_name || m.sender_phone || "n/a";
        senders.set(k, (senders.get(k) ?? 0) + 1);
        const d = new Date(m.sent_at);
        dayCounts.set(d.getDay(), (dayCounts.get(d.getDay()) ?? 0) + 1);
        hourCounts.set(d.getHours(), (hourCounts.get(d.getHours()) ?? 0) + 1);
      }
      const sortedSenders = [...senders.entries()].sort((a, b) => b[1] - a[1]);
      const top = sortedSenders[0];
      const top_members: TopMember[] = sortedSenders.slice(0, 5).map(([name, count]) => ({ name, count }));

      const bestDayEntry = [...dayCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      const bestHourEntry = [...hourCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      const best_day = bestDayEntry ? DAYS[bestDayEntry[0]] : "—";
      const best_hour = bestHourEntry ? `${bestHourEntry[0]}h – ${bestHourEntry[0] + 1}h` : "—";

      const sentiments = recent.map((m) => m.sentiment).filter(Boolean) as string[];
      const pos = sentiments.filter((s) => s === "Positivo").length;
      const neg = sentiments.filter((s) => s === "Negativo").length;
      const sent = pos > neg && pos > sentiments.length / 3 ? "Positivo" : neg > pos ? "Negativo" : "Neutro";

      return {
        group_id: g.group_id,
        name: g.name,
        picture_url: g.picture_url,
        members: g.participants_count ?? 0,
        is_admin: g.is_admin ?? false,
        messages7d: recent.length,
        active_members7d: senders.size,
        top_sender: top?.[0] ?? "—",
        last_message_at: recent[0]?.sent_at ?? g.last_sync_at,
        sentiment: sent,
        health_score: Math.min(100, Math.max(0,
          Math.round((recent.length / Math.max(1, g.participants_count || 1)) * 100) +
          (sent === "Positivo" ? 15 : sent === "Negativo" ? -15 : 0),
        )),
        best_day,
        best_hour,
        top_members,
      };
    }).sort((a, b) => b.messages7d - a.messages7d);
  },
);

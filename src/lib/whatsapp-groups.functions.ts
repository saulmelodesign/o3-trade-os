import { createServerFn } from "@tanstack/react-start";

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

// Sync groups via Z-API. Populates whatsapp_groups + whatsapp_group_participants
// and learns participant names into whatsapp_contact_aliases.
export const syncGroupsFromZapi = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ groups: number; participants: number; aliases: number }> => {
    const sb = await admin();
    const z = await zapi();

    let groupsSeen = 0; let participants = 0; let aliases = 0;
    let page = 1;
    while (page <= 5) {
      const res = await z.listGroups(page, 100);
      if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) break;
      for (const g of res.data) {
        const gid = g.phone || "";
        if (!gid) continue;
        groupsSeen++;

        let meta = g;
        try {
          const m = await z.getGroupMetadata(gid);
          if (m.ok && m.data) meta = { ...g, ...m.data };
        } catch { /* noop */ }

        const name = meta.subject || meta.name || gid;
        const parts = meta.participants ?? [];

        await sb.from("whatsapp_groups").upsert(
          {
            group_id: gid,
            name,
            description: meta.description ?? null,
            picture_url: meta.imageUrl ?? null,
            owner_phone: meta.owner ?? null,
            participants_count: parts.length,
            is_admin: false,
            last_sync_at: new Date().toISOString(),
          } as never,
          { onConflict: "group_id" },
        );

        // wipe + reinsert participants
        await sb.from("whatsapp_group_participants").delete().eq("group_id", gid);
        for (const p of parts) {
          const phone = (p.phone ?? "").replace(/\D/g, "");
          if (!phone) continue;
          const display = p.name || p.short || null;
          await sb.from("whatsapp_group_participants").upsert(
            {
              group_id: gid, phone, name: display,
              is_admin: Boolean(p.isAdmin), is_super_admin: Boolean(p.isSuperAdmin),
            } as never,
            { onConflict: "group_id,phone" },
          );
          participants++;
          if (display) {
            const { error } = await sb.from("whatsapp_contact_aliases")
              .upsert({ phone, alias: display }, { onConflict: "phone", ignoreDuplicates: true });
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
      if (res.data.length < 100) break;
      page++;
    }
    return { groups: groupsSeen, participants, aliases };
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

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
  /** Grupo de avisos onde o número conectado não é admin — envio é descartado. */
  post_blocked: boolean;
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

export type SyncResult = {
  groups: number;
  participants: number;
  aliases: number;
  removed: number;
  connected: boolean;
  source: "groups" | "chats" | "mixed" | "none";
  error?: string;
};


const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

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

export async function syncGroupsFromZapiImpl(): Promise<SyncResult> {
  const sb = await admin();
  const z = await zapi();

  const status = await z.getInstanceStatus();
  if (!status.data?.connected) {
    return {
      groups: 0,
      participants: 0,
      aliases: 0,
      removed: 0,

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

  let groupsSeen = 0;
  let participants = 0;
  let aliases = 0;
  let removed = 0;
  // Sincroniza vários grupos em paralelo (lotes de 4) em vez de um a um.
  const list = [...groupMap.values()].filter((g) => normalizeGroupId(g.phone));
  groupsSeen = list.length;
  for (let i = 0; i < list.length; i += 4) {
    const results = await Promise.all(list.slice(i, i + 4).map((g) => syncOneGroup(sb, z, g)));
    for (const res of results) {
      participants += res.participants;
      aliases += res.aliases;
      removed += res.removed;
    }
  }

  return {
    groups: groupsSeen,
    participants,
    aliases,
    removed,
    connected: true,
    source: groupsEndpointOk && chatsEndpointOk ? "mixed" : groupsEndpointOk ? "groups" : chatsEndpointOk ? "chats" : "none",
  };
}

let identityCache: { phone: string; lid: string | null; at: number } | null = null;
async function getInstanceIdentity() {
  if (identityCache && Date.now() - identityCache.at < 600_000) return identityCache;
  try {
    const z = await import("./zapi.server");
    const r = await z.zapiGET<{ phone?: string; lid?: string }>("/device");
    if (!r.data?.phone) return null;
    identityCache = { phone: String(r.data.phone).replace(/\D/g, ""), lid: r.data.lid?.split("@")[0] ?? null, at: Date.now() };
    return identityCache;
  } catch { return null; }
}

// Sincroniza um grupo: metadata + participantes, reconciliando a lista
// (remove quem não pertence mais ao grupo).
async function syncOneGroup(
  sb: Awaited<ReturnType<typeof admin>>,
  z: Awaited<ReturnType<typeof zapi>>,
  g: ZGroup,
): Promise<{ participants: number; aliases: number; removed: number }> {
  const gid = normalizeGroupId(g.phone);
  let participants = 0;
  let aliases = 0;
  let removed = 0;

  let meta = g;
  try {
    const m = await z.getGroupMetadata(gid);
    if (m.ok && m.data) meta = { ...g, ...m.data };
  } catch {
    // noop
  }
  if (!meta.participants || meta.participants.length === 0) {
    try {
      const m = await z.getLightGroupMetadata(gid);
      if (m.ok && m.data) meta = { ...meta, ...m.data };
    } catch {
      // noop
    }
  }

  // Foto: só consulta de novo se a metadata não trouxe.
  if (!meta.imageUrl) try {
    const pic = await z.getProfilePicture(gid);
    const link = pic.ok ? (pic.data as { link?: string } | null)?.link : undefined;
    if (link && /^https?:/.test(link)) meta = { ...meta, imageUrl: link };
  } catch {
    // noop
  }

  const name = stripTildePrefix(meta.subject || meta.name || gid);
  const parts = meta.participants ?? [];

  // Grupo de avisos de comunidade: só administradores postam.
  const m2 = meta as unknown as { isGroupAnnouncement?: boolean; communityId?: string };
  const me = await getInstanceIdentity();
  // O metadata do grupo nem sempre marca o grupo de avisos; a comunidade marca.
  let isAnnouncement = Boolean(m2.isGroupAnnouncement);
  if (!isAnnouncement && m2.communityId) {
    try {
      const z = await import("./zapi.server");
      const c = await z.zapiGET<{ subGroups?: { phone?: string; isGroupAnnouncement?: boolean }[] }>(`/communities-metadata/${m2.communityId}`);
      isAnnouncement = Boolean(c.data?.subGroups?.find((sg) => sg.phone === gid)?.isGroupAnnouncement);
    } catch { /* mantém */ }
  }
  const meAdmin = me
    ? (parts as Array<{ phone?: string; lid?: string; isAdmin?: boolean; isSuperAdmin?: boolean }>).some(
        (p) => (p.isAdmin || p.isSuperAdmin) &&
          (String(p.phone ?? "").replace(/\D/g, "") === me.phone || (me.lid && String(p.lid ?? p.phone ?? "").startsWith(me.lid))),
      )
    : null;

  await sb.from("whatsapp_groups").upsert(
    {
      group_id: gid,
      name,
      description: meta.description ?? null,
      ...(meta.imageUrl ? { picture_url: meta.imageUrl } : {}),
      owner_phone: meta.owner ?? null,
      participants_count: parts.length > 0 ? parts.length : undefined,
      is_admin: meAdmin ?? false,
      is_announcement: isAnnouncement,
      community_id: m2.communityId ?? null,
      instance_is_admin: meAdmin,
      last_sync_at: new Date().toISOString(),
    } as never,
    { onConflict: "group_id" },
  );

  const { recordContactIdentity, resolvePhoneFromLid } = await import("./contact-identity.server");

  const seenPhones = new Set<string>();
  const rows: { phone: string; lid: string | null; display: string | null; p: Record<string, unknown> }[] = [];
  for (const p of parts as unknown as Record<string, unknown>[]) {
    const lid = (p.lid ?? p.senderLid ?? null) as string | null;
    let phone = participantPhone(p.phone);
    if (!phone && lid) phone = (await resolvePhoneFromLid(sb, lid, gid)) ?? "";
    if (!phone || seenPhones.has(phone)) continue;
    seenPhones.add(phone);
    rows.push({ phone, lid, display: participantDisplay(p), p });
  }
  // Uma única gravação para todos os participantes do grupo.
  if (rows.length > 0) {
    await sb.from("whatsapp_group_participants").upsert(
      rows.map((r) => ({
        group_id: gid,
        phone: r.phone,
        is_admin: Boolean(r.p.isAdmin),
        is_super_admin: Boolean(r.p.isSuperAdmin),
        lid: r.lid ?? null,
      })) as never,
      { onConflict: "group_id,phone" },
    );
    participants = rows.length;
  }
  // Identidade só para quem trouxe nome ou LID (evita milhares de gravações inúteis).
  const needIdentity = rows.filter((r) => r.display || r.lid);
  for (let i = 0; i < needIdentity.length; i += 10) {
    const out = await Promise.all(
      needIdentity.slice(i, i + 10).map((r) =>
        recordContactIdentity(sb, { phone: r.phone, lid: r.lid, name: r.display || null, source: "group_metadata", groupId: gid }),
      ),
    );
    aliases += out.filter((o) => o.nameApplied).length;
  }

  // Reconciliação: só remove quando a resposta do WhatsApp é confiável.
  if (seenPhones.size > 0) {
    const { data: stored } = await sb
      .from("whatsapp_group_participants")
      .select("phone")
      .eq("group_id", gid);
    const storedPhones = (stored ?? []).map((r) => participantPhone(r.phone)).filter(Boolean);
    const stale = storedPhones.filter((p) => !seenPhones.has(p));
    // Piso de segurança: nunca apagar mais de 20% (ou 25 linhas) de uma vez,
    // para uma resposta parcial da API não zerar o grupo.
    const maxRemovals = Math.max(25, Math.floor(storedPhones.length * 0.2));
    if (stale.length > 0 && stale.length <= maxRemovals) {
      const { error } = await sb
        .from("whatsapp_group_participants")
        .delete()
        .eq("group_id", gid)
        .in("phone", stale);
      if (!error) removed = stale.length;
    }
  }

  await sb.from("whatsapp_messages").upsert(
    {
      message_id: `seed:${gid}`,
      chat_id: gid,
      is_group: true,
      group_id: gid,
      sender_phone: null,
      sender_name: name,
      direction: "in",
      body: `(grupo "${name}" importado da Z-API)`,
      message_type: "group-seed",
      sent_at: new Date().toISOString(),
    } as never,
    { onConflict: "message_id", ignoreDuplicates: false },
  );

  return { participants, aliases, removed };
}

// Revalida apenas um grupo (usado pelo botão "Revalidar membros").
export async function revalidateGroupMembersImpl(groupId: string) {
  const sb = await admin();
  const z = await zapi();
  const gid = normalizeGroupId(groupId);
  const res = await syncOneGroup(sb, z, { phone: gid } as ZGroup);
  const { data: g } = await sb
    .from("whatsapp_groups")
    .select("participants_count")
    .eq("group_id", gid)
    .maybeSingle();
  return { ...res, participants_count: g?.participants_count ?? 0 };
}


export async function listGroupsImpl(): Promise<GroupRow[]> {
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
      post_blocked: Boolean(g.is_announcement) && g.instance_is_admin === false,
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
}
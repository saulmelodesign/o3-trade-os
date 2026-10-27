// Community management: group detail data, member profiles (birthdays),
// welcome templates and recent message history.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  looksLikePlaceholder,
  resolveDisplayName,
  resolveOriginalName,
  stripTildePrefix,
  type NameSource,
} from "./community-name";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type AliasRow = {
  phone: string;
  alias: string | null;
  avatar_url?: string | null;
  name_source?: string | null;
  lid?: string | null;
};

type ContactListStats = {
  names: Map<string, string>;
  lids: Map<string, string>;
  contactsScanned: number;
};

type ParticipantNameStats = {
  names: Map<string, string>;
  lids: Map<string, string>;
  scanned: number;
};

function phoneDigits(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function usableName(value: string | null | undefined): string | null {
  const cleaned = stripTildePrefix((value ?? "").trim());
  return cleaned && !looksLikePlaceholder(cleaned) ? cleaned : null;
}

function normalizeLid(value: unknown): string | null {
  const s = String(value ?? "").trim();
  return s.endsWith("@lid") ? s : null;
}

function objectArray(payload: unknown): Record<string, unknown>[] {
  const obj = payload && !Array.isArray(payload) && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  const nestedData = obj?.data && !Array.isArray(obj.data) && typeof obj.data === "object" ? (obj.data as Record<string, unknown>) : null;
  const arr = Array.isArray(payload)
    ? payload
    : Array.isArray(obj?.participants)
      ? obj.participants
      : Array.isArray(obj?.contacts)
        ? obj.contacts
        : Array.isArray(obj?.items)
          ? obj.items
          : Array.isArray(obj?.results)
            ? obj.results
            : Array.isArray(obj?.data)
              ? obj.data
              : Array.isArray(nestedData?.participants)
                ? nestedData.participants
                : [];
  return arr.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item));
}

function recordPhone(record: Record<string, unknown>): string {
  return phoneDigits(record.phone ?? record.phoneNumber ?? record.number ?? record.id ?? record.participant ?? record.jid);
}

function recordLid(record: Record<string, unknown>): string | null {
  return normalizeLid(record.lid ?? record.senderLid ?? record.participantLid ?? record.chatLid ?? record.contactLid);
}

function recordName(record: Record<string, unknown>, includeDisplayName = false): string | null {
  return (
    usableName(record.vname as string | null | undefined) ||
    usableName((record.pushname ?? record.pushName) as string | null | undefined) ||
    usableName((record.notify ?? record.notifyName) as string | null | undefined) ||
    usableName(record.short as string | null | undefined) ||
    (includeDisplayName
      ? usableName((record.name ?? record.displayName ?? record.formattedName) as string | null | undefined)
      : null)
  );
}

function lidToPhoneMap(phoneToLid: Map<string, string>) {
  const lidToPhone = new Map<string, string>();
  for (const [phone, lid] of phoneToLid) lidToPhone.set(lid, phone);
  return lidToPhone;
}

function collectParticipantNames(
  rows: Record<string, unknown>[],
  targetPhones: Set<string>,
  phoneToLid: Map<string, string>,
  includeDisplayName = false,
): ParticipantNameStats {
  const names = new Map<string, string>();
  const lids = new Map<string, string>();
  const lidToPhone = lidToPhoneMap(phoneToLid);

  for (const row of rows) {
    const rawPhone = recordPhone(row);
    const lid = recordLid(row);
    const phone = rawPhone && targetPhones.has(rawPhone) ? rawPhone : lid ? lidToPhone.get(lid) ?? "" : "";
    if (!phone || !targetPhones.has(phone)) continue;
    if (lid) lids.set(phone, lid);
    if (names.has(phone)) continue;
    const name = recordName(row, includeDisplayName);
    if (name) names.set(phone, name);
  }

  return { names, lids, scanned: rows.length };
}

function getHistorySenderPhone(message: Record<string, unknown>, groupId?: string): string {
  const groupDigits = phoneDigits(groupId);
  const candidates = [
    message.participantPhone,
    message.senderPhone,
    message.sender_phone,
    message.participant,
    message.author,
    message.from,
    message.phone,
  ];
  for (const candidate of candidates) {
    const digits = phoneDigits(candidate);
    if (digits && digits !== groupDigits) return digits;
  }
  return "";
}

function getHistorySenderName(message: Record<string, unknown>): string | null {
  return usableName(
    (message.senderName as string | undefined) ??
      (message.sender_name as string | undefined) ??
      (message.notifyName as string | undefined) ??
      (message.pushName as string | undefined) ??
      (message.pushname as string | undefined),
  );
}

async function loadContactListOriginalNames(
  listContacts: (page?: number, pageSize?: number) => Promise<{ ok: boolean; data: unknown; status: number; raw: string }>,
  targetPhones: Set<string>,
  phoneToLid = new Map<string, string>(),
): Promise<ContactListStats> {
  const names = new Map<string, string>();
  const lids = new Map<string, string>();
  let contactsScanned = 0;
  // A instância atual limita efetivamente a 20 por página.
  const pageSize = 20;
  const maxPages = 25;

  for (let page = 1; page <= maxPages; page++) {
    const res = await listContacts(page, pageSize);
    if (!res.ok) break;

    const contacts = objectArray(res.data);

    contactsScanned += contacts.length;
    const batch = collectParticipantNames(contacts, targetPhones, phoneToLid, false);
    for (const [phone, lid] of batch.lids) lids.set(phone, lid);
    for (const [phone, name] of batch.names) if (!names.has(phone)) names.set(phone, name);

    if (contacts.length < pageSize || names.size >= targetPhones.size) break;
  }

  return { names, lids, contactsScanned };
}

async function loadChatListNames(
  listChats: (page?: number, pageSize?: number) => Promise<{ ok: boolean; data: unknown; status: number; raw: string }>,
  targetPhones: Set<string>,
  phoneToLid = new Map<string, string>(),
): Promise<ParticipantNameStats> {
  const names = new Map<string, string>();
  const lids = new Map<string, string>();
  let scanned = 0;
  const pageSize = 20;
  const maxPages = 30;

  for (let page = 1; page <= maxPages; page++) {
    const res = await listChats(page, pageSize);
    if (!res.ok) break;
    const rows = objectArray(res.data);
    scanned += rows.length;
    const batch = collectParticipantNames(rows, targetPhones, phoneToLid, true);
    for (const [phone, lid] of batch.lids) lids.set(phone, lid);
    for (const [phone, name] of batch.names) if (!names.has(phone)) names.set(phone, name);
    if (rows.length < pageSize || names.size >= targetPhones.size) break;
  }

  return { names, lids, scanned };
}

export type CommunityMember = {
  phone: string;
  name: string;
  // Origem do nome exibido — o front usa para mostrar um indicador quando
  // não foi possível obter o nome original do WhatsApp.
  name_source: NameSource;
  avatar_url: string | null;
  is_admin: boolean;
  messages_count: number;
  engagement_pct: number;
  birthday: string | null;
  is_birthday_today: boolean;
};

export type CommunityGroupDetail = {
  group_id: string;
  name: string;
  description: string | null;
  picture_url: string | null;
  members: CommunityMember[];
  participants_count: number;
  messages_total_7d: number;
  birthdays_today: CommunityMember[];
  welcome_enabled: boolean;
  welcome_template: string;
};

export const getCommunityGroupDetail = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<CommunityGroupDetail> => {
    const sb = await admin();
    const [{ data: g }, { data: parts }, { data: identities }, { data: profiles }, { data: welcome }, { data: allGroups }, { data: aliases }] =
      await Promise.all([
        sb
          .from("whatsapp_groups")
          .select("group_id, name, description, picture_url, participants_count")
          .eq("group_id", data.groupId)
          .maybeSingle(),
        sb
          .from("whatsapp_group_participants")
          .select("phone, name, is_admin")
          .eq("group_id", data.groupId),
        sb.from("whatsapp_contact_identity").select("phone, name, name_source, avatar_url"),
        sb.from("community_member_profile").select("phone, birthday, display_name"),
        sb
          .from("community_welcome")
          .select("enabled, template")
          .eq("group_id", data.groupId)
          .maybeSingle(),
        sb.from("whatsapp_groups").select("name"),
        sb.from("whatsapp_contact_aliases").select("phone, alias"),
      ]);
    const phonesHere = (parts ?? []).map((p) => String(p.phone).replace(/\D/g, ""));
    const { data: crossNames } = phonesHere.length
      ? await sb.from("whatsapp_group_participants").select("phone, name").in("phone", phonesHere).not("name", "is", null)
      : { data: [] as { phone: string; name: string | null }[] };
    const legacyByPhone = new Map<string, string[]>();
    for (const r of [...(crossNames ?? []), ...((aliases ?? []) as { phone: string; alias: string | null }[]).map((a) => ({ phone: a.phone, name: a.alias }))]) {
      const ph = String(r.phone).replace(/\D/g, "");
      if (!r.name) continue;
      const arr = legacyByPhone.get(ph) ?? [];
      arr.push(r.name);
      legacyByPhone.set(ph, arr);
    }
    const groupNameSet = new Set(((allGroups ?? []) as { name: string | null }[]).map((x) => (x.name ?? "").trim().toLowerCase()).filter(Boolean));
    const { resolveMemberName } = await import("./member-name");

    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: msgs } = await sb
      .from("whatsapp_messages")
      .select("sender_phone")
      .eq("group_id", data.groupId)
      .neq("message_type", "group-seed")
      .gte("sent_at", since);

    const counts = new Map<string, number>();
    for (const m of msgs ?? []) {
      const p = (m.sender_phone ?? "").replace(/\D/g, "");
      if (!p) continue;
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
    const total = msgs?.length ?? 0;

    const identityMap = new Map<string, { name: string | null; name_source: string | null; avatar_url: string | null }>();
    for (const a of identities ?? [])
      identityMap.set(String(a.phone).replace(/\D/g, ""), {
        name: a.name ?? null,
        name_source: a.name_source ?? null,
        avatar_url: (a as { avatar_url?: string | null }).avatar_url ?? null,
      });

    const profMap = new Map<string, { birthday: string | null; display_name: string | null }>();
    for (const p of profiles ?? [])
      profMap.set(String(p.phone).replace(/\D/g, ""), {
        birthday: p.birthday,
        display_name: p.display_name,
      });

    const today = new Date();
    const todayMD = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const members: CommunityMember[] = (parts ?? [])
      .map((p) => {
        const phone = String(p.phone).replace(/\D/g, "");
        const prof = profMap.get(phone);
        const identity = identityMap.get(phone);
        const r = resolveMemberName({
          phone,
          identity: identity ?? null,
          manual: prof?.display_name ?? null,
          legacy: legacyByPhone.get(phone) ?? [],
          groupNames: groupNameSet,
        });
        const name = r.name;
        const source: NameSource = r.strong ? "pushname" : r.source === "missing" ? "phone" : "profile";
        const c = counts.get(phone) ?? 0;
        const bday = prof?.birthday ?? null;
        const md = bday ? bday.slice(5, 10) : null;
        return {
          phone,
          name,
          name_source: source,
          avatar_url: identity?.avatar_url ?? null,
          is_admin: Boolean(p.is_admin),
          messages_count: c,
          engagement_pct: total ? Math.round((c / total) * 1000) / 10 : 0,
          birthday: bday,
          is_birthday_today: md === todayMD,
        };
      })
      .sort((a, b) => b.messages_count - a.messages_count);

    return {
      group_id: data.groupId,
      name: g?.name ?? data.groupId,
      description: g?.description ?? null,
      picture_url: g?.picture_url ?? null,
      members,
      participants_count: (g as { participants_count?: number } | null)?.participants_count ?? members.length,
      messages_total_7d: total,
      birthdays_today: members.filter((m) => m.is_birthday_today),
      welcome_enabled: welcome?.enabled ?? false,
      welcome_template: welcome?.template ?? "Olá {nome}! Boas-vindas ao grupo 👋",
    };
  });

export type GroupMessageRow = {
  id: string;
  sender_name: string | null;
  sender_phone: string | null;
  body: string | null;
  message_type: string | null;
  sent_at: string;
  direction: string;
  media_url: string | null;
};

export const getGroupMessages = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({ groupId: z.string().min(1), limit: z.number().int().min(1).max(1000).default(300) })
      .parse(d),
  )
  .handler(async ({ data }): Promise<GroupMessageRow[]> => {
    const sb = await admin();
    const { data: rows, error } = await sb
      .from("whatsapp_messages")
      .select("id, sender_name, sender_phone, body, message_type, sent_at, direction, media_url")
      .eq("group_id", data.groupId)
      .neq("message_type", "group-seed")
      .order("sent_at", { ascending: true })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as GroupMessageRow[];
  });

export const updateMemberProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        phone: z.string().min(5),
        birthday: z.string().nullable().optional(),
        display_name: z.string().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    const { error } = await sb.from("community_member_profile").upsert(
      {
        phone,
        birthday: data.birthday ?? null,
        display_name: data.display_name ?? null,
      } as never,
      { onConflict: "phone" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const upsertWelcomeConfig = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        groupId: z.string().min(1),
        enabled: z.boolean(),
        template: z.string().min(1).max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("community_welcome").upsert(
      {
        group_id: data.groupId,
        enabled: data.enabled,
        template: data.template,
      } as never,
      { onConflict: "group_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Sincroniza nomes de exibição preferindo o pushname (nome original do
// WhatsApp) em vez do nome salvo no aparelho do dono da instância.
// Para cada participante:
//   - Consulta /contacts/{phone} e escolhe: vname → notify/pushname →
//     short → name (agenda). Se só sobrar "name", usa como último recurso.
//   - Se o nome atual salvo em whatsapp_group_participants for placeholder
//     ("+55...", vazio) OU igual ao "name" da agenda, sobrescreve.
export const syncGroupMemberNames = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        groupId: z.string().min(1),
        refreshAvatars: z.boolean().optional().default(false),
      })
      .parse(d),
  )
  .handler(
    async ({
      data,
    }): Promise<{
      updated: number;
      total: number;
      avatars: number;
      names_cleaned: number;
      contacts_scanned: number;
      names_found: number;
      still_missing: number;
      by_source: Record<string, number>;
    }> => {
      const sb = await admin();
      const { getGroupMetadata, getLightGroupMetadata, getContactMetadata, getChatMetadata, getProfilePicture, fetchChatMessages, listContacts, listChats } =
        await import("./zapi.server");
      const { data: parts } = await sb
        .from("whatsapp_group_participants")
        .select("phone, name, lid")
        .eq("group_id", data.groupId);

      const phones = (parts ?? []).map((p) => phoneDigits(p.phone)).filter(Boolean);
      const targetPhones = new Set(phones);
      const phoneToLid = new Map<string, string>();
      for (const p of parts ?? []) {
        const phone = phoneDigits(p.phone);
        const lid = normalizeLid((p as { lid?: string | null }).lid);
        if (phone && lid) phoneToLid.set(phone, lid);
      }

      // FONTE PRIMÁRIA: histórico de mensagens do grupo via Z-API.
      // senderName é o pushname/vname original do WhatsApp — independente
      // da agenda do dono da instância. Cobre todo participante que já
      // enviou pelo menos uma mensagem no grupo.
      const historyPushnameMap = new Map<string, string>();
      try {
        const hist = await fetchChatMessages(data.groupId, 1000);
        for (const raw of hist.data ?? []) {
          const m = raw as Record<string, unknown>;
          const ph = getHistorySenderPhone(m, data.groupId);
          if (!ph || historyPushnameMap.has(ph)) continue;
          const cleaned = getHistorySenderName(m);
          if (cleaned) historyPushnameMap.set(ph, cleaned);
        }
      } catch (e) {
        console.warn("[syncGroupMemberNames] fetchChatMessages (group history) failed", e);
      }

      // Nomes do metadata do grupo (podem vir do aparelho — usados só como fallback).
      const metaNames = new Map<string, string>();
      try {
        const gm = await getGroupMetadata(data.groupId);
        const batch = collectParticipantNames(objectArray(gm.data?.participants ?? []), targetPhones, phoneToLid, true);
        for (const [phone, lid] of batch.lids) phoneToLid.set(phone, lid);
        for (const [phone, name] of batch.names) metaNames.set(phone, name);
      } catch (e) {
        console.warn("[syncGroupMemberNames] getGroupMetadata failed", e);
      }
      try {
        const gm = await getLightGroupMetadata(data.groupId);
        const batch = collectParticipantNames(objectArray(gm.data?.participants ?? []), targetPhones, phoneToLid, true);
        for (const [phone, lid] of batch.lids) phoneToLid.set(phone, lid);
        for (const [phone, name] of batch.names) if (!metaNames.has(phone)) metaNames.set(phone, name);
      } catch (e) {
        console.warn("[syncGroupMemberNames] getLightGroupMetadata failed", e);
      }

      const wapiNames = new Map<string, string>();
      try {
        const { getWapiGroupParticipants, getWapiGroupMetadata } = await import("./wapi.server");
        const [wp, wm] = await Promise.allSettled([
          getWapiGroupParticipants(data.groupId),
          getWapiGroupMetadata(data.groupId),
        ]);
        for (const res of [wp, wm]) {
          if (res.status !== "fulfilled" || !res.value.ok) continue;
          const batch = collectParticipantNames(objectArray(res.value.data), targetPhones, phoneToLid, true);
          for (const [phone, lid] of batch.lids) phoneToLid.set(phone, lid);
          for (const [phone, name] of batch.names) if (!wapiNames.has(phone)) wapiNames.set(phone, name);
        }
      } catch (e) {
        console.warn("[syncGroupMemberNames] W-API fallback unavailable", e);
      }

      const { data: existingAliases } = await sb
        .from("whatsapp_contact_aliases")
        .select("phone, alias, avatar_url, name_source, lid");
      const aliasAvatarMap = new Map<string, string | null>();
      const aliasMap = new Map<string, AliasRow>();
      for (const a of existingAliases ?? []) {
        const phone = phoneDigits(a.phone);
        aliasAvatarMap.set(
          phone,
          (a as { avatar_url?: string | null }).avatar_url ?? null,
        );
        aliasMap.set(phone, a as AliasRow);
        const lid = normalizeLid((a as AliasRow).lid);
        if (phone && lid && !phoneToLid.has(phone)) phoneToLid.set(phone, lid);
      }

      let updated = 0;
      let avatars = 0;
      let names_cleaned = 0;

      // Fallback map: último sender_name original vindo do webhook (pushname),
      // por telefone. Usado quando /contacts não retorna nada útil.
      const senderNameMap = new Map<string, string>();
      const { names: contactListNameMap, lids: contactListLids, contactsScanned } = await loadContactListOriginalNames(
        listContacts,
        targetPhones,
        phoneToLid,
      );
      for (const [phone, lid] of contactListLids) if (!phoneToLid.has(phone)) phoneToLid.set(phone, lid);
      const chatList = await loadChatListNames(listChats, targetPhones, phoneToLid);
      for (const [phone, lid] of chatList.lids) if (!phoneToLid.has(phone)) phoneToLid.set(phone, lid);

      if (phones.length > 0) {
        const { data: recent } = await sb
          .from("whatsapp_messages")
          .select("sender_phone, sender_name")
          .in("sender_phone", phones)
          .neq("message_type", "group-seed")
          .not("sender_name", "is", null)
          .order("sent_at", { ascending: false })
          .limit(2000);
        for (const r of recent ?? []) {
          const ph = String(r.sender_phone ?? "").replace(/\D/g, "");
          if (!ph || senderNameMap.has(ph)) continue;
          const cleaned = stripTildePrefix((r.sender_name ?? "").trim());
          if (cleaned && !looksLikePlaceholder(cleaned)) senderNameMap.set(ph, cleaned);
        }
      }

      let namesFound = 0;
      let stillMissing = 0;
      const bySource: Record<string, number> = {
        group_history: 0,
        webhook: 0,
        contact_list: 0,
        contact_metadata: 0,
        chat_list: 0,
        chat_metadata: 0,
        wapi: 0,
        group_metadata: 0,
        tilde: 0,
        manual: 0,
      };

      for (const p of parts ?? []) {
        const phone = phoneDigits(p.phone);
        if (!phone) continue;
        const lid = phoneToLid.get(phone) ?? null;
        const currentLid = normalizeLid((p as { lid?: string | null }).lid);
        if (lid && lid !== currentLid) {
          await sb
            .from("whatsapp_group_participants")
            .update({ lid } as never)
            .eq("group_id", data.groupId)
            .eq("phone", phone);
        }
        const alias = aliasMap.get(phone);
        const currentAlias = stripTildePrefix((alias?.alias ?? "").trim());
        const aliasIsManual = alias?.name_source === "manual";
        const manualAlias = aliasIsManual ? usableName(currentAlias) : null;

        // Nova cascata (mais confiável primeiro):
        // 1) senderName do histórico Z-API do próprio grupo (pushname puro)
        // 2) sender_name histórico no DB (webhook em tempo real)
        // 3) /contacts paginado — vname/pushname/notify/short, sem nome da agenda
        // 4) /contacts/{phone} — vname/pushname/notify/short
        // 5) nome já salvo com "~" limpo — indica pushname capturado antes
        // 6) /group-metadata — fallback final
        const fromHistory = historyPushnameMap.get(phone) ?? null;
        const fromSenderDb = senderNameMap.get(phone) ?? null;
        const fromContactList = contactListNameMap.get(phone) ?? null;
        const fromChatList = chatList.names.get(phone) ?? null;
        const fromWapi = wapiNames.get(phone) ?? null;

        let contactMetaName: string | null = null;
        let chatName: string | null = null;
        // Só bate em /contacts se as fontes gratuitas falharam.
        if (!fromHistory && !fromSenderDb && !fromContactList && !fromChatList && !fromWapi && !manualAlias) {
          for (const identifier of Array.from(new Set([phone, lid].filter(Boolean))) as string[]) {
            try {
              const r = await getContactMetadata(identifier);
              contactMetaName = resolveOriginalName(r.data ?? {}, null);
              if (contactMetaName) break;
            } catch (e) {
              console.warn("[syncGroupMemberNames] getContactMetadata failed", identifier, e);
            }
          }
        }
        if (!fromHistory && !fromSenderDb && !fromContactList && !fromChatList && !fromWapi && !contactMetaName && !manualAlias) {
          for (const identifier of Array.from(new Set([phone, lid].filter(Boolean))) as string[]) {
            try {
              const c = await getChatMetadata(identifier);
              chatName = recordName((c.data ?? {}) as Record<string, unknown>, true);
              if (chatName) break;
            } catch (e) {
              console.warn("[syncGroupMemberNames] getChatMetadata failed", identifier, e);
            }
          }
        }
        const currentRaw = (p.name ?? "").trim();
        const currentClean = stripTildePrefix(currentRaw);
        const hadTilde = currentRaw !== currentClean && currentRaw.length > 0;
        const fromExistingTilde = hadTilde ? usableName(currentClean) : null;

        const originalName =
          fromHistory ||
          fromSenderDb ||
          fromContactList ||
          contactMetaName ||
          fromChatList ||
          chatName ||
          fromWapi ||
          fromExistingTilde ||
          metaNames.get(phone) ||
          null;
        const source = fromHistory
          ? "group_history"
          : fromSenderDb
            ? "webhook"
            : fromContactList
              ? "contact_list"
              : contactMetaName
                ? "contact_metadata"
                : fromChatList
                  ? "chat_list"
                  : chatName
                    ? "chat_metadata"
                    : fromWapi
                      ? "wapi"
                      : fromExistingTilde
                        ? "tilde"
                        : metaNames.get(phone)
                          ? "group_metadata"
                          : "pushname";

        // Foto de perfil: busca quando ainda não temos OU quando refreshAvatars=true.
        let avatar_url: string | null = aliasAvatarMap.get(phone) ?? null;
        if (!avatar_url || data.refreshAvatars) {
          for (const identifier of Array.from(new Set([phone, lid].filter(Boolean))) as string[]) {
            try {
              const pic = await getProfilePicture(identifier);
              if (pic.ok && pic.data?.link && pic.data.link !== "null" && pic.data.link !== avatar_url) {
                avatar_url = pic.data.link;
                avatars++;
                break;
              } else if (!pic.ok) {
                console.warn("[syncGroupMemberNames] getProfilePicture non-ok", identifier, pic.status);
              }
            } catch (e) {
              console.warn("[syncGroupMemberNames] getProfilePicture failed", identifier, e);
            }
          }
        }

        if (manualAlias) {
          if (looksLikePlaceholder(currentClean) || currentClean !== manualAlias) {
            await sb
              .from("whatsapp_group_participants")
              .update({ name: manualAlias } as never)
              .eq("group_id", data.groupId)
              .eq("phone", phone);
            updated++;
          }
          if (avatar_url && avatar_url !== alias?.avatar_url) {
            await sb
              .from("whatsapp_contact_aliases")
              .upsert({ phone, alias: manualAlias, avatar_url, lid, name_source: "manual" } as never, { onConflict: "phone" });
          }
          namesFound++;
          bySource.manual++;
        } else if (originalName) {
          if (looksLikePlaceholder(currentClean) || hadTilde || currentClean !== originalName) {
            await sb
              .from("whatsapp_group_participants")
              .update({ name: originalName } as never)
              .eq("group_id", data.groupId)
              .eq("phone", phone);
            updated++;
            if (hadTilde) names_cleaned++;
          }
          await sb
            .from("whatsapp_contact_aliases")
            .upsert({ phone, alias: originalName, avatar_url, lid, name_source: source } as never, { onConflict: "phone" });
          namesFound++;
          bySource[source] = (bySource[source] ?? 0) + 1;
        } else if (hadTilde) {
          const fallback = currentClean || `+${phone}`;
          await sb
            .from("whatsapp_group_participants")
            .update({ name: fallback } as never)
            .eq("group_id", data.groupId)
            .eq("phone", phone);
          await sb
            .from("whatsapp_contact_aliases")
            .upsert({ phone, alias: fallback, avatar_url, lid, name_source: "tilde" } as never, { onConflict: "phone" });
          updated++;
          names_cleaned++;
          namesFound++;
          bySource.tilde++;
        } else if (avatar_url) {
          // Só atualiza a foto: nunca apaga um alias já existente.
          await sb
            .from("whatsapp_contact_aliases")
            .upsert(
              { phone, alias: alias?.alias ?? "", avatar_url, lid, name_source: alias?.alias ? alias.name_source ?? "avatar" : "avatar" } as never,
              { onConflict: "phone" },
            );
          stillMissing++;
        } else {
          if (alias?.alias && looksLikePlaceholder(alias.alias)) {
            await sb
              .from("whatsapp_contact_aliases")
              .upsert({ phone, alias: "", lid, name_source: "missing" } as never, { onConflict: "phone" });
          }
          stillMissing++;
        }

      }
      return {
        updated,
        total: parts?.length ?? 0,
        avatars,
        names_cleaned,
        contacts_scanned: contactsScanned,
        names_found: namesFound,
        still_missing: stillMissing,
        by_source: bySource,
      };
    },
  );

// Harvest rápido: 1 chamada Z-API para pegar o histórico do grupo e extrair
// pushnames (senderName) de todos os autores. Não busca fotos e não chama
// /contacts/{phone} N vezes. Ideal para "buscar nomes ausentes" pela UI.
export const harvestGroupPushnames = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), amount: z.number().int().min(50).max(1000).default(1000) }).parse(d),
  )
  .handler(async ({ data }): Promise<{ updated: number; harvested: number }> => {
    const sb = await admin();
    const { fetchChatMessages } = await import("./zapi.server");

    const pushnames = new Map<string, string>();
    try {
      const hist = await fetchChatMessages(data.groupId, data.amount);
      for (const raw of hist.data ?? []) {
        const m = raw as Record<string, unknown>;
        const ph = getHistorySenderPhone(m, data.groupId);
        if (!ph || pushnames.has(ph)) continue;
        const cleaned = getHistorySenderName(m);
        if (cleaned) pushnames.set(ph, cleaned);
      }
    } catch (e) {
      console.warn("[harvestGroupPushnames] fetchChatMessages failed", e);
      return { updated: 0, harvested: 0 };
    }

    const { data: existing } = await sb
      .from("whatsapp_contact_aliases")
      .select("phone, alias, name_source")
      .in("phone", Array.from(pushnames.keys()));
    const currentMap = new Map<string, { alias: string | null; name_source: string | null }>();
    for (const a of existing ?? [])
      currentMap.set(String(a.phone).replace(/\D/g, ""), {
        alias: a.alias ?? null,
        name_source: (a as { name_source?: string | null }).name_source ?? null,
      });

    let updated = 0;
    for (const [phone, name] of pushnames) {
      const cur = currentMap.get(phone);
      // Nunca sobrescreve edição manual do admin (name_source='manual').
      if (cur?.name_source === "manual") continue;
      const curClean = stripTildePrefix((cur?.alias ?? "").trim());
      if (curClean === name && cur?.name_source === "pushname") continue;

      await sb
        .from("whatsapp_contact_aliases")
        .upsert({ phone, alias: name, name_source: "pushname" } as never, { onConflict: "phone" });
      await sb
        .from("whatsapp_group_participants")
        .update({ name } as never)
        .eq("group_id", data.groupId)
        .eq("phone", phone);
      updated++;
    }
    return { updated, harvested: pushnames.size };
  });



// Sincroniza nomes de TODOS os telefones conhecidos (grupos + aliases) usando
// sender_name histórico como fonte primária (é o pushname original que o
// WhatsApp entrega no evento de mensagem, sempre sem "~" e sem depender da
// agenda do dono da instância). Ideal para rodar uma vez a partir de Membros.
export const syncAllMemberNames = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        onlyMissing: z.boolean().optional().default(true),
      })
      .parse(d ?? {}),
  )
  .handler(
    async ({ data }): Promise<{
      scanned: number;
      updated: number;
      names_cleaned: number;
      by_source: Record<string, number>;
    }> => {
      const sb = await admin();
      const { getContactMetadata, getChatMetadata, getGroupMetadata, getLightGroupMetadata, listChats } = await import("./zapi.server");

      // Todos os telefones únicos (participantes + aliases + senders).
      const phones = new Set<string>();
      const [{ data: parts }, { data: aliases }, { data: senders }, { data: groups }] = await Promise.all([
        sb.from("whatsapp_group_participants").select("phone, group_id, name, lid"),
        sb.from("whatsapp_contact_aliases").select("phone, alias, lid"),
        sb
          .from("whatsapp_messages")
          .select("sender_phone")
          .not("sender_phone", "is", null)
          .limit(5000),
        sb.from("whatsapp_groups").select("group_id"),
      ]);
      for (const p of parts ?? []) phones.add(String(p.phone).replace(/\D/g, ""));
      for (const a of aliases ?? []) phones.add(String(a.phone).replace(/\D/g, ""));
      for (const m of senders ?? []) phones.add(String(m.sender_phone ?? "").replace(/\D/g, ""));
      phones.delete("");
      const targetPhones = new Set(phones);
      const phoneToLid = new Map<string, string>();
      for (const p of parts ?? []) {
        const phone = phoneDigits(p.phone);
        const lid = normalizeLid((p as { lid?: string | null }).lid);
        if (phone && lid) phoneToLid.set(phone, lid);
      }
      for (const a of aliases ?? []) {
        const phone = phoneDigits(a.phone);
        const lid = normalizeLid((a as { lid?: string | null }).lid);
        if (phone && lid && !phoneToLid.has(phone)) phoneToLid.set(phone, lid);
      }

      // Map current alias by phone.
      const aliasMap = new Map<string, string | null>();
      for (const a of aliases ?? [])
        aliasMap.set(String(a.phone).replace(/\D/g, ""), a.alias ?? null);

      const chatList = await loadChatListNames(listChats, targetPhones, phoneToLid);
      for (const [phone, lid] of chatList.lids) if (!phoneToLid.has(phone)) phoneToLid.set(phone, lid);

      // Recent sender_name per phone (last known pushname).
      const senderNameMap = new Map<string, string>();
      const { data: recent } = await sb
        .from("whatsapp_messages")
        .select("sender_phone, sender_name")
        .neq("message_type", "group-seed")
        .not("sender_name", "is", null)
        .order("sent_at", { ascending: false })
        .limit(5000);
      for (const r of recent ?? []) {
        const ph = String(r.sender_phone ?? "").replace(/\D/g, "");
        if (!ph || senderNameMap.has(ph)) continue;
        const cleaned = stripTildePrefix((r.sender_name ?? "").trim());
        if (cleaned && !looksLikePlaceholder(cleaned)) senderNameMap.set(ph, cleaned);
      }

      // Nomes via group-metadata (participants[].name) — cache por telefone.
      const groupMetaNameMap = new Map<string, string>();
      for (const g of groups ?? []) {
        try {
          const gm = await getGroupMetadata(String(g.group_id));
          const batch = collectParticipantNames(objectArray(gm.data?.participants ?? []), targetPhones, phoneToLid, true);
          for (const [phone, lid] of batch.lids) phoneToLid.set(phone, lid);
          for (const [phone, name] of batch.names) if (!groupMetaNameMap.has(phone)) groupMetaNameMap.set(phone, name);
        } catch { /* ignore */ }
        try {
          const gm = await getLightGroupMetadata(String(g.group_id));
          const batch = collectParticipantNames(objectArray(gm.data?.participants ?? []), targetPhones, phoneToLid, true);
          for (const [phone, lid] of batch.lids) phoneToLid.set(phone, lid);
          for (const [phone, name] of batch.names) if (!groupMetaNameMap.has(phone)) groupMetaNameMap.set(phone, name);
        } catch { /* ignore */ }
      }

      // Fallback: primeiro auto-apresentação em mensagens ("Meu nome é X", "Sou X").
      const selfIntroMap = new Map<string, string>();
      const { data: bodies } = await sb
        .from("whatsapp_messages")
        .select("sender_phone, body")
        .eq("direction", "in")
        .not("body", "is", null)
        .order("sent_at", { ascending: true })
        .limit(5000);
      for (const b of bodies ?? []) {
        const ph = String(b.sender_phone ?? "").replace(/\D/g, "");
        if (!ph || selfIntroMap.has(ph)) continue;
        const body = String(b.body ?? "").trim();
        const m = body.match(/(?:meu nome é|sou o|sou a|me chamo|aqui é o?a?)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'\s]{1,40})/i);
        if (m) {
          const cleaned = stripTildePrefix(m[1].trim().split(/[\s,.!?]/).slice(0, 3).join(" "));
          if (cleaned && !looksLikePlaceholder(cleaned)) selfIntroMap.set(ph, cleaned);
        }
      }

      let updated = 0;
      let names_cleaned = 0;
      let scanned = 0;
      const bySource: Record<string, number> = {
        contact_metadata: 0,
        sender_name: 0,
        chat_metadata: 0,
        chat_list: 0,
        group_metadata: 0,
        self_intro: 0,
      };

      for (const phone of phones) {
        if (!phone) continue;
        scanned++;
        const current = aliasMap.get(phone) ?? null;
        const currentClean = stripTildePrefix((current ?? "").trim());
        const hadTilde = (current ?? "") !== currentClean && (current ?? "").length > 0;
        const isMissing = !currentClean || looksLikePlaceholder(currentClean);

        if (data.onlyMissing && !isMissing && !hadTilde) continue;

        // Ordem de fontes (mais confiável primeiro).
        let best: string | null = null;
        let source: keyof typeof bySource | null = null;

        // 1) /contacts/{phone} — pushname/vname (nome original do WhatsApp).
        const lid = phoneToLid.get(phone) ?? null;
        for (const identifier of Array.from(new Set([phone, lid].filter(Boolean))) as string[]) {
          try {
            const r = await getContactMetadata(identifier);
            best = resolveOriginalName(r.data ?? {}, null);
            if (best) source = "contact_metadata";
          } catch { /* ignore */ }
          if (best) break;
        }

        // 2) sender_name histórico.
        if (!best) {
          const s = senderNameMap.get(phone);
          if (s) { best = s; source = "sender_name"; }
        }

        // 3) Lista de chats — frequentemente traz name+lid quando o contato conversou 1:1.
        if (!best) {
          const s = chatList.names.get(phone);
          if (s) { best = s; source = "chat_list"; }
        }

        // 4) /chats/{phone|lid} — nome do chat 1:1.
        if (!best) {
          for (const identifier of Array.from(new Set([phone, lid].filter(Boolean))) as string[]) {
            try {
              const c = await getChatMetadata(identifier);
              best = recordName((c.data ?? {}) as Record<string, unknown>, true);
              if (best) source = "chat_metadata";
            } catch { /* ignore */ }
            if (best) break;
          }
        }

        // 5) group-metadata participants[].
        if (!best) {
          const gm = groupMetaNameMap.get(phone);
          if (gm) { best = gm; source = "group_metadata"; }
        }

        // 6) Auto-apresentação em mensagens.
        if (!best) {
          const si = selfIntroMap.get(phone);
          if (si) { best = si; source = "self_intro"; }
        }

        if (!best) continue;
        if (best !== currentClean) {
          await sb
            .from("whatsapp_contact_aliases")
            .upsert({ phone, alias: best, lid, name_source: source } as never, { onConflict: "phone" });
          await sb
            .from("whatsapp_group_participants")
            .update({ name: best } as never)
            .eq("phone", phone);
          updated++;
          if (source) bySource[source]++;
          if (hadTilde) names_cleaned++;
        }
      }

      return { scanned, updated, names_cleaned, by_source: bySource };
    },
  );

// Backfill de histórico via Z-API REST (GET /chat-messages/{phone}).
// Webhook só entrega eventos novos; este endpoint preenche o passado.
// Idempotente — pode rodar várias vezes (upsert por message_id).
// IMPORTANTE: em modo multi-device a Z-API retorna 400 — neste caso
// o único jeito de obter mensagens é via webhook em tempo real.
export const syncChatHistory = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        chatId: z.string().min(1),
        amount: z.number().int().min(1).max(1000).default(200),
      })
      .parse(d),
  )
  .handler(
    async ({
      data,
    }): Promise<{ inserted: number; fetched: number; unsupported?: boolean; error?: string }> => {
      const sb = await admin();
      const { fetchChatMessages } = await import("./zapi.server");
      const { normalizeMessage } = await import("./whatsapp-normalize.server");

      const res = await fetchChatMessages(data.chatId, data.amount);
      if (!res.ok) {
        const isMultiDevice =
          res.status === 400 && res.raw.toLowerCase().includes("multi device version");
        if (isMultiDevice) {
          return {
            inserted: 0,
            fetched: 0,
            unsupported: true,
            error:
              "A instância atual da Z-API está em modo multi-device e não libera busca retroativa de histórico. Somente mensagens novas (via webhook) aparecerão.",
          };
        }
        return { inserted: 0, fetched: 0, error: `Z-API ${res.status}: ${res.raw.slice(0, 200)}` };
      }
      const raw = (res.data ?? []) as Record<string, unknown>[];

      let inserted = 0;
      for (const m of raw) {
        const norm = normalizeMessage(m, data.chatId);
        if (!norm || !norm.message_id) continue;
        const { error } = await sb
          .from("whatsapp_messages")
          .upsert(norm as never, { onConflict: "message_id", ignoreDuplicates: false });
        if (!error) inserted++;
      }
      return { inserted, fetched: raw.length };
    },
  );

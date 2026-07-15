// Community management: group detail data, member profiles (birthdays),
// welcome templates and recent message history.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  looksLikePlaceholder,
  resolveDisplayName,
  resolveOriginalName,
  type NameSource,
} from "./community-name";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type CommunityMember = {
  phone: string;
  name: string;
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
  messages_total_7d: number;
  birthdays_today: CommunityMember[];
  welcome_enabled: boolean;
  welcome_template: string;
};

export const getCommunityGroupDetail = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<CommunityGroupDetail> => {
    const sb = await admin();
    const [{ data: g }, { data: parts }, { data: aliases }, { data: profiles }, { data: welcome }] =
      await Promise.all([
        sb.from("whatsapp_groups").select("group_id, name, description, picture_url").eq("group_id", data.groupId).maybeSingle(),
        sb.from("whatsapp_group_participants").select("phone, name, is_admin").eq("group_id", data.groupId),
        sb.from("whatsapp_contact_aliases").select("phone, alias, avatar_url"),
        sb.from("community_member_profile").select("phone, birthday, display_name"),
        sb.from("community_welcome").select("enabled, template").eq("group_id", data.groupId).maybeSingle(),
      ]);

    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: msgs } = await sb.from("whatsapp_messages")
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

    const aliasMap = new Map<string, { alias: string; avatar_url: string | null }>();
    for (const a of aliases ?? []) aliasMap.set(String(a.phone).replace(/\D/g, ""), { alias: a.alias, avatar_url: (a as { avatar_url?: string | null }).avatar_url ?? null });

    const profMap = new Map<string, { birthday: string | null; display_name: string | null }>();
    for (const p of profiles ?? []) profMap.set(String(p.phone).replace(/\D/g, ""), { birthday: p.birthday, display_name: p.display_name });

    const today = new Date();
    const todayMD = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const members: CommunityMember[] = (parts ?? []).map((p) => {
      const phone = String(p.phone).replace(/\D/g, "");
      const prof = profMap.get(phone);
      const alias = aliasMap.get(phone);
      // Prioridade: edição manual do admin → pushname sincronizado (alias) →
      // nome do group-metadata (pode ser salvo no aparelho) → número.
      const aliasName = alias?.alias && !alias.alias.startsWith("+") ? alias.alias : null;
      const partName = p.name && !p.name.startsWith("+") ? p.name : null;
      const name = prof?.display_name || aliasName || partName || `+${phone}`;
      const c = counts.get(phone) ?? 0;
      const bday = prof?.birthday ?? null;
      const md = bday ? bday.slice(5, 10) : null;
      return {
        phone,
        name,
        avatar_url: alias?.avatar_url ?? null,
        is_admin: Boolean(p.is_admin),
        messages_count: c,
        engagement_pct: total ? Math.round((c / total) * 1000) / 10 : 0,
        birthday: bday,
        is_birthday_today: md === todayMD,
      };
    }).sort((a, b) => b.messages_count - a.messages_count);

    return {
      group_id: data.groupId,
      name: g?.name ?? data.groupId,
      description: g?.description ?? null,
      picture_url: g?.picture_url ?? null,
      members,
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
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1), limit: z.number().int().min(1).max(1000).default(300) }).parse(d))
  .handler(async ({ data }): Promise<GroupMessageRow[]> => {
    const sb = await admin();
    const { data: rows, error } = await sb.from("whatsapp_messages")
      .select("id, sender_name, sender_phone, body, message_type, sent_at, direction, media_url")
      .eq("group_id", data.groupId)
      .neq("message_type", "group-seed")
      .order("sent_at", { ascending: true })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as GroupMessageRow[];
  });

export const updateMemberProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    phone: z.string().min(5),
    birthday: z.string().nullable().optional(),
    display_name: z.string().nullable().optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const phone = data.phone.replace(/\D/g, "");
    const { error } = await sb.from("community_member_profile").upsert({
      phone,
      birthday: data.birthday ?? null,
      display_name: data.display_name ?? null,
    } as never, { onConflict: "phone" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const upsertWelcomeConfig = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    groupId: z.string().min(1),
    enabled: z.boolean(),
    template: z.string().min(1).max(1000),
  }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("community_welcome").upsert({
      group_id: data.groupId,
      enabled: data.enabled,
      template: data.template,
    } as never, { onConflict: "group_id" });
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
function looksLikePlaceholder(n: string | null | undefined) {
  if (!n) return true;
  const s = n.trim();
  return s === "" || s.startsWith("+") || /^\d+$/.test(s.replace(/\D/g, "")) && s.replace(/\D/g, "").length >= 8;
}

export const syncGroupMemberNames = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<{ updated: number; total: number; avatars: number }> => {
    const sb = await admin();
    const { getGroupMetadata, getContactMetadata, getProfilePicture } = await import("./zapi.server");
    const { data: parts } = await sb.from("whatsapp_group_participants")
      .select("phone, name").eq("group_id", data.groupId);

    // Nomes do metadata do grupo (podem vir do aparelho — usados só como fallback).
    const metaNames = new Map<string, string>();
    try {
      const gm = await getGroupMetadata(data.groupId);
      for (const p of gm.data?.participants ?? []) {
        const phone = String(p.phone ?? "").replace(/\D/g, "");
        const name = p.name || p.short;
        if (phone && name) metaNames.set(phone, name);
      }
    } catch { /* ignora */ }

    const { data: existingAliases } = await sb.from("whatsapp_contact_aliases").select("phone, avatar_url");
    const aliasAvatarMap = new Map<string, string | null>();
    for (const a of existingAliases ?? []) aliasAvatarMap.set(String(a.phone).replace(/\D/g, ""), (a as { avatar_url?: string | null }).avatar_url ?? null);

    let updated = 0;
    let avatars = 0;
    for (const p of parts ?? []) {
      const phone = String(p.phone).replace(/\D/g, "");
      if (!phone) continue;

      // Sempre consulta contact metadata para obter pushname/vname.
      let pushname: string | null = null;
      let vname: string | null = null;
      let shortName: string | null = null;
      let agendaName: string | null = null;
      try {
        const r = await getContactMetadata(phone);
        const meta = r.data ?? {};
        vname = meta.vname?.trim() || null;
        pushname = (meta.pushname || meta.notify)?.trim() || null;
        shortName = meta.short?.trim() || null;
        agendaName = meta.name?.trim() || null;
      } catch { /* ignora */ }

      // Prioriza nome original (vname > pushname > short) e evita cair no
      // nome da agenda a menos que nada mais esteja disponível.
      const originalName =
        vname || pushname || shortName || metaNames.get(phone) || agendaName || null;

      // Foto de perfil: só busca se ainda não tem.
      let avatar_url: string | null = aliasAvatarMap.get(phone) ?? null;
      if (!avatar_url) {
        try {
          const pic = await getProfilePicture(phone);
          if (pic.ok && pic.data?.link) {
            avatar_url = pic.data.link;
            avatars++;
          }
        } catch { /* ignora */ }
      }

      if (originalName) {
        // Sobrescreve sempre que o valor atual é placeholder OU é diferente
        // do pushname encontrado (nomes antigos salvos no aparelho saem).
        const current = (p.name ?? "").trim();
        if (looksLikePlaceholder(current) || current !== originalName) {
          await sb.from("whatsapp_group_participants")
            .update({ name: originalName } as never).eq("group_id", data.groupId).eq("phone", phone);
          updated++;
        }
        await sb.from("whatsapp_contact_aliases")
          .upsert({ phone, alias: originalName, avatar_url } as never, { onConflict: "phone" });
      } else if (avatar_url) {
        await sb.from("whatsapp_contact_aliases")
          .upsert({ phone, alias: `+${phone}`, avatar_url } as never, { onConflict: "phone" });
      }
    }
    return { updated, total: parts?.length ?? 0, avatars };
  });

// Backfill de histórico via Z-API REST (GET /chat-messages/{phone}).
// Webhook só entrega eventos novos; este endpoint preenche o passado.
// Idempotente — pode rodar várias vezes (upsert por message_id).
// IMPORTANTE: em modo multi-device a Z-API retorna 400 — neste caso
// o único jeito de obter mensagens é via webhook em tempo real.
export const syncChatHistory = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    chatId: z.string().min(1),
    amount: z.number().int().min(1).max(1000).default(200),
  }).parse(d))
  .handler(async ({ data }): Promise<{ inserted: number; fetched: number; unsupported?: boolean; error?: string }> => {
    const sb = await admin();
    const { fetchChatMessages } = await import("./zapi.server");
    const { normalizeMessage } = await import("./whatsapp-normalize.server");

    const res = await fetchChatMessages(data.chatId, data.amount);
    if (!res.ok) {
      const isMultiDevice = res.status === 400 && res.raw.toLowerCase().includes("multi device version");
      if (isMultiDevice) {
        return {
          inserted: 0,
          fetched: 0,
          unsupported: true,
          error: "A instância atual da Z-API está em modo multi-device e não libera busca retroativa de histórico. Somente mensagens novas (via webhook) aparecerão.",
        };
      }
      return { inserted: 0, fetched: 0, error: `Z-API ${res.status}: ${res.raw.slice(0, 200)}` };
    }
    const raw = (res.data ?? []) as Record<string, unknown>[];

    let inserted = 0;
    for (const m of raw) {
      const norm = normalizeMessage(m, data.chatId);
      if (!norm || !norm.message_id) continue;
      const { error } = await sb.from("whatsapp_messages").upsert(
        norm as never,
        { onConflict: "message_id", ignoreDuplicates: false },
      );
      if (!error) inserted++;
    }
    return { inserted, fetched: raw.length };
  });



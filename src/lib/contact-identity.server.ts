// Canonical WhatsApp contact identity (phone + LID → name/avatar).
// Server-only. Single write path used by the webhook (realtime) and by the
// daily auto-fill job, so every group sees the same resolved name.

import { looksLikePlaceholder, stripTildePrefix } from "./community-name";

export type IdentitySource =
  | "manual"
  | "vname"
  | "pushname"
  | "sender_name"
  | "notify"
  | "event_history"
  | "contact_metadata"
  | "contact_list"
  | "chat_metadata"
  | "group_metadata"
  | "imported"
  | "missing";

export const SOURCE_CONFIDENCE: Record<IdentitySource, number> = {
  manual: 100,
  vname: 90,
  pushname: 80,
  sender_name: 85,
  notify: 85,
  event_history: 85,
  contact_metadata: 85,
  contact_list: 70,
  chat_metadata: 40,
  group_metadata: 30,
  imported: 30,
  missing: 0,
};

export function digits(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

export function normalizeLid(value: unknown): string | null {
  const s = String(value ?? "").trim();
  return s.endsWith("@lid") ? s : null;
}

// Cleans a candidate name; returns null when it is empty, a "~" pushname
// leftover with nothing behind it, or a bare phone placeholder.
export function cleanCandidate(value: unknown): string | null {
  const s = stripTildePrefix(String(value ?? "").trim());
  if (!s || looksLikePlaceholder(s)) return null;
  return s;
}

type Sb = { from: (t: string) => any };

export type IdentityInput = {
  phone: string;
  lid?: string | null;
  name?: string | null;
  source: IdentitySource;
  avatarUrl?: string | null;
  groupId?: string | null;
  seenMessage?: boolean;
};

export type IdentityResult = { ok: boolean; nameApplied: string | null; reason?: string };

// Upserts the identity, never downgrading a stronger source (manual always wins)
// and propagates the resolved name to every group the contact belongs to.
export async function recordContactIdentity(sb: Sb, input: IdentityInput): Promise<IdentityResult> {
  const phone = digits(input.phone);
  if (!phone) return { ok: false, nameApplied: null, reason: "no_phone" };

  const lid = normalizeLid(input.lid);
  const candidate = cleanCandidate(input.name);
  const incomingConfidence = candidate ? SOURCE_CONFIDENCE[input.source] : 0;

  const { data: current } = await sb
    .from("whatsapp_contact_identity")
    .select("phone, lid, name, name_source, confidence, avatar_url")
    .eq("phone", phone)
    .maybeSingle();

  const currentName = cleanCandidate(current?.name);
  const currentConfidence = currentName ? Number(current?.confidence ?? 0) : 0;
  const keepCurrent = currentName !== null && currentConfidence >= incomingConfidence;
  const finalName = keepCurrent ? currentName : (candidate ?? currentName);
  const finalSource: IdentitySource = keepCurrent
    ? ((current?.name_source as IdentitySource) ?? "imported")
    : candidate
      ? input.source
      : ((current?.name_source as IdentitySource) ?? "missing");

  const nowIso = new Date().toISOString();
  const row: Record<string, unknown> = {
    phone,
    lid: lid ?? current?.lid ?? null,
    name: finalName,
    name_source: finalName ? finalSource : "missing",
    confidence: finalName ? SOURCE_CONFIDENCE[finalSource] : 0,
    avatar_url: input.avatarUrl ?? current?.avatar_url ?? null,
    last_attempt_at: nowIso,
  };
  if (input.seenMessage) row.awaiting_first_message = false;
  if (finalName && !keepCurrent) row.last_confirmed_at = nowIso;

  await sb.from("whatsapp_contact_identity").upsert(row as never, { onConflict: "phone" });

  // Keep legacy tables in sync so existing reads stay correct.
  const aliasRow: Record<string, unknown> = { phone, alias: finalName ?? "", name_source: finalName ? finalSource : "missing" };
  if (row.lid) aliasRow.lid = row.lid;
  if (row.avatar_url) aliasRow.avatar_url = row.avatar_url;
  await sb.from("whatsapp_contact_aliases").upsert(aliasRow as never, { onConflict: "phone" });

  if (finalName) {
    const q = sb.from("whatsapp_group_participants").update({ name: finalName, ...(row.lid ? { lid: row.lid } : {}) } as never).eq("phone", phone);
    // Propaga para todos os grupos do contato (não só o grupo do evento).
    await q;
  } else if (input.groupId && row.lid) {
    await sb
      .from("whatsapp_group_participants")
      .update({ lid: row.lid } as never)
      .eq("group_id", input.groupId)
      .eq("phone", phone);
  }

  return { ok: true, nameApplied: finalName ?? null };
}

// Resolves the phone for an inbound event that may only carry a LID.
// `preferGroupId` avoids cross-group contamination: the link inside the same
// group wins, and the global lookup is only trusted when it is unambiguous.
export async function resolvePhoneFromLid(
  sb: Sb,
  lidRaw: unknown,
  preferGroupId?: string | null,
): Promise<string | null> {
  const lid = normalizeLid(lidRaw);
  if (!lid) return null;

  if (preferGroupId) {
    const { data: inGroup } = await sb
      .from("whatsapp_group_participants")
      .select("phone")
      .eq("lid", lid)
      .eq("group_id", preferGroupId)
      .limit(1)
      .maybeSingle();
    if (inGroup?.phone) return digits(inGroup.phone);
  }

  const { data } = await sb
    .from("whatsapp_contact_identity")
    .select("phone")
    .eq("lid", lid)
    .limit(2);
  const identityPhones = [...new Set(((data ?? []) as { phone: string }[]).map((r) => digits(r.phone)).filter((v) => v.length > 0))];
  if (identityPhones.length === 1) return identityPhones[0]!;

  const { data: parts } = await sb
    .from("whatsapp_group_participants")
    .select("phone")
    .eq("lid", lid)
    .limit(5);
  const partPhones = [...new Set(((parts ?? []) as { phone: string }[]).map((r) => digits(r.phone)).filter((v) => v.length > 0))];
  return partPhones.length === 1 ? partPhones[0]! : null;
}


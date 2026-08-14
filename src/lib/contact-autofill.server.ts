// Daily automatic name/avatar back-fill for WhatsApp contacts.
// Server-only. Uses the sources the connected instance actually answers:
//   1. contact list (vname / pushname / short) — batched, cheap
//   2. chat list (1:1 chat name) — batched
//   3. profile picture per phone — works today, fills avatars
// Participants that no source knows are flagged "awaiting_first_message"
// and get filled automatically by the webhook on their first message.

import { cleanCandidate, digits, normalizeLid, recordContactIdentity, type IdentitySource } from "./contact-identity.server";

type Sb = { from: (t: string) => any };

function pickOriginal(row: Record<string, unknown>): { name: string | null; source: IdentitySource } {
  const vname = cleanCandidate(row.vname);
  if (vname) return { name: vname, source: "vname" };
  const push =
    cleanCandidate(row.pushname) ??
    cleanCandidate(row.pushName) ??
    cleanCandidate(row.notify) ??
    cleanCandidate(row.notifyName) ??
    cleanCandidate(row.short);
  if (push) return { name: push, source: "pushname" };
  return { name: null, source: "missing" };
}

function rows(payload: unknown): Record<string, unknown>[] {
  const arr = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as { data?: unknown }).data as unknown[]) ?? []
      : [];
  return (Array.isArray(arr) ? arr : []).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === "object" && !Array.isArray(r),
  );
}

export type AutofillResult = {
  scanned: number;
  names_filled: number;
  avatars_filled: number;
  awaiting_first_message: number;
  by_source: Record<string, number>;
};

export async function autofillContactNames(opts: { limit?: number; refreshAvatars?: boolean; avatarBudget?: number } = {}): Promise<AutofillResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin as unknown as Sb;
  const z = await import("./zapi.server");

  const limit = opts.limit ?? 120;
  const avatarBudget = opts.avatarBudget ?? 40;

  const { data: pending } = await sb
    .from("whatsapp_contact_identity")
    .select("phone, lid, name, name_source, confidence, avatar_url")
    .or("name.is.null,confidence.lt.70,avatar_url.is.null")
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(limit);

  const targets = new Map<string, { lid: string | null; hasName: boolean; hasAvatar: boolean }>();
  for (const row of pending ?? []) {
    const phone = digits(row.phone);
    if (!phone) continue;
    targets.set(phone, {
      lid: normalizeLid(row.lid),
      hasName: Boolean(cleanCandidate(row.name)) && Number(row.confidence ?? 0) >= 70,
      hasAvatar: Boolean(row.avatar_url),
    });
  }
  if (targets.size === 0) {
    return { scanned: 0, names_filled: 0, avatars_filled: 0, awaiting_first_message: 0, by_source: {} };
  }

  // --- Batched sources -----------------------------------------------------
  const found = new Map<string, { name: string; source: IdentitySource }>();
  const lids = new Map<string, string>();

  const collect = (list: Record<string, unknown>[], fallbackSource: IdentitySource) => {
    for (const row of list) {
      const phone = digits(row.phone ?? row.phoneNumber ?? row.number ?? row.id);
      if (!phone || !targets.has(phone)) continue;
      const lid = normalizeLid(row.lid ?? row.senderLid);
      if (lid) lids.set(phone, lid);
      if (found.has(phone)) continue;
      const picked = pickOriginal(row);
      if (picked.name) {
        found.set(phone, { name: picked.name, source: picked.source });
      } else if (fallbackSource === "chat_metadata") {
        const chatName = cleanCandidate(row.name);
        if (chatName) found.set(phone, { name: chatName, source: "chat_metadata" });
      }
    }
  };

  for (let page = 1; page <= 30; page++) {
    const res = await z.listContacts(page, 20);
    if (!res.ok) break;
    const list = rows(res.data);
    collect(list, "contact_list");
    if (list.length < 20) break;
  }
  for (let page = 1; page <= 30; page++) {
    const res = await z.listChats(page, 20);
    if (!res.ok) break;
    const list = rows(res.data);
    collect(list, "chat_metadata");
    if (list.length < 20) break;
  }

  // --- Persist -------------------------------------------------------------
  let namesFilled = 0;
  let avatarsFilled = 0;
  let awaiting = 0;
  const bySource: Record<string, number> = {};

  for (const [phone, state] of targets) {
    const hit = found.get(phone);
    const lid = lids.get(phone) ?? state.lid;

    let avatarUrl: string | null = null;
    if ((!state.hasAvatar || opts.refreshAvatars) && avatarsFilled < avatarBudget) {
      try {
        const pic = await z.getProfilePicture(phone);
        const link = pic.data?.link;
        if (pic.ok && link && link !== "null") avatarUrl = link;
      } catch {
        // sem foto disponível
      }
    }
    if (avatarUrl) avatarsFilled++;

    const res = await recordContactIdentity(sb, {
      phone,
      lid,
      name: hit?.name ?? null,
      source: hit?.source ?? "missing",
      avatarUrl,
    });

    if (hit && res.nameApplied === hit.name) {
      namesFilled++;
      bySource[hit.source] = (bySource[hit.source] ?? 0) + 1;
    }
    if (!res.nameApplied) awaiting++;
  }

  return {
    scanned: targets.size,
    names_filled: namesFilled,
    avatars_filled: avatarsFilled,
    awaiting_first_message: awaiting,
    by_source: bySource,
  };
}

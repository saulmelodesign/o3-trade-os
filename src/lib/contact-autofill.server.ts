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
  const push =
    cleanCandidate(row.notify) ??
    cleanCandidate(row.notifyName) ??
    cleanCandidate(row.pushname) ??
    cleanCandidate(row.pushName) ??
    cleanCandidate(row.senderName);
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
  api_errors: number;
};

export async function autofillContactNames(opts: { limit?: number; refreshAvatars?: boolean; avatarBudget?: number } = {}): Promise<AutofillResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin as unknown as Sb;
  const z = await import("./zapi.server");

  const limit = opts.limit ?? 200;
  const avatarBudget = opts.avatarBudget ?? 40;

  // Garante que todo participante de grupo tenha uma linha de identidade,
  // senão quem nunca foi registrado jamais entra na fila de busca.
  const { data: partRows } = await sb
    .from("whatsapp_group_participants")
    .select("phone, lid, name")
    .limit(5000);
  const { data: knownRows } = await sb.from("whatsapp_contact_identity").select("phone").limit(10000);
  const known = new Set(((knownRows ?? []) as { phone: string }[]).map((r) => digits(r.phone)));
  const lidToPhone = new Map<string, string>();
  const seed: Record<string, unknown>[] = [];
  for (const p of (partRows ?? []) as { phone: string; lid: string | null }[]) {
    const ph = digits(p.phone);
    const l = normalizeLid(p.lid);
    if (ph && l) lidToPhone.set(l, ph);
    if (ph && !known.has(ph)) { known.add(ph); seed.push({ phone: ph, lid: l, name_source: "missing", confidence: 0 }); }
  }
  if (seed.length) await sb.from("whatsapp_contact_identity").upsert(seed as never, { onConflict: "phone", ignoreDuplicates: true });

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
    return { scanned: 0, names_filled: 0, avatars_filled: 0, awaiting_first_message: 0, by_source: {}, api_errors: 0 };
  }

  // --- Batched sources -----------------------------------------------------
  const found = new Map<string, { name: string; source: IdentitySource }>();
  const lids = new Map<string, string>();
  let apiErrors = 0;

  // First recover names already delivered by the webhook. This also repairs
  // events received while an older webhook version was deployed.
  const { data: eventRows } = await sb
    .from("whatsapp_events")
    .select("payload, received_at")
    .order("received_at", { ascending: false })
    .limit(8000);
  for (const event of eventRows ?? []) {
    const payload = event.payload as Record<string, unknown> | null;
    if (!payload) continue;
    if (payload.fromMe === true) continue;
    const isGroup = payload.isGroup === true || String(payload.phone ?? "").includes("-group");
    const evLid = normalizeLid(payload.participantLid ?? payload.senderLid ?? (isGroup ? null : payload.phone));
    let phone = digits(payload.participantPhone ?? payload.senderPhone ?? (isGroup ? "" : payload.phone));
    if ((!phone || phone.length > 15) && evLid) phone = lidToPhone.get(evLid) ?? "";
    if (!phone || !targets.has(phone) || found.has(phone)) continue;
    const name = cleanCandidate(payload.senderName) ?? cleanCandidate(payload.notifyName) ??
      cleanCandidate(payload.notify) ?? cleanCandidate(payload.pushName) ?? cleanCandidate(payload.pushname);
    if (!name) continue;
    found.set(phone, { name, source: "event_history" });
    const lid = normalizeLid(payload.participantLid ?? payload.senderLid);
    if (lid) lids.set(phone, lid);
  }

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
    if (!res.ok) { apiErrors++; break; }
    const list = rows(res.data);
    collect(list, "contact_list");
    if (list.length < 20) break;
  }
  for (let page = 1; page <= 30; page++) {
    const res = await z.listChats(page, 20);
    if (!res.ok) { apiErrors++; break; }
    const list = rows(res.data);
    collect(list, "chat_metadata");
    if (list.length < 20) break;
  }

  // Z-API documents `notify` on the individual contact metadata endpoint as
  // the name configured by the user in WhatsApp. Query it for every still
  // unresolved participant, with bounded concurrency to protect the instance.
  const unresolved = Array.from(targets.keys()).filter((phone) => !found.has(phone));
  for (let offset = 0; offset < unresolved.length; offset += 5) {
    const batch = unresolved.slice(offset, offset + 5);
    const results = await Promise.all(batch.map(async (phone) => {
      try { return { phone, response: await z.getContactMetadata(phone) }; }
      catch { return { phone, response: null }; }
    }));
    for (const { phone, response } of results) {
      if (!response?.ok) { apiErrors++; continue; }
      const meta = (response.data ?? {}) as Record<string, unknown>;
      const name = cleanCandidate(meta.notify) ?? cleanCandidate(meta.notifyName) ??
        cleanCandidate(meta.pushName) ?? cleanCandidate(meta.pushname);
      if (name) found.set(phone, { name, source: "contact_metadata" });
      const lid = normalizeLid(meta.lid ?? meta.senderLid);
      if (lid) lids.set(phone, lid);
    }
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
    api_errors: apiErrors,
  };
}

// ---------------------------------------------------------------------------
// Dedicated profile-photo sync. Fills avatar_url for every known contact
// (participants of any group + canonical identities), in batches.
export type PhotoSyncResult = {
  scanned: number;
  photos_filled: number;
  no_photo: number;
  seeded: number;
  remaining: number;
};

export async function syncProfilePhotos(
  opts: { limit?: number; refresh?: boolean } = {},
): Promise<PhotoSyncResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin as unknown as Sb;
  const z = await import("./zapi.server");

  const limit = opts.limit ?? 150;

  // 1. Garante uma linha de identidade para cada participante conhecido.
  const [{ data: parts }, { data: ids }] = await Promise.all([
    sb.from("whatsapp_group_participants").select("phone, lid, name"),
    sb.from("whatsapp_contact_identity").select("phone"),
  ]);
  const known = new Set((ids ?? []).map((r: Record<string, unknown>) => digits(r.phone)));
  let seeded = 0;
  for (const p of parts ?? []) {
    const phone = digits((p as Record<string, unknown>).phone);
    if (!phone || known.has(phone)) continue;
    known.add(phone);
    await recordContactIdentity(sb, {
      phone,
      lid: normalizeLid((p as Record<string, unknown>).lid),
      name: cleanCandidate((p as Record<string, unknown>).name),
      source: "group_metadata",
    });
    seeded++;
  }

  // 2. Busca as fotos em lote.
  let query = sb
    .from("whatsapp_contact_identity")
    .select("phone, avatar_url")
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (!opts.refresh) query = query.is("avatar_url", null);
  const { data: targets } = await query;

  let filled = 0;
  let noPhoto = 0;
  for (const row of targets ?? []) {
    const phone = digits((row as Record<string, unknown>).phone);
    if (!phone) continue;
    let link: string | null = null;
    try {
      const pic = await z.getProfilePicture(phone);
      const l = pic.data?.link;
      if (pic.ok && l && l !== "null") link = l;
    } catch {
      // sem foto disponível
    }
    if (link) {
      await sb
        .from("whatsapp_contact_identity")
        .update({ avatar_url: link, last_attempt_at: new Date().toISOString() } as never)
        .eq("phone", phone);
      await sb
        .from("whatsapp_contact_aliases")
        .update({ avatar_url: link } as never)
        .eq("phone", phone);
      filled++;
    } else {
      await sb
        .from("whatsapp_contact_identity")
        .update({ last_attempt_at: new Date().toISOString() } as never)
        .eq("phone", phone);
      noPhoto++;
    }
  }

  const { count } = await (sb as unknown as {
    from: (t: string) => {
      select: (c: string, o: { count: "exact"; head: true }) => { is: (c: string, v: null) => Promise<{ count: number | null }> };
    };
  })
    .from("whatsapp_contact_identity")
    .select("phone", { count: "exact", head: true })
    .is("avatar_url", null);

  return {
    scanned: (targets ?? []).length,
    photos_filled: filled,
    no_photo: noPhoto,
    seeded,
    remaining: count ?? 0,
  };
}

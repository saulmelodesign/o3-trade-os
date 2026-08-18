// Pure name-resolution helpers for community/group members.
// Client-safe: no server-only imports. Covered by unit tests in __tests__/.
//
// WhatsApp priority: we NEVER prefer the address-book "name" (which reflects
// what the instance owner saved on their phone) over the contact's own
// pushname / vname. If nothing original is available, fall back to a
// readable representation of the phone number instead of a raw "+55..."
// string.

export type ContactMeta = {
  vname?: string | null;    // verified business name
  pushname?: string | null; // WhatsApp original pushname
  notify?: string | null;   // alias for pushname in some Z-API payloads
  short?: string | null;    // shortened original name
  name?: string | null;     // device address-book name — do NOT prefer
};

export type NameSource =
  | "profile"     // manual admin edit in community_member_profile
  | "pushname"    // WhatsApp original (vname/pushname/short) via alias
  | "participant" // group participant row (best effort, could be device)
  | "phone"       // formatted phone fallback
  | "generic";    // nothing usable

// Remove um único "~" inicial (convenção do WhatsApp para pushname de
// participantes que não estão na agenda do dono da instância) e espaços
// adjacentes, incluindo NBSP. "~ Enzo" → "Enzo", "~\u00a0Ana" → "Ana".
export function stripTildePrefix(v: string): string {
  return v.replace(/^\s*~[\s\u00a0]*/, "").trim();
}

const clean = (v: string | null | undefined): string | null => {
  const s = stripTildePrefix((v ?? "").trim());
  return s.length ? s : null;
};

// True when a name is empty, a "+55..." placeholder or bare digits.
export function looksLikePlaceholder(n: string | null | undefined): boolean {
  const s = clean(n);
  if (!s) return true;
  if (s.startsWith("+")) return true;
  const digits = s.replace(/\D/g, "");
  // Bare digit run of phone-length is a placeholder, not a real name.
  return digits.length >= 8 && digits === s.replace(/\s/g, "");
}

// Priority: vname → pushname → notify → short → groupMetaName.
// Returns null when only the device address-book "name" is available.
export function resolveOriginalName(
  contact: ContactMeta | null | undefined,
  groupMetaName?: string | null,
): string | null {
  return (
    clean(contact?.vname) ||
    clean(contact?.pushname) ||
    clean(contact?.notify) ||
    clean(contact?.short) ||
    clean(groupMetaName) ||
    null
  );
}

export function formatPhoneFallback(phone: string): string {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("55")) {
    return `+55 ${d.slice(2, 4)} ${d.slice(4, 5)} ${d.slice(5, 9)}-${d.slice(9)}`;
  }
  if (d.length === 12 && d.startsWith("55")) {
    return `+55 ${d.slice(2, 4)} ${d.slice(4, 8)}-${d.slice(8)}`;
  }
  if (d.length >= 8) return `+${d}`;
  return d ? `Membro ${d.slice(-4)}` : "Membro";
}

// Chooses the display name for a member row and records the source so the
// UI can surface a subtle indicator when the original name was unavailable.
export function resolveDisplayName(input: {
  profileDisplayName?: string | null;
  aliasName?: string | null;
  participantName?: string | null;
  phone: string;
}): { name: string; source: NameSource } {
  const profile = clean(input.profileDisplayName);
  if (profile) return { name: profile, source: "profile" };

  const alias = clean(input.aliasName);
  if (alias && !looksLikePlaceholder(alias)) {
    return { name: alias, source: "pushname" };
  }

  const part = clean(input.participantName);
  if (part && !looksLikePlaceholder(part)) {
    return { name: part, source: "participant" };
  }

  const digits = (input.phone ?? "").replace(/\D/g, "");
  if (digits.length >= 8) {
    return { name: formatPhoneFallback(input.phone), source: "phone" };
  }
  return { name: "Membro", source: "generic" };
}

// Dois grupos podem ter o mesmo nome no WhatsApp. Para não parecer que um
// membro está no grupo errado, acrescenta um sufixo curto do id nos repetidos.
export function disambiguateGroupNames<T extends { group_id: string; name: string }>(
  groups: T[],
): Map<string, string> {
  const counts = new Map<string, number>();
  for (const g of groups) counts.set(g.name, (counts.get(g.name) ?? 0) + 1);
  const out = new Map<string, string>();
  for (const g of groups) {
    const suffix = (counts.get(g.name) ?? 0) > 1 ? ` (#${g.group_id.replace(/\D/g, "").slice(-4)})` : "";
    out.set(g.group_id, `${g.name}${suffix}`);
  }
  return out;
}

// Resolve o nome exibido de um contato — regra ÚNICA usada pela aba Membros
// e pela aba de membros de cada grupo, para o mesmo número aparecer igual em todo lugar.

export const STRONG_NAME_SOURCES = new Set([
  "vname",
  "pushname",
  "sender_name",
  "notify",
  "event_history",
  "contact_metadata",
  "contact_list",
]);

export type ResolvedName = { name: string; source: string; strong: boolean };

export function resolveMemberName(input: {
  phone: string;
  identity?: { name: string | null; name_source: string | null } | null;
  manual?: string | null;
  legacy?: (string | null | undefined)[];
  groupNames?: Set<string>;
}): ResolvedName {
  const groupNames = input.groupNames ?? new Set<string>();
  // Nome de grupo nunca é nome de pessoa (vem de mensagens enviadas "como grupo").
  const valid = (v: string | null | undefined) => {
    const s = (v ?? "").replace(/^~\s*/, "").trim();
    if (!s || s.startsWith("Participante •")) return null;
    if (groupNames.has(s.toLowerCase())) return null;
    return s;
  };
  const ident = input.identity;
  const identName = valid(ident?.name);
  if (identName && STRONG_NAME_SOURCES.has(ident?.name_source ?? "")) {
    return { name: identName, source: ident!.name_source!, strong: true };
  }
  const manual = valid(input.manual);
  if (manual) return { name: manual, source: "manual", strong: false };
  const legacy = [...(input.legacy ?? [])].map(valid).filter(Boolean).sort() as string[];
  if (legacy[0]) return { name: legacy[0], source: "legacy", strong: false };
  return { name: `Participante • ${input.phone.slice(-4)}`, source: "missing", strong: false };
}

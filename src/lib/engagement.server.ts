// Coleta os sinais de engajamento por lead (e-mail, site, formulários, WhatsApp). Só servidor.
// Visitas ao site são ligadas ao lead pelo visitante gravado nos formulários que ele enviou.
import { EMPTY_PARTS, engagementScore, matchesSavedList, type ContactFacts, type EngagementParts, type SavedList } from "./engagement-core";

type DB = Awaited<ReturnType<typeof admin>>;
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
const DAY = 86400000;
const iso = (daysBack: number) => new Date(Date.now() - daysBack * DAY).toISOString();
const chunks = <T,>(xs: T[], n = 200) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

export type LeadEngagement = { facts: ContactFacts; parts: EngagementParts; score: number };

/** Sem `ids`, calcula para a base ativa inteira (até 5.000 leads) — usado pelas listas salvas. */
export async function leadEngagement(tenantId: string, ids?: string[]): Promise<Map<string, LeadEngagement>> {
  const db = await admin();
  const out = new Map<string, LeadEngagement>();
  const contacts: { id: string; lifecycle: string | null; source_last: string | null; created_at: string; company: unknown }[] = [];
  if (ids) {
    for (const part of chunks(ids)) {
      const { data } = await db.from("contacts").select("id,lifecycle,source_last,created_at,company:companies(segment)").eq("tenant_id", tenantId).in("id", part);
      contacts.push(...((data ?? []) as typeof contacts));
    }
  } else {
    const { data } = await db.from("contacts").select("id,lifecycle,source_last,created_at,company:companies(segment)").eq("tenant_id", tenantId).is("archived_at", null).limit(5000);
    contacts.push(...((data ?? []) as typeof contacts));
  }
  for (const c of contacts) out.set(c.id, {
    facts: { id: c.id, lifecycle: c.lifecycle, source: c.source_last, segment: (c.company as { segment: string | null } | null)?.segment ?? null, createdAt: c.created_at, score: 0, lastOpenAt: null, lastClickAt: null, forms: [], pages: [] },
    parts: { ...EMPTY_PARTS }, score: 0,
  });
  if (!out.size) return out;
  const scoped = <Q extends { in: (col: string, v: string[]) => Q }>(q: Q, col: string, part: string[]) => (ids ? q.in(col, part) : q);
  const parts = ids ? chunks([...out.keys()]) : [[]];

  // e-mail: aberturas e cliques (últimos 90 dias guardam a data; a pontuação conta 30)
  for (const part of parts) {
    const { data } = await scoped(db.from("email_recipients").select("contact_id,opened_at,clicked_at").eq("tenant_id", tenantId).gte("created_at", iso(90)).or("opened_at.not.is.null,clicked_at.not.is.null").limit(20000), "contact_id", part);
    for (const r of data ?? []) {
      const e = r.contact_id ? out.get(r.contact_id) : undefined;
      if (!e) continue;
      e.facts.lastOpenAt = later(e.facts.lastOpenAt, r.opened_at);
      e.facts.lastClickAt = later(e.facts.lastClickAt, r.clicked_at);
      if (r.opened_at && r.opened_at >= iso(30)) e.parts.opens++;
      if (r.clicked_at && r.clicked_at >= iso(30)) e.parts.clicks++;
    }
  }
  // formulários (90 dias) e o visitante de cada envio, que liga as visitas ao lead
  const visitorOf = new Map<string, string>();
  for (const part of parts) {
    const { data } = await scoped(db.from("form_submissions").select("contact_id,data,source,created_at").eq("tenant_id", tenantId).not("contact_id", "is", null).gte("created_at", iso(365)).limit(20000), "contact_id", part);
    for (const f of data ?? []) {
      const e = out.get(f.contact_id!);
      if (!e) continue;
      const form = String((f.data as { form?: unknown } | null)?.form ?? (f.source as { page?: unknown } | null)?.page ?? "formulário");
      e.facts.forms.push(form);
      if (f.created_at >= iso(90)) e.parts.forms++;
      const v = (f.source as { visitor?: unknown } | null)?.visitor;
      if (typeof v === "string" && v) visitorOf.set(v, f.contact_id!);
    }
  }
  if (visitorOf.size) {
    for (const part of chunks([...visitorOf.keys()])) {
      const { data } = await db.from("track_events").select("visitor,meta,created_at").eq("tenant_id", tenantId).eq("kind", "visita").eq("is_bot", false).in("visitor", part).gte("created_at", iso(90)).limit(20000);
      for (const t of data ?? []) {
        const e = out.get(visitorOf.get(t.visitor!)!);
        if (!e) continue;
        const page = String((t.meta as { page?: unknown } | null)?.page ?? "");
        if (page) e.facts.pages.push(page);
        if (t.created_at >= iso(30)) e.parts.visits++;
      }
    }
  }
  // WhatsApp: mensagens recebidas do lead nos últimos 14 dias
  for (const part of parts) {
    const { data: convs } = await scoped(db.from("conversations").select("id,contact_id").eq("tenant_id", tenantId).eq("is_group", false).not("contact_id", "is", null).gte("last_message_at", iso(14)).limit(5000), "contact_id", part);
    const byConv = new Map((convs ?? []).map((c) => [c.id, c.contact_id!]));
    for (const cp of chunks([...byConv.keys()])) {
      const { data: msgs } = await db.from("messages").select("conversation_id").eq("tenant_id", tenantId).eq("from_me", false).in("conversation_id", cp).gte("sent_at", iso(14)).limit(20000);
      for (const m of msgs ?? []) { const e = out.get(byConv.get(m.conversation_id)!); if (e) e.parts.whatsapp++; }
    }
  }
  for (const e of out.values()) { e.score = engagementScore(e.parts); e.facts.score = e.score; e.facts.pages = [...new Set(e.facts.pages)]; }
  return out;
}

/** Membros de cada lista salva (ids), para o público das campanhas. */
export async function savedListMembers(tenantId: string, lists: SavedList[]): Promise<Map<string, Set<string>>> {
  const res = new Map(lists.map((l) => [l.id, new Set<string>()]));
  if (!lists.length) return res;
  const all = await leadEngagement(tenantId);
  const now = Date.now();
  for (const e of all.values()) for (const l of lists) if (matchesSavedList(e.facts, l, now)) res.get(l.id)!.add(e.facts.id);
  return res;
}

export async function tenantSavedLists(db: DB | null, tenantId: string): Promise<SavedList[]> {
  const d = db ?? (await admin());
  const { data } = await d.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
  const raw = (data?.settings as { lists?: unknown } | null)?.lists;
  return Array.isArray(raw) ? (raw as SavedList[]) : [];
}

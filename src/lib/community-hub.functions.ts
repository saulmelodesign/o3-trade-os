// Comunidade completa: membros de todos os grupos, aniversários e envios ricos.
// Sempre autenticado + checagem de membership do tenant; o grupo de destino precisa
// pertencer ao tenant (community_groups.chat_key) e estar monitorado.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveMemberName } from "@/lib/member-name";

type DB = any;
const UUID = /^[0-9a-f-]{36}$/i;
async function member(sb: DB, tenantId: string, roles?: string[]) {
  if (!UUID.test(tenantId)) throw new Error("Empresa inválida");
  const { data, error } = roles
    ? await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: roles })
    : await sb.rpc("is_tenant_member", { _tenant: tenantId });
  if (error || !data) throw new Error(roles ? "Seu papel não permite esta ação" : "Sem acesso a esta empresa");
}
const MANAGERS = ["admin", "gestor"];

async function tenantGroups(sb: DB, tenantId: string) {
  const { data } = await sb.from("community_groups").select("chat_key,name,monitored").eq("tenant_id", tenantId);
  return (data ?? []) as { chat_key: string; name: string; monitored: boolean }[];
}

export type HubMember = {
  phone: string; name: string; strong: boolean; avatar_url: string | null;
  birthday: string | null; is_birthday_today: boolean;
  groups: { chat_key: string; name: string; is_admin: boolean }[];
};

export const listHubMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ tenantId: z.string() }).parse(d))
  .handler(async ({ data, context }): Promise<HubMember[]> => {
    await member((context as any).supabase, data.tenantId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const groups = await tenantGroups(db, data.tenantId);
    const keys = groups.map((g) => g.chat_key);
    if (!keys.length) return [];
    const gname = new Map(groups.map((g) => [g.chat_key, g.name]));
    const groupNames = new Set(groups.map((g) => g.name.toLowerCase()));
    const { data: parts } = await db.from("whatsapp_group_participants").select("phone,name,is_admin,group_id").in("group_id", keys).limit(5000);
    const phones = [...new Set((parts ?? []).map((p: any) => String(p.phone).replace(/\D/g, "")).filter(Boolean))] as string[];
    const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
    const idents: any[] = [], profs: any[] = [];
    for (const c of chunk(phones, 300)) {
      const [i, p] = await Promise.all([
        db.from("whatsapp_contact_identity").select("phone,name,name_source,avatar_url").in("phone", c),
        db.from("community_member_profile").select("phone,birthday,display_name").in("phone", c),
      ]);
      idents.push(...(i.data ?? [])); profs.push(...(p.data ?? []));
    }
    const im = new Map(idents.map((x) => [x.phone, x])), pm = new Map(profs.map((x) => [x.phone, x]));
    const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const md = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const byPhone = new Map<string, HubMember & { legacy: string[] }>();
    for (const p of parts ?? []) {
      const phone = String(p.phone).replace(/\D/g, "");
      if (!phone) continue;
      let m = byPhone.get(phone);
      if (!m) {
        const pr = pm.get(phone);
        m = { phone, name: "", strong: false, avatar_url: im.get(phone)?.avatar_url ?? null, birthday: pr?.birthday ?? null, is_birthday_today: !!pr?.birthday && String(pr.birthday).slice(5, 10) === md, groups: [], legacy: [] };
        byPhone.set(phone, m);
      }
      if (p.name) m.legacy.push(p.name);
      if (!m.groups.some((g) => g.chat_key === p.group_id)) m.groups.push({ chat_key: p.group_id, name: gname.get(p.group_id) ?? p.group_id, is_admin: !!p.is_admin });
    }
    return [...byPhone.values()].map(({ legacy, ...m }) => {
      const r = resolveMemberName({ phone: m.phone, identity: im.get(m.phone) ?? null, manual: pm.get(m.phone)?.display_name ?? null, legacy, groupNames });
      return { ...m, name: r.name, strong: r.strong };
    }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  });

export const setHubMemberProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ tenantId: z.string(), phone: z.string().min(8).max(20), birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), display_name: z.string().max(80).nullable().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await member((context as any).supabase, data.tenantId, MANAGERS);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const phone = data.phone.replace(/\D/g, "");
    const patch: Record<string, unknown> = { phone };
    if (data.birthday !== undefined) patch.birthday = data.birthday;
    if (data.display_name !== undefined) patch.display_name = data.display_name;
    const { error } = await db.from("community_member_profile").upsert(patch as never, { onConflict: "phone" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const rich = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("poll"), question: z.string().min(1).max(255), options: z.array(z.string().min(1).max(100)).min(2).max(12) }),
  z.object({ kind: z.literal("buttons"), text: z.string().min(1).max(1000), buttons: z.array(z.object({ id: z.string().max(60), label: z.string().min(1).max(20) })).min(1).max(3) }),
  z.object({ kind: z.literal("link"), text: z.string().min(1).max(4000), linkUrl: z.string().url(), title: z.string().max(200).optional(), description: z.string().max(400).optional(), image: z.string().url().optional() }),
  z.object({ kind: z.literal("image"), text: z.string().max(1000), mediaUrl: z.string().min(10) }),
  z.object({ kind: z.literal("document"), mediaUrl: z.string().min(20), fileName: z.string().min(1).max(120) }),
]);

export const sendHubRich = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ tenantId: z.string(), chatKey: z.string().regex(/^[\d-]+-group$/), payload: rich }).parse(d))
  .handler(async ({ data, context }) => {
    await member((context as any).supabase, data.tenantId, MANAGERS);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const g = (await tenantGroups(db, data.tenantId)).find((x) => x.chat_key === data.chatKey);
    if (!g) throw new Error("Grupo não pertence a esta empresa");
    if (!g.monitored) throw new Error("Grupo pausado — ative o monitoramento para enviar");
    const z2 = await import("@/lib/zapi.server");
    const p = data.payload;
    const res = p.kind === "poll" ? await z2.sendPoll(data.chatKey, p.question, p.options)
      : p.kind === "buttons" ? await z2.sendButtons(data.chatKey, p.text, p.buttons)
      : p.kind === "link" ? await z2.sendLink(data.chatKey, { message: p.text, linkUrl: p.linkUrl, title: p.title, description: p.description, image: p.image } as any)
      : p.kind === "image" ? await z2.sendImage(data.chatKey, p.mediaUrl, p.text || undefined)
      : await z2.sendDocument(data.chatKey, p.mediaUrl, p.fileName.replace(/\.[^.]+$/, ""), (p.fileName.split(".").pop() || "pdf"));
    const id = (res.data as any)?.messageId ?? (res.data as any)?.id ?? null;
    if (!res.ok || !id) throw new Error(`WhatsApp recusou o envio (${res.status})`);
    return { ok: true, messageId: id as string };
  });

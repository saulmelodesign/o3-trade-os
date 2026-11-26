import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertGroupAccess } from "./group-access";
import { idSchema } from "./ids";

export const GROUP_CATEGORIES = ["suporte", "interno", "vendas", "gestores", "externo"] as const;
export type GroupCategory = (typeof GROUP_CATEGORIES)[number];

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// Categoria vive em community_groups (escopo da empresa, RLS do usuário). Espelha na tabela legada para o aprendizado de playbook.
async function authed(context: unknown) {
  return (context as { supabase: import("@supabase/supabase-js").SupabaseClient }).supabase;
}

export const setGroupCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), category: z.enum(GROUP_CATEGORIES).nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = await authed(context);
    const { data: rows, error } = await sb.from("community_groups").update({ category: data.category }).eq("chat_key", data.groupId).select("id,tenant_id");
    if (error) return { ok: false as const, error: error.message };
    if (!rows?.length) return { ok: false as const, error: "Sem permissão para alterar este grupo" };
    const { data: allowed } = await sb.rpc("has_tenant_role", { _tenant: rows[0]!.tenant_id, _roles: ["admin", "gestor"] });
    if (!allowed) return { ok: false as const, error: "Apenas gestores podem mudar a categoria" };
    const adm = await admin();
    await adm.from("whatsapp_groups").update({ category: data.category }).eq("group_id", data.groupId);
    return { ok: true as const };
  });

export const getGroupCategory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = await authed(context);
    const { data: g } = await sb.from("community_groups").select("category").eq("chat_key", data.groupId).limit(1).maybeSingle();
    return { category: (g?.category ?? null) as GroupCategory | null };
  });

export const listGroupCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = await authed(context);
    const { data } = await sb.from("community_groups").select("chat_key, category");
    return Object.fromEntries((data ?? []).map((g) => [g.chat_key, g.category])) as Record<string, GroupCategory | null>;
  });

export const listPlaybook = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertGroupAccess(context, data.groupId);
    const sb = await admin();
    const [{ data: items }, { data: state }] = await Promise.all([
      sb.from("group_playbook_items").select("*").eq("group_id", data.groupId).neq("status", "descartado").order("created_at", { ascending: false }),
      sb.from("group_playbook_state").select("last_learned_at").eq("group_id", data.groupId).maybeSingle(),
    ]);
    return { items: items ?? [], lastLearnedAt: state?.last_learned_at ?? null };
  });

export const learnPlaybookNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    try { await assertGroupAccess(context, data.groupId, true); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
    const { learnGroupPlaybookImpl } = await import("./group-playbook.server");
    try {
      return { ok: true as const, ...(await learnGroupPlaybookImpl(data.groupId)) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  });

export const updatePlaybookItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: idSchema,
      status: z.enum(["sugerido", "aprovado", "descartado"]).optional(),
      title: z.string().min(1).max(200).optional(),
      content: z.string().min(1).max(2000).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const { id, ...patch } = data;
    // o item pertence a um grupo; só admin/gestor da empresa desse grupo aprova ou edita
    const { data: item } = await sb.from("group_playbook_items").select("group_id").eq("id", id).maybeSingle();
    if (!item) return { ok: false as const, error: "Item não encontrado" };
    try { await assertGroupAccess(context, item.group_id as string, true); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
    const { error } = await sb.from("group_playbook_items").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

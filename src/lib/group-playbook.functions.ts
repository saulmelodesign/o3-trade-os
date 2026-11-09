import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const GROUP_CATEGORIES = ["suporte", "interno", "vendas", "gestores", "externo"] as const;
export type GroupCategory = (typeof GROUP_CATEGORIES)[number];

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const setGroupCategory = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), category: z.enum(GROUP_CATEGORIES).nullable() }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const { error } = await sb.from("whatsapp_groups").update({ category: data.category }).eq("group_id", data.groupId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const getGroupCategory = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { data: g } = await sb.from("whatsapp_groups").select("category").eq("group_id", data.groupId).maybeSingle();
    return { category: (g?.category ?? null) as GroupCategory | null };
  });

export const listGroupCategories = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await admin();
  const { data } = await sb.from("whatsapp_groups").select("group_id, category");
  return Object.fromEntries((data ?? []).map((g) => [g.group_id, g.category])) as Record<string, GroupCategory | null>;
});

export const listPlaybook = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const [{ data: items }, { data: state }] = await Promise.all([
      sb.from("group_playbook_items").select("*").eq("group_id", data.groupId).neq("status", "descartado").order("created_at", { ascending: false }),
      sb.from("group_playbook_state").select("last_learned_at").eq("group_id", data.groupId).maybeSingle(),
    ]);
    return { items: items ?? [], lastLearnedAt: state?.last_learned_at ?? null };
  });

export const learnPlaybookNow = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const { learnGroupPlaybookImpl } = await import("./group-playbook.server");
    try {
      return { ok: true as const, ...(await learnGroupPlaybookImpl(data.groupId)) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  });

export const updatePlaybookItem = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      status: z.enum(["sugerido", "aprovado", "descartado"]).optional(),
      title: z.string().min(1).max(200).optional(),
      content: z.string().min(1).max(2000).optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const { id, ...patch } = data;
    const { error } = await sb.from("group_playbook_items").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

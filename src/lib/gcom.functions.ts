// Community platform CRUD: communities, members (N:N), and AI playbooks.
// All handlers require an authenticated user; write operations require
// admin_master. Analista users get read access to communities and can only
// see playbooks flagged as authorized_for_analysts.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function isAdminMaster(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin_master",
  });
  return Boolean(data);
}

async function assertAdminMaster(context: { supabase: any; userId: string }) {
  if (!(await isAdminMaster(context))) throw new Error("Forbidden: admin_master role required");
}

// ---------- Communities ----------
export const listCommunities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const sb = await admin();
    const [{ data: comms }, { data: cm }] = await Promise.all([
      sb.from("communities").select("id, name, description, status, created_at").order("created_at", { ascending: false }),
      sb.from("community_members").select("community_id"),
    ]);
    const counts = new Map<string, number>();
    for (const r of cm ?? []) counts.set(r.community_id, (counts.get(r.community_id) ?? 0) + 1);
    return (comms ?? []).map((c) => ({ ...c, member_count: counts.get(c.id) ?? 0 }));
  });

export const upsertCommunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().min(1),
      description: z.string().optional().nullable(),
      status: z.enum(["active", "archived"]).default("active"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    if (data.id) {
      const { error } = await sb.from("communities").update({
        name: data.name, description: data.description ?? null, status: data.status,
      }).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await sb.from("communities").insert({
      name: data.name, description: data.description ?? null, status: data.status,
      created_by: context.userId,
    }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row!.id };
  });

export const deleteCommunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const { error } = await sb.from("communities").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Members ----------
export const listAllMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const sb = await admin();
    const { data } = await sb.from("gcom_members")
      .select("id, name, phone, profile_picture_url, status, created_at")
      .order("created_at", { ascending: false });
    return data ?? [];
  });

export const upsertMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().min(1),
      phone: z.string().min(5),
      status: z.enum(["active", "inactive"]).default("active"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    if (data.id) {
      const { error } = await sb.from("gcom_members").update({
        name: data.name, phone: data.phone, status: data.status,
      }).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await sb.from("gcom_members").insert({
      name: data.name, phone: data.phone, status: data.status,
    }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row!.id };
  });

export const listCommunityMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ communityId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { data: links } = await sb.from("community_members")
      .select("member_id, tags, last_interaction_at")
      .eq("community_id", data.communityId);
    const ids = (links ?? []).map((l) => l.member_id);
    if (ids.length === 0) return [];
    const { data: members } = await sb.from("gcom_members")
      .select("id, name, phone, profile_picture_url, status").in("id", ids);
    const byId = new Map((members ?? []).map((m) => [m.id, m]));
    return (links ?? []).map((l) => ({
      ...(byId.get(l.member_id) ?? { id: l.member_id, name: "?", phone: "" }),
      tags: l.tags ?? [],
      last_interaction_at: l.last_interaction_at,
    }));
  });

export const linkMemberToCommunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      communityId: z.string().uuid(),
      memberId: z.string().uuid(),
      link: z.boolean(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    if (data.link) {
      const { error } = await sb.from("community_members")
        .upsert({ community_id: data.communityId, member_id: data.memberId }, { onConflict: "community_id,member_id" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from("community_members")
        .delete().eq("community_id", data.communityId).eq("member_id", data.memberId);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ---------- Playbooks ----------
export const listPlaybooks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = await admin();
    const isAdmin = await isAdminMaster(context);
    let q = sb.from("ai_playbooks")
      .select("id, name, objective, instructions, tone, context_scope, community_id, status, authorized_for_analysts, analyst_can_edit, updated_at")
      .order("updated_at", { ascending: false });
    if (!isAdmin) q = q.eq("authorized_for_analysts", true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return { items: data ?? [], canEdit: isAdmin };
  });

export const upsertPlaybook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().min(1),
      objective: z.string().optional().nullable(),
      instructions: z.string().optional().nullable(),
      tone: z.string().optional().nullable(),
      context_scope: z.enum(["global", "community"]).default("global"),
      community_id: z.string().uuid().nullable().optional(),
      status: z.enum(["draft", "active", "archived"]).default("draft"),
      authorized_for_analysts: z.boolean().default(false),
      analyst_can_edit: z.boolean().default(false),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const isAdmin = await isAdminMaster(context);
    if (data.id) {
      if (!isAdmin) {
        // analista pode editar apenas playbooks marcados como analyst_can_edit
        const { data: existing } = await sb.from("ai_playbooks")
          .select("analyst_can_edit").eq("id", data.id).maybeSingle();
        if (!existing?.analyst_can_edit) throw new Error("Forbidden: playbook não editável por analistas");
      }
      const { error } = await sb.from("ai_playbooks").update({
        name: data.name, objective: data.objective ?? undefined, instructions: data.instructions ?? undefined,
        tone: data.tone ?? undefined, context_scope: data.context_scope, community_id: data.community_id ?? undefined,
        status: data.status,
        ...(isAdmin ? {
          authorized_for_analysts: data.authorized_for_analysts,
          analyst_can_edit: data.analyst_can_edit,
        } : {}),
      } as any).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    if (!isAdmin) throw new Error("Forbidden: apenas admin_master pode criar playbooks");
    const { data: row, error } = await sb.from("ai_playbooks").insert({
      name: data.name, objective: data.objective ?? undefined, instructions: data.instructions ?? undefined,
      tone: data.tone ?? undefined, context_scope: data.context_scope, community_id: data.community_id ?? undefined,
      status: data.status,
      authorized_for_analysts: data.authorized_for_analysts,
      analyst_can_edit: data.analyst_can_edit,
      created_by: context.userId,
    } as any).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row!.id };
  });

export const deletePlaybook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    const { error } = await sb.from("ai_playbooks").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

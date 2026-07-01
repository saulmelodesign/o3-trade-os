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

// ---------- Credits summary (sidebar footer) ----------
export const getCreditsSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = await admin();
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: monthRows }, { data: weekRows }, { data: last }] = await Promise.all([
      sb.from("credit_usage").select("credits_used").eq("user_id", context.userId).gte("created_at", monthStart),
      sb.from("credit_usage").select("credits_used").eq("user_id", context.userId).gte("created_at", weekStart),
      sb.from("credit_usage").select("action_type, created_at").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const sum = (rows: Array<{ credits_used: number | null }> | null) =>
      (rows ?? []).reduce((acc, r) => acc + Number(r.credits_used ?? 0), 0);
    return {
      usedThisMonth: sum(monthRows),
      last7Days: sum(weekRows),
      lastAction: last ? { action: last.action_type as string, at: last.created_at as string } : null,
    };
  });

// ---------- Members (comunidade) ----------
export const listMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      search: z.string().optional(),
      tags: z.array(z.string()).optional(),
      activeOnly: z.boolean().optional(),
    }).parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const sb = await admin();
    const activeThreshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    let q = sb.from("gcom_members")
      .select("id, name, phone, profile_picture_url, status")
      .order("name", { ascending: true })
      .limit(200);
    if (data.search && data.search.trim()) {
      const s = data.search.trim();
      q = q.or(`name.ilike.%${s}%,phone.ilike.%${s}%`);
    }
    const { data: members, error } = await q;
    if (error) throw new Error(error.message);

    const ids = (members ?? []).map((m) => m.id);
    let links: Array<{ member_id: string; tags: string[] | null; last_interaction_at: string | null }> = [];
    if (ids.length > 0) {
      const { data: rows } = await sb.from("community_members")
        .select("member_id, tags, last_interaction_at").in("member_id", ids);
      links = rows ?? [];
    }
    // Consolida tags e última interação por member (uma linha por membro).
    const byMember = new Map<string, { tags: Set<string>; last: string | null }>();
    for (const l of links) {
      const cur = byMember.get(l.member_id) ?? { tags: new Set<string>(), last: null };
      for (const t of l.tags ?? []) cur.tags.add(t);
      if (l.last_interaction_at && (!cur.last || l.last_interaction_at > cur.last)) {
        cur.last = l.last_interaction_at;
      }
      byMember.set(l.member_id, cur);
    }

    let result = (members ?? []).map((m) => {
      const agg = byMember.get(m.id);
      const tags = agg ? Array.from(agg.tags) : [];
      const last_interaction_at = agg?.last ?? null;
      const active = !!last_interaction_at && last_interaction_at >= activeThreshold;
      return { ...m, tags, last_interaction_at, active };
    });

    if (data.tags && data.tags.length > 0) {
      result = result.filter((m) => data.tags!.every((t) => m.tags.includes(t)));
    }
    if (data.activeOnly) result = result.filter((m) => m.active);
    return result;
  });

export const listAllTags = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const sb = await admin();
    const { data } = await sb.from("community_members").select("tags");
    const set = new Set<string>();
    for (const r of data ?? []) for (const t of (r.tags as string[] | null) ?? []) set.add(t);
    return Array.from(set).sort();
  });

export const updateMemberTags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      memberId: z.string().uuid(),
      tags: z.array(z.string().min(1)),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdminMaster(context);
    const sb = await admin();
    // Garante ao menos uma linha em community_members; se não existir vínculo, cria um "membro solto".
    const { data: links } = await sb.from("community_members")
      .select("community_id, member_id").eq("member_id", data.memberId).limit(1);
    if (!links || links.length === 0) {
      // Sem comunidade — cria uma "geral" se não existir, para armazenar tags.
      const { data: general } = await sb.from("communities").select("id").eq("name", "Geral").maybeSingle();
      let communityId = general?.id;
      if (!communityId) {
        const { data: newC, error } = await sb.from("communities")
          .insert({ name: "Geral", description: "Comunidade padrão para membros sem comunidade explícita", status: "active", created_by: context.userId })
          .select("id").single();
        if (error) throw new Error(error.message);
        communityId = newC!.id;
      }
      const { error } = await sb.from("community_members")
        .insert({ community_id: communityId, member_id: data.memberId, tags: data.tags });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from("community_members")
        .update({ tags: data.tags })
        .eq("member_id", data.memberId);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ---------- Geração de mensagem com IA (comunidade) ----------
const MESSAGE_TYPES = ["post", "enquete", "noticia", "aviso", "cta"] as const;
const TYPE_LABEL: Record<(typeof MESSAGE_TYPES)[number], string> = {
  post: "post informal",
  enquete: "enquete com 3 a 5 opções",
  noticia: "notícia curta com contexto",
  aviso: "aviso direto e claro",
  cta: "chamada para ação",
};

export const generateCommunityMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      ideia: z.string().min(3),
      tipo: z.enum(MESSAGE_TYPES),
      playbookId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = await admin();
    let playbookBlock = "";
    if (data.playbookId) {
      const { data: pb } = await sb.from("ai_playbooks")
        .select("name, objective, instructions, tone")
        .eq("id", data.playbookId).maybeSingle();
      if (pb) {
        playbookBlock = `\n\nPlaybook: ${pb.name}\nObjetivo: ${pb.objective ?? ""}\nTom: ${pb.tone ?? ""}\nInstruções: ${pb.instructions ?? ""}`;
      }
    }
    const system =
      "Você escreve mensagens curtas para comunidades no WhatsApp. Português do Brasil, direto, sem emojis excessivos, sem preâmbulo. Responda apenas com o texto final da mensagem.";
    const prompt = `Formato: ${TYPE_LABEL[data.tipo]}.\nIdeia inicial: ${data.ideia}${playbookBlock}\n\nEscreva a mensagem final.`;

    const { generateCached } = await import("@/lib/ai.server");
    const result = await generateCached({
      userId: context.userId,
      prompt,
      system,
      generationType: `community_msg:${data.tipo}`,
      sourceType: data.playbookId ? "playbook" : undefined,
      sourceId: data.playbookId ?? undefined,
    });
    return { text: result.text, cached: result.cached, credits_used: result.cached ? 0 : 1 };
  });


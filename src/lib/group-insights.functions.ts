import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertGroupAccess, assertStaff } from "./group-access";
import type { CommunityInsights, GroupInsights } from "./group-insights.server";
import { getCommunityInsightsImpl, getGroupInsightsImpl } from "./group-insights.server";

export type { CommunityInsights, GroupInsights, ButtonCampaign, ButtonClick } from "./group-insights.server";

export const getGroupInsights = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), days: z.number().int().min(1).max(365).default(30) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<GroupInsights> => { await assertGroupAccess(context, data.groupId); return getGroupInsightsImpl(data.groupId, data.days); });

export type { SupportInsights, CommunitySupport } from "./support-insights.server";

export const getSupportInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), days: z.number().int().min(1).max(90).default(7), force: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertGroupAccess(context, data.groupId);
    const { getSupportInsightsImpl } = await import("./support-insights.server");
    return getSupportInsightsImpl(data.groupId, data.days, data.force);
  });

export const getCommunityInsights = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ days: z.number().int().min(1).max(365).default(30) }).parse(d))
  .handler(async ({ data, context }): Promise<CommunityInsights> => { await assertStaff(context); return getCommunityInsightsImpl(data.days); });

export const getCommunitySupport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ days: z.number().int().min(1).max(90).default(7), force: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { getCommunitySupportImpl } = await import("./support-insights.server");
    return getCommunitySupportImpl(data.days, data.force);
  });

export const suggestSupportReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ groupId: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertGroupAccess(context, data.groupId);
    const { suggestSupportReplyImpl } = await import("./support-insights.server");
    try {
      return await suggestSupportReplyImpl(data.groupId);
    } catch (e) {
      console.error("suggest reply", e);
      return { reply: "", target: null, error: "Não foi possível gerar a sugestão agora." };
    }
  });

export type DashboardExtras = {
  members: number;
  campaigns: { id: string; body: string; status: string; scheduled_at: string; sent_count: number; total_count: number; groups: number }[];
  campaignsSent: number;
};

export const getDashboardExtras = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ days: z.number().int().min(1).max(365).default(30) }).parse(d))
  .handler(async ({ data, context }): Promise<DashboardExtras> => {
    await assertStaff(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const [{ count }, { data: b }] = await Promise.all([
      supabaseAdmin.from("whatsapp_contact_identity").select("phone", { count: "exact", head: true }),
      supabaseAdmin
        .from("whatsapp_broadcasts")
        .select("id, body, status, scheduled_at, sent_count, total_count, target_group_ids")
        .gte("scheduled_at", since)
        .order("scheduled_at", { ascending: false })
        .limit(200),
    ]);
    const rows = b ?? [];
    return {
      members: count ?? 0,
      campaignsSent: rows.filter((r) => r.status === "sent" || r.status === "partial").length,
      campaigns: rows.slice(0, 8).map((r) => ({
        id: r.id, body: r.body, status: r.status, scheduled_at: r.scheduled_at,
        sent_count: r.sent_count, total_count: r.total_count, groups: (r.target_group_ids ?? []).length,
      })),
    };
  });

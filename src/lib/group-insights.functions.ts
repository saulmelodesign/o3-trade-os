import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { CommunityInsights, GroupInsights } from "./group-insights.server";
import { getCommunityInsightsImpl, getGroupInsightsImpl } from "./group-insights.server";

export type { CommunityInsights, GroupInsights, ButtonCampaign, ButtonClick } from "./group-insights.server";

export const getGroupInsights = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z.object({ groupId: z.string().min(1), days: z.number().int().min(1).max(365).default(30) }).parse(d),
  )
  .handler(async ({ data }): Promise<GroupInsights> => getGroupInsightsImpl(data.groupId, data.days));

export const getCommunityInsights = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ days: z.number().int().min(1).max(365).default(30) }).parse(d))
  .handler(async ({ data }): Promise<CommunityInsights> => getCommunityInsightsImpl(data.days));

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { BroadcastInput, BroadcastRow } from "./broadcasts.server";
import {
  cancelBroadcastImpl,
  enqueueTodayBirthdayBroadcastsImpl,
  listBroadcastsImpl,
  runDueBroadcastsImpl,
  scheduleBroadcastImpl,
} from "./broadcasts.server";

export type { BroadcastRow } from "./broadcasts.server";

export const listBroadcasts = createServerFn({ method: "GET" }).handler(
  async (): Promise<BroadcastRow[]> => listBroadcastsImpl(),
);

export const scheduleBroadcast = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      targetGroupIds: z.array(z.string().min(1)).min(1),
      body: z.string().min(1),
      mediaUrl: z.string().url().optional().nullable(),
      mediaType: z.enum(["image", "document"]).optional().nullable(),
      mediaFilename: z.string().optional().nullable(),
      scheduledAt: z.string().optional(), // ISO; default = now
    }).parse(d),
  )
  .handler(async ({ data }) => scheduleBroadcastImpl(data as BroadcastInput));

export const cancelBroadcast = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => cancelBroadcastImpl(data.id));

export const enqueueTodayBirthdayBroadcasts = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ created: number; skipped: number; reason: string | null }> => enqueueTodayBirthdayBroadcastsImpl(),
);

// Runs all broadcasts where status=scheduled AND scheduled_at <= now().
// Called by the pg_cron hook and can also be invoked manually from the UI.
export const runDueBroadcasts = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ran: number; sent: number }> => runDueBroadcastsImpl(),
);

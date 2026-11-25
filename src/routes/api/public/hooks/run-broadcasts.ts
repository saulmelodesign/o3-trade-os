// Cron-triggered endpoint that flushes due WhatsApp broadcasts.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/run-broadcasts")({
  server: {
    handlers: {
      GET: async () => new Response("broadcast runner online", { status: 200 }),
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { enqueueTodayBirthdayBroadcastsImpl: enqueueTodayBirthdayBroadcasts, runDueBroadcastsImpl: runDueBroadcasts } = await import("@/lib/broadcasts.server");
        try {
          const birthdays = await enqueueTodayBirthdayBroadcasts();
          const res = await runDueBroadcasts();
          return Response.json({ ok: true, birthdays, ...res });
        } catch (e) {
          return Response.json(
            { ok: false, error: e instanceof Error ? e.message : String(e) },
            { status: 500 },
          );
        }
      },
    },
  },
});

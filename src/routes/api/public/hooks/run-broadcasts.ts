// Cron-triggered endpoint that flushes due WhatsApp broadcasts.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/run-broadcasts")({
  server: {
    handlers: {
      GET: async () => new Response("broadcast runner online", { status: 200 }),
      POST: async () => {
        const { enqueueTodayBirthdayBroadcasts, runDueBroadcasts } = await import("@/lib/broadcasts.functions");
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

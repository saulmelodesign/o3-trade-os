// Cron-triggered endpoint that flushes due podcast reminders.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/run-podcast-reminders")({
  server: {
    handlers: {
      GET: async () => new Response("podcast reminder runner online", { status: 200 }),
      POST: async () => {
        const { runDuePodcastReminders } = await import("@/lib/podcast.functions");
        try {
          const res = await runDuePodcastReminders();
          return Response.json({ ok: true, ...res });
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

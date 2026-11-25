// Cron-triggered endpoint: fills WhatsApp profile photos in batches.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/sync-profile-photos")({
  server: {
    handlers: {
      GET: async () => new Response("profile photo sync online", { status: 200 }),
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const url = new URL(request.url);
          const refresh = url.searchParams.get("refresh") === "1";
          const { syncProfilePhotos } = await import("@/lib/contact-autofill.server");
          const result = await syncProfilePhotos({ limit: 200, refresh });
          return Response.json({ ok: true, ...result });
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

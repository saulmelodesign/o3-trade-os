// Cron-triggered endpoint: automatic name/avatar back-fill for WhatsApp contacts.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/sync-contact-names")({
  server: {
    handlers: {
      GET: async () => new Response("contact name sync online", { status: 200 }),
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { autofillContactNames } = await import("@/lib/contact-autofill.server");
          const result = await autofillContactNames({ limit: 200 });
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

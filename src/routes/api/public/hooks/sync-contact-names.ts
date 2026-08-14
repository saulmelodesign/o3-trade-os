// Cron-triggered endpoint: automatic name/avatar back-fill for WhatsApp contacts.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/sync-contact-names")({
  server: {
    handlers: {
      GET: async () => new Response("contact name sync online", { status: 200 }),
      POST: async () => {
        try {
          const { autofillContactNames } = await import("@/lib/contact-autofill.server");
          const result = await autofillContactNames({ limit: 400 });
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

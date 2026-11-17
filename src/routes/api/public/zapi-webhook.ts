// Rota antiga mantida por compatibilidade; a Z-API agora aponta para /api/public/revenue/webhook/$secret,
// que também chama o processamento legado.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/zapi-webhook")({
  server: {
    handlers: {
      GET: async () => new Response("Z-API webhook online", { status: 200 }),
      POST: async ({ request }) => {
        let payload: Record<string, unknown>;
        try { payload = (await request.json()) as Record<string, unknown>; }
        catch { return new Response("invalid json", { status: 400 }); }
        const { processLegacyZapi } = await import("@/lib/legacy-zapi-webhook.server");
        await processLegacyZapi(payload);
        return Response.json({ ok: true });
      },
    },
  },
});

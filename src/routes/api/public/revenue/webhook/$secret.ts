// Webhook Z-API por integração. A Z-API não assina callbacks (sem HMAC verificável):
// a garantia é o segredo imprevisível no caminho, único por integração e rotacionável.
import { createFileRoute } from "@tanstack/react-router";

const MAX_BYTES = 256 * 1024;

export const Route = createFileRoute("/api/public/revenue/webhook/$secret")({
  server: {
    handlers: {
      GET: async () => new Response("ok"),
      POST: async ({ request, params }) => {
        if (!/^[a-f0-9]{32,64}$/.test(params.secret)) return new Response("not found", { status: 404 });
        const len = Number(request.headers.get("content-length") ?? 0);
        if (len > MAX_BYTES) return new Response("too large", { status: 413 });
        const raw = await request.text();
        if (raw.length > MAX_BYTES) return new Response("too large", { status: 413 });
        let payload: Record<string, unknown>;
        try { payload = JSON.parse(raw); } catch { return new Response("invalid json", { status: 400 }); }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) return new Response("invalid", { status: 400 });
        try {
          const { handleWebhook } = await import("@/lib/revenue.server");
          const r = await handleWebhook(params.secret, payload);
          // Alimenta também os grupos (nomes, fotos, humor, cliques) — só para integração válida.
          if (r.status === 200 && !("duplicate" in r && r.duplicate)) {
            try {
              const { processLegacyZapi } = await import("@/lib/legacy-zapi-webhook.server");
              await processLegacyZapi(payload);
            } catch (e) { console.error("[revenue-webhook] legado", (e as Error).message); }
          }
          // Resposta automática do assistente sai já (o cron só alcança o app publicado).
          if (r.status === 200 && !("duplicate" in r && r.duplicate)) {
            try {
              const { processJobs, processOutbox } = await import("@/lib/revenue.server");
              await processJobs(3);
              await processOutbox(5);
            } catch (e) { console.error("[revenue-webhook] assistente", (e as Error).message); }
          }
          return new Response(r.status === 404 ? "not found" : "ok", { status: r.status });
        } catch (e) {
          console.error("[revenue-webhook] falha ao processar", (e as Error).message);
          return new Response("retry", { status: 500 }); // provedor reenvia; dedupe evita duplicar
        }
      },
    },
  },
});

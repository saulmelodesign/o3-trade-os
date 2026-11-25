import { createFileRoute } from "@tanstack/react-router";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
export const Route = createFileRoute("/api/public/revenue/config/$key")({
  server: { handlers: {
    OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
    GET: async ({ params }) => {
      const { readSitePrivacy } = await import("@/lib/privacy.server");
      try {
        const config = await readSitePrivacy(params.key);
        return Response.json(config ?? { error: "Configuração não encontrada" }, { status: config ? 200 : 404, headers: { ...CORS, "Cache-Control": config ? "public, max-age=60" : "no-store" } });
      } catch { return Response.json({ error: "Configuração indisponível" }, { status: 503, headers: { ...CORS, "Cache-Control": "no-store" } }); }
    },
  } },
});
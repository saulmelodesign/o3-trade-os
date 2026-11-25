import { createFileRoute } from "@tanstack/react-router";
import SCRIPT from "@/lib/site-tracker.js?raw";

export const Route = createFileRoute("/api/public/revenue/track.js")({
  server: {
    handlers: {
      GET: async () => new Response(SCRIPT, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } }),
    },
  },
});

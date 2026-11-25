import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { publicPrivacyConfig, trackingAllowed } from "@/lib/privacy-core";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const Body = z.object({ kind: z.literal("visita"), visitor: z.string().regex(/^[\w-]{6,64}$/), page: z.string().url().max(500), referrer: z.string().max(500).default(""), utm: z.record(z.string().max(40), z.string().max(200)).default({}), cookies: z.enum(["accepted", "rejected", "pending", "disabled"]) });
export const Route = createFileRoute("/api/public/revenue/events/$key")({ server: { handlers: {
  OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
  POST: async ({ request, params }) => {
    const respond = (ok: boolean, status = 200) => Response.json({ ok }, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
    if (!/^[0-9a-f]{32}$/.test(params.key)) return respond(false, 404);
    if (Number(request.headers.get("content-length") ?? 0) > 10000) return respond(false, 413);
    let parsed; try { parsed = Body.safeParse(JSON.parse(await request.text())); } catch { return respond(false, 400); }
    if (!parsed.success) return respond(false, 400);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: tenant } = await db.from("tenants").select("id,name,settings").eq("site_form_key", params.key).maybeSingle();
    if (!tenant) return respond(false, 404);
    const d = parsed.data;
    if (!trackingAllowed(publicPrivacyConfig(tenant.settings, tenant.name), d.cookies)) return respond(false, 403);
    const page = new URL(d.page); page.search = ""; page.hash = "";
    const since = new Date(Date.now() - 3600000).toISOString();
    const { count } = await db.from("track_events").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("visitor", d.visitor).gte("created_at", since);
    if ((count ?? 0) >= 100) return respond(false, 429);
    const { error } = await db.from("track_events").insert({ tenant_id: tenant.id, kind: "visita", visitor: d.visitor, meta: { page: page.toString(), referrer: d.referrer, utm: d.utm, cookie_consent: d.cookies } });
    return respond(!error, error ? 500 : 200);
  },
} } });
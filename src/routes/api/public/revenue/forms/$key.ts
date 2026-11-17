import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { mapSiteFormFields } from "@/lib/revenue-core";
import { normalizeEmail, normalizePhone } from "@/lib/crm-core";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const Body = z.object({
  form: z.string().max(120).optional(),
  page: z.string().max(500).optional(),
  referrer: z.string().max(500).optional(),
  visitor: z.string().max(64).optional(),
  submissionId: z.string().regex(/^[\w-]{8,64}$/),
  utm: z.record(z.string().max(40), z.string().max(200)).optional(),
  fields: z.record(z.string().max(80), z.union([z.string().max(2000), z.number()])).refine((f) => Object.keys(f).length <= 60),
});
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: CORS });

export const Route = createFileRoute("/api/public/revenue/forms/$key")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request, params }) => {
        if (!/^[0-9a-f]{32}$/.test(params.key)) return json({ ok: false }, 404);
        let parsed;
        try { parsed = Body.safeParse(JSON.parse(await request.text())); } catch { return json({ ok: false }, 400); }
        if (!parsed.success) return json({ ok: false }, 400);
        const d = parsed.data;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { data: tenant } = await db.from("tenants").select("id").eq("site_form_key", params.key).maybeSingle();
        if (!tenant) return json({ ok: false }, 404);
        const tenantId = tenant.id;
        const { data: dup } = await db.from("form_submissions").select("id").eq("tenant_id", tenantId).eq("idempotency_key", d.submissionId).maybeSingle();
        if (dup) return json({ ok: true });
        // limite simples contra abuso: 20 envios/hora por visitante
        if (d.visitor) {
          const since = new Date(Date.now() - 3600_000).toISOString();
          const { count } = await db.from("form_submissions").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("origin", "site").gte("created_at", since).contains("source", { visitor: d.visitor });
          if ((count ?? 0) >= 20) return json({ ok: false }, 429);
        }
        const lead = mapSiteFormFields(d.fields);
        const phone = normalizePhone(lead.phone);
        const email = normalizeEmail(lead.email);
        const utmSource = d.utm?.utm_source;
        const source = `site:${(d.form || "formulario").slice(0, 40)}${utmSource ? `:${utmSource.slice(0, 30)}` : ""}`;
        let contactId: string | null = null;
        if (phone || email) {
          const vals = [phone, email].filter(Boolean) as string[];
          const { data: idn } = await db.from("contact_identities").select("contact_id").eq("tenant_id", tenantId).in("normalized_value", vals).limit(1);
          contactId = idn?.[0]?.contact_id ?? null;
          if (!contactId) {
            const { data: c, error } = await db.from("contacts").insert({ tenant_id: tenantId, name: lead.name ?? email ?? `+${phone}`, role: lead.role, source_first: source, source_last: source }).select("id").single();
            if (error) return json({ ok: false }, 500);
            contactId = c.id;
            if (phone) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "phone", normalized_value: phone });
            if (email) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "email", normalized_value: email });
          } else {
            await db.from("contacts").update({ source_last: source }).eq("id", contactId);
          }
        }
        const { error } = await db.from("form_submissions").insert({
          tenant_id: tenantId, page_id: null, origin: "site", idempotency_key: d.submissionId, contact_id: contactId,
          data: { form: d.form ?? null, lead, fields: d.fields },
          source: { page: d.page ?? null, referrer: d.referrer ?? null, visitor: d.visitor ?? null, utm: d.utm ?? {} },
        });
        if (error && error.code !== "23505") return json({ ok: false }, 500);
        return json({ ok: true });
      },
    },
  },
});

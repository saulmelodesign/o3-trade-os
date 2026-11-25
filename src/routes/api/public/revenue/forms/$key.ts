import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { mapSiteFormFields, shouldOpenDealForConversion, siteFormSource, phoneVariants, conversionNotice } from "@/lib/revenue-core";
import { normalizeEmail, normalizePhone } from "@/lib/crm-core";
import { ConversionPrivacy, conversionEvidence, publicPrivacyConfig, safeNavigation } from "@/lib/privacy-core";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const Body = z.object({
  form: z.string().max(120).optional(),
  page: z.string().max(500).optional(),
  referrer: z.string().max(500).optional(),
  visitor: z.string().max(64).optional(),
  submissionId: z.string().regex(/^[\w-]{8,64}$/),
  utm: z.record(z.string().max(40), z.string().max(200)).optional(),
  privacy: ConversionPrivacy.optional(),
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
        let d = parsed.data;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { data: tenant } = await db.from("tenants").select("id,name,settings").eq("site_form_key", params.key).maybeSingle();
        if (!tenant) return json({ ok: false }, 404);
        const config = publicPrivacyConfig(tenant.settings, tenant.name);
        let evidence;
        try { evidence = conversionEvidence(config, d.privacy, d.page ?? ""); } catch (e) { return json({ ok: false, error: (e as Error).message }, 400); }
        const nav = safeNavigation(config, d.privacy, { visitor: d.visitor, utm: d.utm, referrer: d.referrer });
        d = { ...d, visitor: nav.visitor, utm: nav.utm as Record<string, string> | undefined, referrer: nav.referrer ?? undefined };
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
        const source = siteFormSource(d.page, d.form, utmSource);
        let contactId: string | null = null;
        if (phone || email) {
          // WhatsApp do Brasil às vezes guarda o celular sem o 9 extra (e vice-versa)
          const vals = [...phoneVariants(phone), ...(email ? [email] : [])];
          const { data: idn } = await db.from("contact_identities").select("contact_id").eq("tenant_id", tenantId).in("normalized_value", vals).limit(1);
          contactId = idn?.[0]?.contact_id ?? null;
          if (!contactId) {
            const { data: c, error } = await db.from("contacts").insert({ tenant_id: tenantId, name: lead.name ?? email ?? `+${phone}`, role: lead.role, source_first: source, source_last: source }).select("id").single();
            if (error) return json({ ok: false }, 500);
            contactId = c.id;
            if (phone) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "phone", normalized_value: phone });
            if (email) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "email", normalized_value: email });
          } else {
            const { data: cur } = await db.from("contacts").select("name,role").eq("id", contactId).maybeSingle();
            const upd: { source_last: string; name?: string; role?: string } = { source_last: source };
            // nome do formulário substitui nome vazio ou só número (ex.: contato vindo do WhatsApp)
            if (lead.name && (!cur?.name || /^\+?[\d\s()-]+$/.test(cur.name))) upd.name = lead.name;
            if (lead.role && !cur?.role) upd.role = lead.role;
            await db.from("contacts").update(upd).eq("id", contactId);
            for (const [ch, v] of [["phone", phone], ["email", email]] as const) {
              if (v) await db.from("contact_identities").upsert({ tenant_id: tenantId, contact_id: contactId, channel: ch, normalized_value: v }, { onConflict: "tenant_id,channel,normalized_value", ignoreDuplicates: true });
            }
          }
          await db.from("contacts").update({ last_conversion_at: new Date().toISOString() }).eq("id", contactId);
          if (lead.company) {
            const { data: c } = await db.from("contacts").select("company_id").eq("id", contactId).maybeSingle();
            if (c && !c.company_id) {
              const { data: found } = await db.from("companies").select("id").eq("tenant_id", tenantId).ilike("name", lead.company.replace(/[%_]/g, "")).maybeSingle();
              const compId = found?.id ?? (await db.from("companies").insert({ tenant_id: tenantId, name: lead.company }).select("id").single()).data?.id;
              if (compId) await db.from("contacts").update({ company_id: compId }).eq("id", contactId);
            }
          }
          await openDealIfNone(db, tenantId, contactId, lead.name ?? lead.email ?? "Lead do site", d.form);
        }
        const { error } = await db.from("form_submissions").insert({
          tenant_id: tenantId, page_id: null, origin: "site", idempotency_key: d.submissionId, contact_id: contactId,
          data: { form: d.form ?? null, lead, fields: d.fields, privacy: evidence },
          source: { page: d.page ?? null, referrer: d.referrer ?? null, visitor: d.visitor ?? null, utm: d.utm ?? {} },
        });
        if (error && error.code !== "23505") return json({ ok: false }, 500);
        if (contactId) {
          const { error: privacyError } = await db.from("contact_privacy_events").upsert({ tenant_id: tenantId, contact_id: contactId, submission_key: d.submissionId, ...evidence }, { onConflict: "tenant_id,submission_key", ignoreDuplicates: true });
          if (privacyError) return json({ ok: false }, 500);
        }
        if (!error) await notifyConversion(db, tenantId, d.submissionId, conversionNotice({ name: lead.name ?? lead.email, form: d.form, page: d.page, source, fields: d.fields, utm: d.utm }));
        return json({ ok: true });
      },
    },
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function openDealIfNone(db: any, tenantId: string, contactId: string, name: string, form?: string) {
  const { data: links } = await db.from("deal_contacts").select("deal:deals(id,stage:stages(is_closed))").eq("tenant_id", tenantId).eq("contact_id", contactId);
  const open = (links ?? []).filter((l: { deal: { stage: { is_closed: boolean } | null } | null }) => l.deal && !l.deal.stage?.is_closed).length;
  if (!shouldOpenDealForConversion(open)) return;
  const { data: pipes } = await db.from("pipelines").select("id,is_default").eq("tenant_id", tenantId).order("is_default", { ascending: false }).order("created_at").limit(1);
  const pipe = pipes?.[0]; if (!pipe) return;
  const { data: stage } = await db.from("stages").select("id").eq("pipeline_id", pipe.id).eq("is_closed", false).order("position").limit(1).maybeSingle();
  if (!stage) return;
  const { data: c } = await db.from("contacts").select("company_id").eq("id", contactId).maybeSingle();
  const { data: deal } = await db.from("deals").insert({ tenant_id: tenantId, primary_contact_id: contactId, company_id: c?.company_id ?? null, pipeline_id: pipe.id, stage_id: stage.id, title: `${name} — ${(form || "Formulário do site").slice(0, 60)}`, next_step: "Responder conversão do site" }).select("id").single();
  if (deal) await db.from("deal_contacts").insert({ tenant_id: tenantId, deal_id: deal.id, contact_id: contactId, is_primary: true });
}

// Aviso de nova conversão para o WhatsApp configurado em Configurações (sempre via outbox).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function notifyConversion(db: any, tenantId: string, submissionId: string, text: string) {
  try {
    const { data: t } = await db.from("tenants").select("settings").eq("id", tenantId).maybeSingle();
    const { notifyPhonesFromSettings } = await import("@/lib/revenue-core");
    const phones = notifyPhonesFromSettings(t?.settings);
    if (!phones.length) return;
    const { enqueue, processOutbox } = await import("@/lib/revenue.server");
    for (const to of phones) await enqueue(db, { tenant_id: tenantId, action_key: `conv-notify:${submissionId}:${to}`, kind: "notificacao", target: to, payload: { text } });
    await processOutbox(5);
  } catch (e) { console.error("aviso de conversão falhou", e); }
}

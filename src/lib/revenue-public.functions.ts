// Funções PÚBLICAS (sem login) das páginas /p, /bio e inscrições.
// Expõem só o conteúdo publicado; tenant é resolvido pelo slug no servidor.
import { createServerFn } from "@tanstack/react-start";
import { normalizeEmail, normalizePhone } from "./crm-core";
import { formSuccessMessage, pickUtms } from "./revenue-core";
import { publicContactSelectFields, savePublicContactSelectValues } from "./select-fields.functions";
const customFieldIds = (blocks: unknown): string[] => [...new Set((Array.isArray(blocks) ? blocks : []).flatMap((b: { type?: string; fields?: unknown }) => b?.type === "form" && Array.isArray(b.fields) ? b.fields : []).filter((f): f is string => typeof f === "string" && /^cf_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(f)).map(f => f.slice(3)))];

export const getPublishedPage = createServerFn({ method: "GET" })
  .inputValidator((i: { slug: string; kind: "landing" | "bio" | "evento" | "material" | "webinar" | "any" }) => {
    if (!/^[a-z0-9-]{2,60}$/.test(i.slug)) throw new Error("Página não encontrada");
    return i;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: page } = await supabaseAdmin.from("pages").select("id,tenant_id,kind,published_version").eq("slug", data.slug).maybeSingle();
    if (!page?.published_version || (data.kind !== "any" && data.kind === "bio" && page.kind !== "bio")) return null;
    const { data: v } = await supabaseAdmin.from("page_versions").select("content,version").eq("page_id", page.id).eq("version", page.published_version).single();
    let event: { starts_at: string; timezone: string; location: string | null; capacity: number; spotsLeft: number } | null = null;
    if (page.kind === "evento" || page.kind === "webinar") {
      const { data: ev } = await supabaseAdmin.from("page_events").select("starts_at,timezone,location,capacity").eq("page_id", page.id).maybeSingle();
      if (ev) {
        const { count } = await supabaseAdmin.from("event_registrations").select("id", { count: "exact", head: true }).eq("page_id", page.id).in("status", ["confirmada", "pendente", "submetida", "compareceu"]);
        // Link/sala do webinar só aparece para inscritos confirmados (no retorno do formulário).
        event = { ...ev, location: page.kind === "webinar" ? null : ev.location, spotsLeft: Math.max(0, ev.capacity - (count ?? 0)) };
      }
    }
    // O arquivo do material só é entregue depois do formulário.
    const raw = (v?.content ?? { title: "", blocks: [] }) as { title: string; blocks: Record<string, string>[]; seo?: { description?: string } | null };
    const content = { ...raw, blocks: (raw.blocks ?? []).map((b) => (b.type === "material" ? { ...b, url: "", available: b.url ? "1" : "" } : b)) };
    // Chave pública do rastreamento (a mesma do snippet do site): liga o aviso de cookies na página.
    const { data: t } = await supabaseAdmin.from("tenants").select("site_form_key").eq("id", page.tenant_id).maybeSingle();
    const selectFields = await publicContactSelectFields(page.tenant_id, customFieldIds(raw.blocks));
    return { siteKey: (t?.site_form_key as string | null) ?? null, pageId: page.id, kind: page.kind, version: v?.version, content: content as { title: string; blocks: Record<string, string>[]; seo?: { description?: string } | null }, event, selectFields };
  });

export const trackPublic = createServerFn({ method: "POST" })
  .inputValidator((i: { pageId: string; kind: "visita" | "clique_whatsapp" | "clique_link"; visitor: string; ref?: string | null }) => {
    if (!/^[0-9a-f-]{36}$/i.test(i.pageId) || !/^[\w-]{6,64}$/.test(i.visitor)) throw new Error("inválido");
    return i;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: page } = await supabaseAdmin.from("pages").select("tenant_id").eq("id", data.pageId).maybeSingle();
    if (!page) return { ok: false };
    await supabaseAdmin.from("track_events").insert({ tenant_id: page.tenant_id, kind: data.kind, page_id: data.pageId, visitor: data.visitor, meta: { ref: (data.ref ?? "").slice(0, 40) } });
    return { ok: true };
  });

export const submitPublicForm = createServerFn({ method: "POST" })
  .inputValidator((i: { pageId: string; idempotencyKey: string; nome?: string; telefone?: string; email?: string; empresa?: string; custom?: Record<string, string[]>; ref?: string | null; visitor?: string; consent?: string | boolean; utm?: Record<string, unknown>; referrer?: string | null }) => {
    if (!/^[0-9a-f-]{36}$/i.test(i.pageId) || !/^[\w-]{8,64}$/.test(i.idempotencyKey)) throw new Error("Requisição inválida");
    if (!i.nome?.trim() || i.nome.length > 120) throw new Error("Informe seu nome");
    if (!normalizePhone(i.telefone) && !normalizeEmail(i.email)) throw new Error("Informe um telefone ou e-mail válido");
    return i;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: page } = await db.from("pages").select("id,tenant_id,kind,slug,published_version").eq("id", data.pageId).maybeSingle();
    if (!page?.published_version) throw new Error("Página indisponível");
    const tenantId = page.tenant_id;
    const { data: published } = await db.from("page_versions").select("content").eq("page_id", page.id).eq("version", page.published_version).single();
    const allowedIds = customFieldIds((published?.content as { blocks?: unknown[] } | null)?.blocks);
    const selectFields = await publicContactSelectFields(tenantId, allowedIds);
    const custom = data.custom ?? {};
    if (Object.keys(custom).some(id => !selectFields.some(f => f.id === id))) throw new Error("Campo do formulário inválido");
    for (const f of selectFields) {
      const values = Array.isArray(custom[f.id]) ? custom[f.id] : [];
      if (f.required && !values.length) throw new Error(`Preencha ${f.label}`);
      if ((!f.multiple && values.length > 1) || values.some(v => typeof v !== "string" || !f.options.some(o => o.internal_name === v))) throw new Error(`Opção inválida em ${f.label}`);
    }
    const { data: dup } = await db.from("form_submissions").select("id,contact_id").eq("tenant_id", tenantId).eq("idempotency_key", data.idempotencyKey).maybeSingle();
    let contactId = dup?.contact_id as string | undefined;
    if (!dup) {
      const phone = normalizePhone(data.telefone);
      const email = normalizeEmail(data.email);
      // vincula só por identidade confiável (telefone/e-mail), nunca por nome
      const vals = [phone, email].filter(Boolean) as string[];
      const { data: idn } = await db.from("contact_identities").select("contact_id").eq("tenant_id", tenantId).in("normalized_value", vals).limit(1);
      contactId = idn?.[0]?.contact_id;
      const utm = pickUtms(data.utm ?? {});
      const consentAt = data.consent === true || data.consent === "on" ? new Date().toISOString() : null;
      let refHost: string | null = null;
      try { refHost = data.referrer ? new URL(data.referrer).host.slice(0, 100) : null; } catch { refHost = null; }
      const source = `pagina:${page.slug}${data.ref ? `:${data.ref.slice(0, 40)}` : utm.utm_source ? `:${utm.utm_source}` : ""}`;
      if (!contactId) {
        const { data: c, error } = await db.from("contacts").insert({ tenant_id: tenantId, name: data.nome!.trim(), role: null, source_first: source, source_last: source }).select("id").single();
        if (error) throw new Error("Não foi possível registrar");
        contactId = c.id;
        if (phone) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "phone", normalized_value: phone });
        if (email) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "email", normalized_value: email });
      } else {
        await db.from("contacts").update({ source_last: source }).eq("id", contactId); // first-touch preservado
      }
      await savePublicContactSelectValues(tenantId, contactId!, custom, selectFields);
      const snapshot = Object.fromEntries(selectFields.filter(f => (custom[f.id] ?? []).length).map(f => [f.label, (custom[f.id] ?? []).map(v => f.options.find(o => o.internal_name === v)?.label ?? v).join(", ")]));
      const { error } = await db.from("form_submissions").insert({ tenant_id: tenantId, page_id: page.id, idempotency_key: data.idempotencyKey, contact_id: contactId, data: { nome: data.nome, empresa: data.empresa ?? null, consent: consentAt, fields: snapshot }, source: { ref: data.ref ?? null, visitor: data.visitor ?? null, utm, referrer: refHost } });
      if (error && error.code !== "23505") throw new Error("Não foi possível registrar");
    }
    let registration: string | null = null;
    if ((page.kind === "evento" || page.kind === "webinar") && contactId) {
      const { data: st, error } = await db.rpc("register_for_event", { _page: page.id, _contact: contactId });
      if (error) throw new Error("Inscrição indisponível");
      registration = st as string;
    }
    let materialUrl: string | null = null;
    if (page.kind === "material") {
      const { data: v } = await db.from("page_versions").select("content").eq("page_id", page.id).eq("version", page.published_version).maybeSingle();
      const blocks = ((v?.content as { blocks?: { type: string; url?: string }[] } | null)?.blocks ?? []);
      materialUrl = blocks.find((b) => b.type === "material" && b.url && /^https:\/\//i.test(b.url))?.url ?? null;
    }
    let platform: string | null = null;
    if (page.kind === "webinar" && registration === "confirmada") {
      const { data: ev } = await db.from("page_events").select("platform,location").eq("page_id", page.id).maybeSingle();
      platform = [ev?.platform, ev?.location].filter(Boolean).join(" · ") || null;
    }
    if (contactId && !dup) {
      const now = new Date().toISOString();
      if (data.consent === true || data.consent === "on") {
        // aceite explícito da caixa do formulário, com origem e data
        await db.from("contact_preferences").upsert(["email", "whatsapp"].map((channel) => ({ tenant_id: tenantId, contact_id: contactId!, channel, purpose: "marketing", status: "opt_in", source: `landing:${page.slug}`, evidence_at: now, updated_at: now })), { onConflict: "tenant_id,contact_id,channel,purpose" });
      }
      const purpose = page.kind === "material" ? "material_solicitado" : page.kind === "evento" || page.kind === "webinar" ? (registration === "confirmada" ? "inscricao_aprovada" : "inscricao_recebida") : null;
      if (purpose) {
        try {
          const { enqueueTransactional } = await import("./email.server");
          await enqueueTransactional({ tenantId, contactId, purpose, idempotencyKey: `form-${page.id}-${data.idempotencyKey}`, related: { page_id: page.id }, button: purpose === "material_solicitado" && materialUrl ? { label: "Baixar material", url: materialUrl } : undefined });
        } catch (e) { console.error("email transacional", (e as Error).message); }
      }
    }
    const outcome = { kind: page.kind, registration, materialUrl };
    return { ok: true, registration, materialUrl, platform, message: formSuccessMessage(outcome) };
  });

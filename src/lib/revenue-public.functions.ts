// Funções PÚBLICAS (sem login) das páginas /p, /bio e inscrições.
// Expõem só o conteúdo publicado; tenant é resolvido pelo slug no servidor.
import { createServerFn } from "@tanstack/react-start";
import { normalizeEmail, normalizePhone } from "./crm-core";

export const getPublishedPage = createServerFn({ method: "GET" })
  .inputValidator((i: { slug: string; kind: "landing" | "bio" | "evento" | "any" }) => {
    if (!/^[a-z0-9-]{2,60}$/.test(i.slug)) throw new Error("Página não encontrada");
    return i;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: page } = await supabaseAdmin.from("pages").select("id,tenant_id,kind,published_version").eq("slug", data.slug).maybeSingle();
    if (!page?.published_version || (data.kind !== "any" && data.kind === "bio" && page.kind !== "bio")) return null;
    const { data: v } = await supabaseAdmin.from("page_versions").select("content,version").eq("page_id", page.id).eq("version", page.published_version).single();
    let event: { starts_at: string; timezone: string; location: string | null; capacity: number; spotsLeft: number } | null = null;
    if (page.kind === "evento") {
      const { data: ev } = await supabaseAdmin.from("page_events").select("starts_at,timezone,location,capacity").eq("page_id", page.id).maybeSingle();
      if (ev) {
        const { count } = await supabaseAdmin.from("event_registrations").select("id", { count: "exact", head: true }).eq("page_id", page.id).in("status", ["confirmada", "pendente", "submetida", "compareceu"]);
        event = { ...ev, spotsLeft: Math.max(0, ev.capacity - (count ?? 0)) };
      }
    }
    return { pageId: page.id, kind: page.kind, version: v?.version, content: v?.content as { title: string; blocks: Record<string, string>[]; seo?: { description?: string } | null }, event };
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
  .inputValidator((i: { pageId: string; idempotencyKey: string; nome?: string; telefone?: string; email?: string; empresa?: string; ref?: string | null; visitor?: string }) => {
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
    const { data: dup } = await db.from("form_submissions").select("id,contact_id").eq("tenant_id", tenantId).eq("idempotency_key", data.idempotencyKey).maybeSingle();
    let contactId = dup?.contact_id as string | undefined;
    if (!dup) {
      const phone = normalizePhone(data.telefone);
      const email = normalizeEmail(data.email);
      // vincula só por identidade confiável (telefone/e-mail), nunca por nome
      const vals = [phone, email].filter(Boolean) as string[];
      const { data: idn } = await db.from("contact_identities").select("contact_id").eq("tenant_id", tenantId).in("normalized_value", vals).limit(1);
      contactId = idn?.[0]?.contact_id;
      const source = `pagina:${page.slug}${data.ref ? `:${data.ref.slice(0, 40)}` : ""}`;
      if (!contactId) {
        const { data: c, error } = await db.from("contacts").insert({ tenant_id: tenantId, name: data.nome!.trim(), role: null, source_first: source, source_last: source }).select("id").single();
        if (error) throw new Error("Não foi possível registrar");
        contactId = c.id;
        if (phone) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "phone", normalized_value: phone });
        if (email) await db.from("contact_identities").insert({ tenant_id: tenantId, contact_id: c.id, channel: "email", normalized_value: email });
      } else {
        await db.from("contacts").update({ source_last: source }).eq("id", contactId); // first-touch preservado
      }
      const { error } = await db.from("form_submissions").insert({ tenant_id: tenantId, page_id: page.id, idempotency_key: data.idempotencyKey, contact_id: contactId, data: { nome: data.nome, empresa: data.empresa ?? null }, source: { ref: data.ref ?? null, visitor: data.visitor ?? null } });
      if (error && error.code !== "23505") throw new Error("Não foi possível registrar");
    }
    let registration: string | null = null;
    if (page.kind === "evento" && contactId) {
      const { data: st, error } = await db.rpc("register_for_event", { _page: page.id, _contact: contactId });
      if (error) throw new Error("Inscrição indisponível");
      registration = st as string;
    }
    return { ok: true, registration };
  });

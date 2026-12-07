import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { idSchema } from "./ids";
import { LEARNING, OCC_FIELDS, cleanForumSettings, nextCodes, partnerPrefix, type ForumSettings } from "./forum-core";

// Fórum de Clientes: leitura pelo cliente do usuário (RLS) e escrita após conferir o papel.
// Vendedores não têm acesso (RLS restritiva nas tabelas forum_*).
type SB = import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>;
type Row<N extends "forum_occurrences" | "forum_evidence"> = import("@/integrations/supabase/types").Tables<N>;
const ctxSb = (c: unknown) => (c as { supabase: SB }).supabase;
const uid = (c: unknown) => (c as { userId: string }).userId;
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

async function staff(context: unknown, tenantId: string, manage = false) {
  const sb = ctxSb(context);
  const [{ data: ok }, { data: seller }] = await Promise.all([sb.rpc("is_tenant_member", { _tenant: tenantId }), sb.rpc("is_seller", { _tenant: tenantId })]);
  if (!ok || seller) throw new Error("Sem acesso ao Fórum de Clientes");
  if (manage) {
    const { data: m } = await sb.rpc("has_tenant_role", { _tenant: tenantId, _roles: ["admin", "gestor"] });
    if (!m) throw new Error("Somente administradores e gestores");
  }
  return sb;
}
const T = z.object({ tenantId: idSchema });
const OCC_KEYS = new Set<string>([...OCC_FIELDS.map((f) => f.key), "partner_id", "needs_review", "ai_notes"]);

async function pageAll<R>(q: (from: number, to: number) => PromiseLike<{ data: R[] | null; error: { message: string } | null }>) {
  const out: R[] = [];
  for (let from = 0; from < 30000; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** Tudo o que a tela precisa para abrir: parâmetros, parceiros, temas, últimas sessões e reports. */
export const forumBootstrap = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const [t, partners, themes, runs, reports, evCount, groups, role] = await Promise.all([
      sb.from("tenants").select("settings,timezone").eq("id", data.tenantId).single(),
      sb.from("forum_partners").select("*").eq("tenant_id", data.tenantId).order("name"),
      sb.from("forum_themes").select("*").eq("tenant_id", data.tenantId).order("name"),
      sb.from("forum_runs").select("*").eq("tenant_id", data.tenantId).order("created_at", { ascending: false }).limit(60),
      sb.from("forum_reports").select("id,title,period_start,period_end,created_at").eq("tenant_id", data.tenantId).order("created_at", { ascending: false }).limit(20),
      sb.from("forum_evidence").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenantId).neq("origin", LEARNING),
      sb.from("community_groups").select("chat_key,name,monitored").eq("tenant_id", data.tenantId).eq("category", "suporte"),
      sb.rpc("has_tenant_role", { _tenant: data.tenantId, _roles: ["admin", "gestor"] }),
    ]);
    for (const r of [partners, themes, runs, reports]) if (r.error) throw new Error(r.error.message);
    const [lo, le] = await Promise.all([
      sb.from("forum_occurrences").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenantId).eq("origin", LEARNING),
      sb.from("forum_evidence").select("id", { count: "exact", head: true }).eq("tenant_id", data.tenantId).eq("origin", LEARNING),
    ]);
    const { data: pending } = await sb.from("jobs").select("id,status,created_at").eq("tenant_id", data.tenantId).in("kind", ["forum_session", "forum_group"]).in("status", ["pendente", "executando"]).limit(1);
    return {
      settings: cleanForumSettings(t.data?.settings), timezone: t.data?.timezone || "America/Sao_Paulo",
      partners: partners.data ?? [], themes: themes.data ?? [], runs: runs.data ?? [], reports: reports.data ?? [],
      evidenceCount: evCount.count ?? 0, learning: { occurrences: lo.count ?? 0, evidence: le.count ?? 0 }, groups: groups.data ?? [], canManage: !!role.data, sessionQueued: !!pending?.length,
    };
  });

/** Base tratada completa (em páginas de 1000) para filtrar e ordenar na tela. */
export const forumOccurrences = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    return pageAll<Row<"forum_occurrences">>((from, to) => sb.from("forum_occurrences").select("*").eq("tenant_id", data.tenantId).neq("origin", LEARNING).order("code").range(from, to));
  });

export const forumOccurrenceEvidence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, code: z.string().min(1).max(40) }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const { data: rows, error } = await sb.from("forum_evidence").select("*").eq("tenant_id", data.tenantId).contains("occurrence_codes", [data.code]).neq("origin", LEARNING).order("sent_at").limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Cria (sem id) ou altera uma ocorrência. Pessoas podem editar qualquer campo; o ID é gerado pelo prefixo do parceiro. */
export const saveForumOccurrence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema.optional(), patch: z.record(z.string(), z.union([z.string().max(8000), z.number(), z.boolean(), z.null()])) }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data.patch)) if (OCC_KEYS.has(k) && k !== "code") patch[k] = typeof v === "string" ? v.trim() || null : v;
    if ("criticality" in patch) { const n = Number(patch.criticality); patch.criticality = Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; }
    if ("occurrence_type" in patch && patch.occurrence_type) patch.needs_review = false;
    if (patch.partner_id) {
      const { data: p } = await sb.from("forum_partners").select("name").eq("tenant_id", data.tenantId).eq("id", String(patch.partner_id)).single();
      if (!p) throw new Error("Parceiro não encontrado");
      patch.partner_name = p.name;
    }
    const stamp = { updated_at: new Date().toISOString(), updated_by: uid(context) };
    if (data.id) {
      const { data: row, error } = await sb.from("forum_occurrences").update({ ...patch, ...stamp } as never).eq("tenant_id", data.tenantId).eq("id", data.id).select("*").single();
      if (error) throw new Error(error.message);
      return row;
    }
    if (!patch.partner_id) throw new Error("Escolha o parceiro");
    if (!patch.description) throw new Error("Descreva o problema");
    const { data: partner } = await sb.from("forum_partners").select("id,name,code_prefix").eq("id", String(patch.partner_id)).single();
    const prefix = partner?.code_prefix || partnerPrefix(partner?.name ?? "PAR");
    if (!partner?.code_prefix) await sb.from("forum_partners").update({ code_prefix: prefix }).eq("id", String(patch.partner_id));
    const { data: codes } = await sb.from("forum_occurrences").select("code").eq("tenant_id", data.tenantId).like("code", `${prefix}-%`);
    const [code] = nextCodes(prefix, (codes ?? []).map((c) => c.code), 1);
    const { data: row, error } = await sb.from("forum_occurrences").insert({ tenant_id: data.tenantId, code, origin: "manual", human_validation: "Pendente", first_report_at: new Date().toISOString(), ...patch, ...stamp } as never).select("*").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteForumOccurrence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId, true);
    const { error } = await sb.from("forum_occurrences").delete().eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Evidências paginadas (100 por página), com busca no trecho e filtro por parceiro/ocorrência. */
export const forumEvidence = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, q: z.string().max(200).default(""), partnerId: idSchema.nullish(), page: z.number().int().min(0).max(1000).default(0), unlinked: z.boolean().default(false) }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    let q = sb.from("forum_evidence").select("*", { count: "exact" }).eq("tenant_id", data.tenantId).neq("origin", LEARNING);
    if (data.partnerId) q = q.eq("partner_id", data.partnerId);
    if (data.unlinked) q = q.filter("occurrence_codes", "eq", "{}");
    const term = data.q.trim().replace(/[%,()]/g, " ");
    if (term) q = /^[A-Z]{2,6}-\d+$/i.test(term) ? q.contains("occurrence_codes", [term.toUpperCase()]) : q.or(`excerpt.ilike.%${term}%,author.ilike.%${term}%,code.ilike.%${term}%`);
    const { data: rows, count, error } = await q.order("sent_at", { ascending: false, nullsFirst: false }).range(data.page * 100, data.page * 100 + 99);
    if (error) throw new Error(error.message);
    return { rows: rows ?? [], total: count ?? 0 };
  });

export const saveForumEvidenceLinks = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema, codes: z.array(z.string().max(40)).max(20), triage: z.string().max(200).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const { error } = await sb.from("forum_evidence").update({ occurrence_codes: [...new Set(data.codes.map((c) => c.trim().toUpperCase()).filter(Boolean))], ...(data.triage ? { triage_status: data.triage } : {}) }).eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const partnerIn = z.object({ name: z.string().trim().min(1).max(120), model: z.string().max(60).nullish(), status: z.string().max(60).nullish(), setup_started_on: z.string().max(10).nullish(), note: z.string().max(1000).nullish(), code_prefix: z.string().trim().max(6).nullish(), chat_keys: z.array(z.string().max(120)).max(10).optional() });
export const saveForumPartner = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema.optional(), partner: partnerIn }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const row = { ...data.partner, code_prefix: data.partner.code_prefix?.toUpperCase() || null, setup_started_on: data.partner.setup_started_on || null, updated_at: new Date().toISOString() };
    const r = data.id
      ? await sb.from("forum_partners").update(row).eq("tenant_id", data.tenantId).eq("id", data.id).select("*").single()
      : await sb.from("forum_partners").insert({ ...row, tenant_id: data.tenantId }).select("*").single();
    if (r.error) throw new Error(r.error.code === "23505" ? "Já existe um parceiro com esse nome" : r.error.message);
    if (data.id) await sb.from("forum_occurrences").update({ partner_name: data.partner.name }).eq("tenant_id", data.tenantId).eq("partner_id", data.id);
    return r.data;
  });

const themeIn = z.object({ name: z.string().trim().min(1).max(160), description: z.string().max(2000).nullish(), relevance_type: z.string().max(120).nullish(), impact_category: z.string().max(120).nullish(), impact: z.number().int().min(1).max(5).nullish(), probability: z.number().int().min(1).max(5).nullish(), status: z.string().max(120).nullish(), owner: z.string().max(120).nullish(), next_step: z.string().max(1000).nullish(), updated_on: z.string().max(10).nullish(), source: z.string().max(500).nullish(), notes: z.string().max(2000).nullish() });
export const saveForumTheme = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema.optional(), theme: themeIn }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const row = { ...data.theme, updated_on: data.theme.updated_on || new Date().toISOString().slice(0, 10), updated_at: new Date().toISOString() };
    const r = data.id
      ? await sb.from("forum_themes").update(row).eq("tenant_id", data.tenantId).eq("id", data.id).select("*").single()
      : await sb.from("forum_themes").insert({ ...row, tenant_id: data.tenantId }).select("*").single();
    if (r.error) throw new Error(r.error.code === "23505" ? "Já existe um tema com esse nome" : r.error.message);
    return r.data;
  });

export const deleteForumTheme = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId, true);
    const { error } = await sb.from("forum_themes").delete().eq("tenant_id", data.tenantId).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Parâmetros (listas, matriz, horário da sessão). Grava só a chave forum das configurações. */
export const saveForumSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, forum: z.record(z.string(), z.unknown()) }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId, true);
    const db = await admin();
    const clean: ForumSettings = cleanForumSettings({ forum: data.forum });
    const { data: t } = await db.from("tenants").select("settings").eq("id", data.tenantId).single();
    const settings = { ...((t?.settings as Record<string, unknown>) ?? {}), forum: clean };
    const { error } = await db.from("tenants").update({ settings: settings as never }).eq("id", data.tenantId);
    if (error) throw new Error(error.message);
    return clean;
  });

/** Importação da planilha modelo em lotes (até 300 linhas por chamada). Reimportar atualiza pelo ID. */
const rowsSchema = z.array(z.record(z.string(), z.unknown())).max(300);
export const importForum = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, kind: z.enum(["partners", "occurrences", "evidence", "themes"]), rows: rowsSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId, true);
    const tenant_id = data.tenantId;
    const { data: ps } = await sb.from("forum_partners").select("id,name,code_prefix").eq("tenant_id", tenant_id);
    const partners = new Map((ps ?? []).map((p) => [p.name.toLowerCase(), p]));
    const ensurePartner = async (name: string, extra: Record<string, unknown> = {}) => {
      const k = name.trim().toLowerCase();
      if (!k) return null;
      const hit = partners.get(k);
      if (hit) return hit;
      const { data: p, error } = await sb.from("forum_partners").insert({ tenant_id, name: name.trim(), ...extra }).select("id,name,code_prefix").single();
      if (error) throw new Error(error.message);
      partners.set(k, p);
      return p;
    };
    if (data.kind === "partners") {
      let n = 0;
      for (const r of data.rows) {
        const name = String(r.name ?? "").trim();
        if (!name) continue;
        const extra = { model: (r.model as string) || null, status: (r.status as string) || null, setup_started_on: (r.setup_started_on as string)?.slice(0, 10) || null, note: (r.note as string) || null };
        const hit = partners.get(name.toLowerCase());
        if (hit) await sb.from("forum_partners").update({ ...extra, updated_at: new Date().toISOString() }).eq("id", hit.id);
        else await ensurePartner(name, extra);
        n++;
      }
      return { imported: n };
    }
    if (data.kind === "occurrences") {
      const rows: Record<string, unknown>[] = [];
      for (const r of data.rows) {
        const rec = { ...(r.record as Record<string, unknown>) };
        const pn = String((r.partner as { name?: string } | null)?.name ?? rec.partner_name ?? "");
        const p = await ensurePartner(pn, { model: (r.partner as { model?: string })?.model ?? null, status: (r.partner as { status?: string })?.status ?? null });
        const prefix = String(rec.code ?? "").split("-")[0];
        if (p && !p.code_prefix && /^[A-Z0-9]{2,6}$/.test(prefix)) { await sb.from("forum_partners").update({ code_prefix: prefix }).eq("id", p.id); p.code_prefix = prefix; }
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rec)) if (OCC_KEYS.has(k)) clean[k] = v;
        rows.push({ ...clean, code: rec.code, tenant_id, partner_id: p?.id ?? null, partner_name: p?.name ?? pn ?? null, origin: LEARNING, updated_at: new Date().toISOString() });
      }
      // códigos que já são ocorrências novas (Gabi/equipe) nunca são sobrescritos pelo aprendizado
      const { data: taken } = await sb.from("forum_occurrences").select("code").eq("tenant_id", tenant_id).neq("origin", LEARNING).in("code", rows.map((r) => String(r.code)));
      const busy = new Set((taken ?? []).map((t) => t.code));
      const learn = rows.filter((r) => !busy.has(String(r.code)));
      if (learn.length) {
        const { error } = await sb.from("forum_occurrences").upsert(learn as never, { onConflict: "tenant_id,code" });
        if (error) throw new Error(error.message);
      }
      return { imported: learn.length };
    }
    if (data.kind === "evidence") {
      const rows = data.rows.map((r) => ({
        tenant_id, code: String(r.code), occurrence_codes: Array.isArray(r.occurrence_codes) ? (r.occurrence_codes as string[]) : [], sent_at: (r.sent_at as string) || null,
        author: (r.author as string) || null, role: (r.role as string) || null, excerpt: (r.excerpt as string) || null, line_ref: (r.line_ref as string) || null,
        source: (r.source as string) || null, triage_status: (r.triage_status as string) || null, origin: LEARNING,
        partner_id: r.partner ? partners.get(String(r.partner).toLowerCase())?.id ?? null : null,
      })).filter((r) => r.code);
      const { data: taken } = await sb.from("forum_evidence").select("code").eq("tenant_id", tenant_id).neq("origin", LEARNING).in("code", rows.map((r) => r.code));
      const busy = new Set((taken ?? []).map((t) => t.code));
      const learn = rows.filter((r) => !busy.has(r.code));
      if (learn.length) {
        const { error } = await sb.from("forum_evidence").upsert(learn as never, { onConflict: "tenant_id,code" });
        if (error) throw new Error(error.message);
      }
      return { imported: learn.length };
    }
    const rows = data.rows.map((r) => themeIn.safeParse(r)).filter((x) => x.success).map((x) => ({ ...x.data!, tenant_id, updated_at: new Date().toISOString() }));
    let n = 0;
    for (const r of rows) {
      const { data: hit } = await sb.from("forum_themes").select("id").eq("tenant_id", tenant_id).ilike("name", r.name).maybeSingle();
      const res = hit ? await sb.from("forum_themes").update(r).eq("id", hit.id) : await sb.from("forum_themes").insert(r);
      if (!res.error) n++;
    }
    return { imported: n };
  });

/** Apaga o aprendizado importado (ocorrências e evidências da planilha). Não toca no que a Gabi e a equipe registraram. */
export const clearForumLearning = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId, true);
    const a = await sb.from("forum_evidence").delete().eq("tenant_id", data.tenantId).eq("origin", LEARNING);
    const b = await sb.from("forum_occurrences").delete().eq("tenant_id", data.tenantId).eq("origin", LEARNING);
    if (a.error || b.error) throw new Error((a.error ?? b.error)!.message);
    return { ok: true };
  });

/** Pede a sessão da Gabi agora (vai para a fila; o worker roda em até 1 minuto). */
export const runForumNow = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId, true);
    const db = await admin();
    const { enqueueForumGroups } = await import("./forum.server");
    const groups = await enqueueForumGroups(db, data.tenantId, `forum:manual:${Date.now()}`, "manual");
    if (!groups) throw new Error("Nenhum grupo de suporte monitorado");
    return { queued: true, groups };
  });

export const generateForumReport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, start: z.string().max(10).nullish(), end: z.string().max(10).nullish() }).parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId);
    const { buildForumReport } = await import("./forum.server");
    return buildForumReport(data.tenantId, uid(context), { start: data.start || null, end: data.end || null });
  });

export const getForumReport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tenantId: idSchema, id: idSchema }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const { data: r, error } = await sb.from("forum_reports").select("*").eq("tenant_id", data.tenantId).eq("id", data.id).single();
    if (error) throw new Error(error.message);
    return r;
  });

export const reclassifyForumIncidents = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    await staff(context, data.tenantId);
    const { reclassifyIncidents } = await import("./forum.server");
    return reclassifyIncidents(data.tenantId, uid(context));
  });

/** Dados para o Excel: todas as abas de uma vez. */
export const forumExportData = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => T.parse(i))
  .handler(async ({ data, context }) => {
    const sb = await staff(context, data.tenantId);
    const [t, partners, themes, report, runs] = await Promise.all([
      sb.from("tenants").select("name,settings").eq("id", data.tenantId).single(),
      sb.from("forum_partners").select("*").eq("tenant_id", data.tenantId).order("name"),
      sb.from("forum_themes").select("*").eq("tenant_id", data.tenantId).order("name"),
      sb.from("forum_reports").select("*").eq("tenant_id", data.tenantId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      sb.from("forum_runs").select("*").eq("tenant_id", data.tenantId).order("created_at", { ascending: false }).limit(500),
    ]);
    const occurrences = await pageAll<Row<"forum_occurrences">>((from, to) => sb.from("forum_occurrences").select("*").eq("tenant_id", data.tenantId).neq("origin", LEARNING).order("code").range(from, to));
    const evidence = await pageAll<Row<"forum_evidence">>((from, to) => sb.from("forum_evidence").select("*").eq("tenant_id", data.tenantId).neq("origin", LEARNING).order("sent_at").range(from, to));
    return { company: t.data?.name ?? "", settings: cleanForumSettings(t.data?.settings), partners: partners.data ?? [], themes: themes.data ?? [], report: report.data ?? null, runs: runs.data ?? [], occurrences, evidence };
  });

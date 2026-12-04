import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { CaseRow, ProcessField, ProcessKind, ProcessStage } from "./process-core";

export type Definition = {
  id: string;
  tenant_id: string;
  kind: ProcessKind;
  label: string;
  stages: ProcessStage[];
  version: number;
};
type DocumentRow = {
  id: string;
  case_id: string;
  field_id: string;
  name: string;
  mime: string;
  size: number;
  storage_path: string;
  created_at: string;
  created_by: string;
};
type EventRow = {
  id: string;
  description: string;
  kind: string;
  data: Record<string, Json>;
  actor_id: string;
  created_at: string;
};
type TaskRow = {
  id: string;
  title: string;
  done: boolean;
  due_at: string | null;
  required_stages: string[];
};
type NoteRow = { id: string; body: string; created_at: string; author_id: string };
type GrantRow = { user_id: string; can_edit: boolean; can_decide: boolean };
// Typed additive schema. Regenerate Supabase types after applying migration 0019.
type T<R> = { Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] };
type ProcessDB = {
  public: {
    Tables: {
      process_definitions: T<Definition>;
      process_fields: T<ProcessField & { tenant_id: string; definition_id: string }>;
      select_field_options: T<{ id: string; tenant_id: string; process_field_id: string | null; internal_name: string; label: string; position: number; in_forms: boolean; archived: boolean }>;
      process_cases: T<CaseRow & { tenant_id: string }>;
      process_documents: T<DocumentRow & { tenant_id: string }>;
      process_events: T<
        EventRow & { tenant_id: string; definition_id: string; case_id: string | null }
      >;
      process_grants: T<GrantRow & { tenant_id: string; definition_id: string }>;
      process_case_links:T<{tenant_id:string;source_id:string;target_id:string;created_by:string;created_at:string}>;
      tasks: T<TaskRow & { tenant_id: string; process_case_id: string }>;
      notes: T<NoteRow & { tenant_id: string; process_case_id: string }>;
    };
    Views: Record<string, never>;
    Functions: {
      operations_manage:{Args:{_tenant:string;_action:string;_input:Json};Returns:Json};
      process_command: {
        Args: { _tenant: string; _definition: string; _action: string; _input: Json };
        Returns: Json;
      };
      process_access: {
        Args: { _tenant: string; _definition: string; _mode: string };
        Returns: boolean;
      };
      process_case_access: {
        Args: { _tenant: string; _case: string; _mode: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
type DB = SupabaseClient<Database>;
const pdb = (sb: DB) => sb as unknown as SupabaseClient<ProcessDB>;
const id = (v: unknown) => {
  if (
    typeof v !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
  )
    throw new Error("Identificador inválido");
  return v;
};
const text = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};
export const manageOperations=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:{tenantId:string;action:string;input:Record<string,Json>})=>({...i,tenantId:id(i.tenantId)}))
 .handler(async({data,context})=>{await access(context.supabase,data.tenantId);const r=await pdb(context.supabase).rpc('operations_manage',{_tenant:data.tenantId,_action:data.action,_input:data.input});check(r.error);return r.data;});
export const linkedProcessCases=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:{tenantId:string;caseId:string;q?:string})=>({tenantId:id(i.tenantId),caseId:id(i.caseId),q:text(i.q).replace(/[%_,()]/g,'')}))
 .handler(async({data,context})=>{const db=pdb(context.supabase);await access(context.supabase,data.tenantId);const own=await db.from('process_cases').select('definition_id').eq('tenant_id',data.tenantId).eq('id',data.caseId).single();check(own.error);await access(context.supabase,data.tenantId,own.data!.definition_id);
 const r=await db.from('process_case_links').select('*').eq('tenant_id',data.tenantId).or(`source_id.eq.${data.caseId},target_id.eq.${data.caseId}`);check(r.error);const ids=(r.data??[]).map(x=>x.source_id===data.caseId?x.target_id:x.source_id);
 const linked=ids.length?await db.from('process_cases').select('*').eq('tenant_id',data.tenantId).in('id',ids):{data:[],error:null};check(linked.error);
 const candidates=data.q.length>=2?await db.from('process_cases').select('*').eq('tenant_id',data.tenantId).neq('id',data.caseId).ilike('title',`%${data.q}%`).order('title').limit(20):{data:[],error:null};check(candidates.error);
 return {linked:linked.data??[],candidates:(candidates.data??[]).filter(x=>!ids.includes(x.id))};});
async function access(sb: DB, t: string, definition?: string, mode = "read") {
  const [m, s] = await Promise.all([
    sb.rpc("is_tenant_member", { _tenant: t }),
    sb.rpc("is_seller", { _tenant: t }),
  ]);
  if (m.error || s.error || !m.data || s.data)
    throw new Error("Sem acesso aos processos desta empresa");
  if (definition) {
    const r = await pdb(sb).rpc("process_access", {
      _tenant: t,
      _definition: definition,
      _mode: mode,
    });
    if (r.error || !r.data) throw new Error("Sem permissão para este processo");
  }
}
export const getProcesses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string }) => ({ tenantId: id(i.tenantId) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await access(sb, data.tenantId);
    const db = pdb(sb);
    const [defs, fields, options, grants, member] = await Promise.all([
      db.from("process_definitions").select("*").eq("tenant_id", data.tenantId),
      db
        .from("process_fields")
        .select("*")
        .eq("tenant_id", data.tenantId)
        .order("position")
        .order("id"),
      db.from("select_field_options").select("process_field_id,internal_name,label,in_forms,archived").eq("tenant_id", data.tenantId).not("process_field_id", "is", null),
      db.from("process_grants").select("*").eq("tenant_id", data.tenantId),
      sb
        .from("memberships")
        .select("user_id,role")
        .eq("tenant_id", data.tenantId)
        .eq("status", "active"),
    ]);
    for (const r of [defs, fields, options, grants, member]) check(r.error);
    const ids = (member.data ?? []).map((m) => m.user_id);
    const people = ids.length
      ? await sb.from("profiles").select("id,display_name,email").in("id", ids)
      : { data: [], error: null };
    check(people.error);
    const memberships = member.data ?? [];
    const own = memberships.find((m) => m.user_id === context.userId);
    const manage = own?.role === "admin" || own?.role === "gestor";
    return {
      definitions: defs.data ?? [],
      fields: (fields.data ?? []).map(f => {
        const choices = (options.data ?? []).filter(o => o.process_field_id === f.id);
        return { ...f, option_labels: Object.fromEntries(choices.map(o => [o.internal_name, o.label])), form_options: choices.length ? f.options.filter(value => choices.some(o => o.internal_name === value && !o.archived)) : f.options };
      }),
      grants: grants.data ?? [],
      manage,
      actor: context.userId,
      members: memberships.map((m) => ({
        id: m.user_id,
        role: m.role,
        name:
          people.data?.find((p) => p.id === m.user_id)?.display_name ||
          people.data?.find((p) => p.id === m.user_id)?.email ||
          m.user_id.slice(0, 8),
      })),
    };
  });
export const listProcessCases = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: {
      tenantId: string;
      definitionId?: string;
      dealId?: string;
      companyId?: string;
      contactId?: string;
      stage?: string;
      owner?: string;
      q?: string;
      status?: string;
      page?: number;
    }) => ({
      tenantId: id(i.tenantId),
      definitionId: i.definitionId ? id(i.definitionId) : null,
      dealId: i.dealId ? id(i.dealId) : null,
      companyId: i.companyId ? id(i.companyId) : null,
      contactId: i.contactId ? id(i.contactId) : null,
      stage: text(i.stage),
      owner: i.owner ? id(i.owner) : null,
      q: text(i.q).replace(/[%_,()]/g, ""),
      status: text(i.status),
      page: Math.max(0, Math.trunc(Number(i.page) || 0)),
    }),
  )
  .handler(async ({ data: f, context }) => {
    const sb = context.supabase;
    await access(sb, f.tenantId, f.definitionId ?? undefined);
    let q = pdb(sb)
      .from("process_cases")
      .select("*", { count: "exact" })
      .eq("tenant_id", f.tenantId);
    if (f.definitionId) q = q.eq("definition_id", f.definitionId);
    if (f.dealId) q = q.eq("deal_id", f.dealId);
    if (f.companyId) {
      const related = await sb.from("deals").select("id").eq("tenant_id", f.tenantId).eq("company_id", f.companyId);
      check(related.error);
      const dealIds = (related.data ?? []).map((d) => d.id);
      q = dealIds.length
        ? q.or(`company_id.eq.${f.companyId},deal_id.in.(${dealIds.join(",")})`)
        : q.eq("company_id", f.companyId);
    }
    if (f.contactId) {
      const related = await sb.from("deals").select("id").eq("tenant_id", f.tenantId).eq("primary_contact_id", f.contactId);
      check(related.error);
      const dealIds = (related.data ?? []).map((d) => d.id);
      q = dealIds.length
        ? q.or(`contact_id.eq.${f.contactId},deal_id.in.(${dealIds.join(",")})`)
        : q.eq("contact_id", f.contactId);
    }
    if (f.stage) q = q.eq("stage_key", f.stage);
    if (f.owner) q = q.eq("owner_id", f.owner);
    if (f.status) q = q.eq("status", f.status);
    if (f.q) q = q.ilike("title", `%${f.q}%`);
    const r = await q
      .order("updated_at", { ascending: false })
      .order("id")
      .range(f.page * 25, f.page * 25 + 24);
    check(r.error);
    // Nome da empresa e da oportunidade para o cartão do kanban (mesmo visual do CRM).
    const rows = r.data ?? [];
    const coIds = [...new Set(rows.map((x) => x.company_id).filter(Boolean))] as string[];
    const dealIds = [...new Set(rows.map((x) => x.deal_id).filter(Boolean))] as string[];
    const [co, dl] = await Promise.all([
      coIds.length ? sb.from("companies").select("id,name").eq("tenant_id", f.tenantId).in("id", coIds) : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
      dealIds.length ? sb.from("deals").select("id,title").eq("tenant_id", f.tenantId).in("id", dealIds) : Promise.resolve({ data: [] as { id: string; title: string }[], error: null }),
    ]);
    check(co.error); check(dl.error);
    const coName = new Map((co.data ?? []).map((x) => [x.id, x.name]));
    const dealTitle = new Map((dl.data ?? []).map((x) => [x.id, x.title]));
    return {
      rows: rows.map((x) => ({ ...x, company_name: x.company_id ? coName.get(x.company_id) ?? null : null, deal_title: x.deal_id ? dealTitle.get(x.deal_id) ?? null : null })),
      total: r.count ?? 0, page: f.page, pageSize: 25,
    };
  });

// CRM remains the source of truth. Entries become cases only after required intake fields are filled.
export const complianceIntake=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:{tenantId:string;definitionId:string;page?:number})=>({tenantId:id(i.tenantId),definitionId:id(i.definitionId),page:Math.max(0,Math.trunc(i.page??0))}))
 .handler(async({data,context})=>{
  const sb=context.supabase;await access(sb,data.tenantId,data.definitionId);
  const def=await pdb(sb).from('process_definitions').select('kind').eq('tenant_id',data.tenantId).eq('id',data.definitionId).single();check(def.error);
  if(def.data?.kind!=='compliance')return {rows:[],hasMore:false};
  const stages=await sb.from('stages').select('id').eq('tenant_id',data.tenantId).ilike('name','compliance');check(stages.error);
  const ids=(stages.data??[]).map(s=>s.id);if(!ids.length)return {rows:[],hasMore:false};
  const r=await sb.from('deals').select('id,title,company_id,primary_contact_id,owner_name,company:companies(name),contact:contacts!deals_tenant_id_primary_contact_id_fkey(name)').eq('tenant_id',data.tenantId).eq('status','aberto').in('stage_id',ids).order('updated_at',{ascending:false}).order('id').range(data.page*25,data.page*25+25);check(r.error);
  const deals=(r.data??[]).slice(0,25);
  const cases=deals.length?await pdb(sb).from('process_cases').select('deal_id').eq('tenant_id',data.tenantId).eq('definition_id',data.definitionId).in('deal_id',deals.map(d=>d.id)):{data:[],error:null};check(cases.error);
  const linked=new Set((cases.data??[]).map(c=>c.deal_id));
  return {rows:deals.filter(d=>!linked.has(d.id)),hasMore:(r.data?.length??0)>25};
 });
export const getProcessCase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string; historyPage?: number }) => ({
    tenantId: id(i.tenantId),
    id: id(i.id),
    historyPage: Math.max(0, Math.trunc(i.historyPage ?? 0)),
  }))
  .handler(async ({ data: f, context }) => {
    const sb = context.supabase;
    await access(sb, f.tenantId);
    const db = pdb(sb);
    const row = await db
      .from("process_cases")
      .select("*")
      .eq("tenant_id", f.tenantId)
      .eq("id", f.id)
      .single();
    check(row.error);
    if (!row.data) throw new Error("Caso não encontrado");
    await access(sb, f.tenantId, row.data.definition_id);
    const [tasks, notes, documents, events, company, contact, deal] = await Promise.all([
      db
        .from("tasks")
        .select("*")
        .eq("tenant_id", f.tenantId)
        .eq("process_case_id", f.id)
        .order("due_at", { nullsFirst: false })
        .limit(500),
      db
        .from("notes")
        .select("*")
        .eq("tenant_id", f.tenantId)
        .eq("process_case_id", f.id)
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("process_documents")
        .select("*")
        .eq("tenant_id", f.tenantId)
        .eq("case_id", f.id)
        .order("created_at", { ascending: false })
        .limit(500),
      db
        .from("process_events")
        .select("*", { count: "exact" })
        .eq("tenant_id", f.tenantId)
        .eq("case_id", f.id)
        .order("created_at", { ascending: false })
        .order("id")
        .range(f.historyPage * 25, f.historyPage * 25 + 24),
      row.data.company_id
        ? sb
            .from("companies")
            .select("id,name")
            .eq("tenant_id", f.tenantId)
            .eq("id", row.data.company_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      row.data.contact_id
        ? sb
            .from("contacts")
            .select("id,name")
            .eq("tenant_id", f.tenantId)
            .eq("id", row.data.contact_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      row.data.deal_id
        ? sb
            .from("deals")
            .select("id,title")
            .eq("tenant_id", f.tenantId)
            .eq("id", row.data.deal_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    for (const r of [tasks, notes, documents, events, company, contact, deal]) check(r.error);
    return {
      row: row.data,
      tasks: tasks.data ?? [],
      notes: notes.data ?? [],
      documents: documents.data ?? [],
      events: events.data ?? [],
      eventCount: events.count ?? 0,
      company: company.data,
      contact: contact.data,
      deal: deal.data,
    };
  });
export const processCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: {
      tenantId: string;
      definitionId: string;
      action: string;
      input: Record<string, unknown>;
    }) => ({
      tenantId: id(i.tenantId),
      definitionId: id(i.definitionId),
      action: text(i.action),
      input: i.input,
    }),
  )
  .handler(async ({ data: f, context }) => {
    await access(
      context.supabase,
      f.tenantId,
      f.definitionId,
      ["field", "stages", "grant"].includes(f.action) ? "configure" : "edit",
    );
    const r = await pdb(context.supabase).rpc("process_command", {
      _tenant: f.tenantId,
      _definition: f.definitionId,
      _action: f.action,
      _input: f.input as Json,
    });
    check(r.error);
    return r.data;
  });
export const processLookup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; q: string }) => ({
    tenantId: id(i.tenantId),
    q: text(i.q).replace(/[%_,()]/g, ""),
  }))
  .handler(async ({ data: f, context }) => {
    const sb = context.supabase;
    await access(sb, f.tenantId);
    if (f.q.length < 2) return { companies: [], contacts: [], deals: [] };
    const [companies, contacts, deals] = await Promise.all([
      sb
        .from("companies")
        .select("id,name")
        .eq("tenant_id", f.tenantId)
        .ilike("name", `%${f.q}%`)
        .order("name")
        .limit(20),
      sb
        .from("contacts")
        .select("id,name,company_id")
        .eq("tenant_id", f.tenantId)
        .ilike("name", `%${f.q}%`)
        .order("name")
        .limit(20),
      sb
        .from("deals")
        .select("id,title,company_id,primary_contact_id")
        .eq("tenant_id", f.tenantId)
        .ilike("title", `%${f.q}%`)
        .order("title")
        .limit(20),
    ]);
    for (const r of [companies, contacts, deals]) check(r.error);
    return {
      companies: companies.data ?? [],
      contacts: contacts.data ?? [],
      deals: deals.data ?? [],
    };
  });
export const uploadProcessDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: FormData) => input)
  .handler(async ({ data, context }) => {
    const tenantId = id(data.get("tenantId")),
      caseId = id(data.get("caseId")),
      definitionId = id(data.get("definitionId")),
      fieldId = id(data.get("fieldId"));
    await access(context.supabase, tenantId, definitionId, "edit");
    const c = await pdb(context.supabase)
      .from("process_cases")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("definition_id", definitionId)
      .eq("id", caseId)
      .single();
    check(c.error);
    if (!c.data || c.data.status !== "open") throw new Error("Caso não disponível para anexos");
    const file = data.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 10485760)
      throw new Error("Anexe um arquivo de até 10 MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = file.name.split(".").pop()?.toLowerCase();
    const types: Record<string, string> = {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const mime = types[ext ?? ""];
    const head = String.fromCharCode(...bytes.slice(0, 8));
    const valid =
      ext === "pdf"
        ? head.startsWith("%PDF-")
        : ext === "png"
          ? bytes[0] === 137 && head.slice(1, 4) === "PNG"
          : ext === "jpg" || ext === "jpeg"
            ? bytes[0] === 255 && bytes[1] === 216
            : ext === "docx"
              ? head.startsWith("PK")
              : false;
    if (!mime || !valid) throw new Error("Formato permitido: PDF, PNG, JPG ou DOCX");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${tenantId}/${caseId}/${crypto.randomUUID()}.${ext}`;
    const up = await supabaseAdmin.storage
      .from("process-documents")
      .upload(path, bytes, { contentType: mime, upsert: false });
    check(up.error);
    const r = await pdb(context.supabase).rpc("process_command", {
      _tenant: tenantId,
      _definition: definitionId,
      _action: "document",
      _input: {
        id: caseId,
        field_id: fieldId,
        name: file.name.slice(0, 200),
        mime,
        size: file.size,
        storage_path: path,
      },
    });
    if (r.error) {
      await supabaseAdmin.storage.from("process-documents").remove([path]);
      check(r.error);
    }
    return { ok: true };
  });
export const openProcessDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { tenantId: string; id: string }) => ({
    tenantId: id(i.tenantId),
    id: id(i.id),
  }))
  .handler(async ({ data: f, context }) => {
    await access(context.supabase, f.tenantId);
    const r = await pdb(context.supabase)
      .from("process_documents")
      .select("*")
      .eq("tenant_id", f.tenantId)
      .eq("id", f.id)
      .single();
    check(r.error);
    if (!r.data) throw new Error("Documento não encontrado");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const signed = await supabaseAdmin.storage
      .from("process-documents")
      .createSignedUrl(r.data.storage_path, 60, { download: r.data.name });
    check(signed.error);
    return { url: signed.data!.signedUrl };
  });

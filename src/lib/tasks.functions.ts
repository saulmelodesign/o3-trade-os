import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { idSchema } from "./ids";

// Tarefas do CRM (sem processo de Operações): lista central, criação/edição completa e associações.
// Tarefas de casos de Operações continuam pelo process_command e ficam fora daqui.
type DB = SupabaseClient<Database>;
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optId = (v: unknown) => (v === undefined || v === null || v === "" ? null : idSchema.parse(v));

async function member(sb: DB, tenantId: string) {
  const [m, s] = await Promise.all([sb.rpc("is_tenant_member", { _tenant: tenantId }), sb.rpc("is_seller", { _tenant: tenantId })]);
  if (m.error || !m.data) throw new Error("Sem acesso a esta empresa");
  if (s.data) throw new Error("Tarefas não estão disponíveis para o perfil vendedor");
}

const SELECT =
  "id,title,due_at,done,assignee_id,contact_id,deal_id,created_at,contact:contacts(id,name),deal:deals(id,title,stage:stages(name))";

export const listTasks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    assignee: i.assignee === "all" ? "all" : i.assignee === "me" || !i.assignee ? "me" : idSchema.parse(i.assignee),
    q: str(i.q, 100).replace(/[%_,()]/g, ""),
    done: i.done === true,
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await member(sb, data.tenantId);
    let q = sb.from("tasks").select(SELECT).eq("tenant_id", data.tenantId).is("process_case_id", null).eq("done", data.done);
    if (data.assignee !== "all") q = q.eq("assignee_id", data.assignee === "me" ? context.userId : data.assignee);
    if (data.q) q = q.ilike("title", `%${data.q}%`);
    q = data.done ? q.order("created_at", { ascending: false }).limit(200) : q.order("due_at", { ascending: true, nullsFirst: false }).limit(1000);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { rows: rows ?? [], userId: context.userId };
  });

/** Cria ou edita uma tarefa: título, prazo, responsável e associação com lead e/ou oportunidade. */
export const saveTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    id: optId(i.id),
    title: str(i.title),
    dueAt: i.dueAt === null || i.dueAt === "" || i.dueAt === undefined ? null : str(i.dueAt, 40),
    assigneeId: optId(i.assigneeId),
    contactId: optId(i.contactId),
    dealId: optId(i.dealId),
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await member(sb, data.tenantId);
    if (!data.title) throw new Error("Descreva a tarefa");
    if (data.dueAt && Number.isNaN(Date.parse(data.dueAt))) throw new Error("Prazo inválido");
    const assignee = data.assigneeId ?? context.userId;
    const m = await sb.from("memberships").select("user_id").eq("tenant_id", data.tenantId).eq("user_id", assignee).eq("status", "active").maybeSingle();
    if (m.error || !m.data) throw new Error("Escolha um responsável ativo desta empresa");
    let contactId = data.contactId;
    if (data.dealId) {
      const d = await sb.from("deals").select("id,primary_contact_id").eq("tenant_id", data.tenantId).eq("id", data.dealId).maybeSingle();
      if (d.error || !d.data) throw new Error("Oportunidade não encontrada nesta empresa");
      contactId ??= d.data.primary_contact_id;
    }
    if (contactId) {
      const c = await sb.from("contacts").select("id").eq("tenant_id", data.tenantId).eq("id", contactId).maybeSingle();
      if (c.error || !c.data) throw new Error("Lead não encontrado nesta empresa");
    }
    const row = { title: data.title, due_at: data.dueAt, assignee_id: assignee, contact_id: contactId, deal_id: data.dealId };
    if (data.id) {
      const r = await sb.from("tasks").update(row).eq("tenant_id", data.tenantId).eq("id", data.id).is("process_case_id", null).select("id").maybeSingle();
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw new Error("Tarefa não encontrada");
      return { id: r.data.id };
    }
    const r = await sb.from("tasks").insert({ tenant_id: data.tenantId, ...row }).select("id").single();
    if (r.error) throw new Error(r.error.message);
    await sb.from("activities").insert({ tenant_id: data.tenantId, contact_id: contactId, deal_id: data.dealId, kind: "task", description: `Tarefa criada: ${data.title}`, actor_id: context.userId });
    return { id: r.data.id };
  });

export const deleteTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), id: idSchema.parse(i.id) }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await member(sb, data.tenantId);
    const r = await sb.from("tasks").delete().eq("tenant_id", data.tenantId).eq("id", data.id).is("process_case_id", null).select("id");
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) throw new Error("Só administradores e gestores excluem tarefas. Marque como concluída.");
    return { ok: true };
  });

/** Busca de leads e oportunidades para associar à tarefa. */
export const taskLookup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({ tenantId: idSchema.parse(i.tenantId), q: str(i.q, 80).replace(/[%_,()]/g, "") }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await member(sb, data.tenantId);
    if (data.q.length < 2) return { contacts: [], deals: [] };
    const [c, d] = await Promise.all([
      sb.from("contacts").select("id,name,company:companies(name)").eq("tenant_id", data.tenantId).is("archived_at", null).ilike("name", `%${data.q}%`).order("name").limit(8),
      sb.from("deals").select("id,title,primary_contact_id,contact:contacts!deals_tenant_id_primary_contact_id_fkey(id,name)").eq("tenant_id", data.tenantId).ilike("title", `%${data.q}%`).order("updated_at", { ascending: false }).limit(8),
    ]);
    if (c.error) throw new Error(c.error.message);
    if (d.error) throw new Error(d.error.message);
    return { contacts: c.data ?? [], deals: d.data ?? [] };
  });

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { idSchema } from "./ids";

// Linha do tempo do registro (aba Atividades, estilo HubSpot): junta observações, tarefas,
// e-mails, conversas de WhatsApp, reuniões, formulários, mudanças de etapa e demais atividades.

export type TimelineKind = "note" | "task" | "email" | "whatsapp" | "meeting" | "form" | "stage" | "activity";
export type TimelineItem = { id: string; kind: TimelineKind; at: string; title: string; body?: string | null; meta?: string | null; link?: { to: string; id?: string } | null };

export const getRecordTimeline = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Record<string, unknown>) => ({
    tenantId: idSchema.parse(i.tenantId),
    entity: i.entity === "deal" ? "deal" : i.entity === "company" ? "company" : "contact",
    recordId: idSchema.parse(i.recordId),
  }))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const [m, s] = await Promise.all([sb.rpc("is_tenant_member", { _tenant: data.tenantId }), sb.rpc("is_seller", { _tenant: data.tenantId })]);
    if (m.error || !m.data || s.data) throw new Error("Sem acesso ao CRM desta empresa");
    const t = data.tenantId;
    let contactIds: string[] = [];
    let dealIds: string[] = [];
    if (data.entity === "contact") {
      contactIds = [data.recordId];
      const d = await sb.from("deal_contacts").select("deal_id").eq("tenant_id", t).eq("contact_id", data.recordId);
      dealIds = (d.data ?? []).map((x) => x.deal_id);
    } else if (data.entity === "deal") {
      dealIds = [data.recordId];
      const c = await sb.from("deal_contacts").select("contact_id").eq("tenant_id", t).eq("deal_id", data.recordId);
      contactIds = (c.data ?? []).map((x) => x.contact_id);
    } else {
      const [c, d] = await Promise.all([
        sb.from("contacts").select("id").eq("tenant_id", t).eq("company_id", data.recordId).limit(200),
        sb.from("deals").select("id").eq("tenant_id", t).eq("company_id", data.recordId).limit(200),
      ]);
      contactIds = (c.data ?? []).map((x) => x.id);
      dealIds = (d.data ?? []).map((x) => x.id);
    }
    const none = ["00000000-0000-0000-0000-000000000000"];
    const cIds = contactIds.length ? contactIds : none;
    const dIds = dealIds.length ? dealIds : none;
    // No negócio, só o que é dele: anotações/tarefas do negócio e as mensagens/e-mails dos contatos ligados.
    const own = data.entity === "deal";
    const or = (col: "contact_id" | "deal_id") => (own ? `deal_id.in.(${dIds.join(",")})` : `${col}.in.(${cIds.join(",")}),deal_id.in.(${dIds.join(",")})`);
    const [notes, tasks, emails, convs, meets, forms, acts, stages] = await Promise.all([
      sb.from("notes").select("id,body,created_at,author_id").eq("tenant_id", t).is("process_case_id", null).or(data.entity === "company" ? `${or("contact_id")},company_id.eq.${data.recordId}` : or("contact_id")).order("created_at", { ascending: false }).limit(100),
      sb.from("tasks").select("id,title,due_at,done,created_at").eq("tenant_id", t).is("process_case_id", null).or(or("contact_id")).order("created_at", { ascending: false }).limit(100),
      sb.from("email_recipients").select("id,subject,status,email,created_at,opened_at,clicked_at,kind").eq("tenant_id", t).in("contact_id", cIds).not("status", "in", "(rascunho,cancelado)").order("created_at", { ascending: false }).limit(100),
      sb.from("conversations").select("id,title,last_message_at,last_preview,is_group,created_at").eq("tenant_id", t).in("contact_id", cIds).eq("is_group", false).order("last_message_at", { ascending: false }).limit(20),
      sb.from("appointments").select("id,title,starts_at,status,attendance,created_at").eq("tenant_id", t).or(`contact_id.in.(${cIds.join(",")}),deal_id.in.(${dIds.join(",")})`).order("starts_at", { ascending: false }).limit(50),
      own ? Promise.resolve({ data: [] as { id: string; created_at: string; data: unknown; origin: string | null }[], error: null }) : sb.from("form_submissions").select("id,created_at,data,origin").eq("tenant_id", t).in("contact_id", cIds).order("created_at", { ascending: false }).limit(50),
      sb.from("activities").select("id,kind,description,occurred_at").eq("tenant_id", t).or(or("contact_id")).order("occurred_at", { ascending: false }).limit(150),
      sb.from("deal_stage_history").select("id,deal_id,changed_at,from_stage_id,to_stage_id").eq("tenant_id", t).in("deal_id", dIds).order("changed_at", { ascending: false }).limit(100),
    ]);
    const stageIds = [...new Set((stages.data ?? []).flatMap((h) => [h.from_stage_id, h.to_stage_id]).filter((x): x is string => !!x))];
    const names = stageIds.length ? await sb.from("stages").select("id,name").eq("tenant_id", t).in("id", stageIds) : { data: [] as { id: string; name: string }[] };
    const stageName = (id: string | null) => names.data?.find((x) => x.id === id)?.name;
    const items: TimelineItem[] = [];
    for (const n of notes.data ?? []) items.push({ id: `n:${n.id}`, kind: "note", at: n.created_at, title: "Observação", body: n.body });
    for (const k of tasks.data ?? []) items.push({ id: `t:${k.id}`, kind: "task", at: k.created_at, title: k.title, meta: k.done ? "Concluída" : k.due_at ? `Prazo ${new Date(k.due_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "Aberta" });
    for (const e of emails.data ?? []) items.push({ id: `e:${e.id}`, kind: "email", at: e.created_at, title: e.subject ?? "E-mail", meta: [e.kind === "marketing" ? "E-mail de marketing" : "E-mail", `para ${e.email}`, e.clicked_at ? "Clicado" : e.opened_at ? "Aberto" : ({ entregue: "Entregue", aceito: "Enviado", devolvido: "Devolvido", falhou: "Falhou", bloqueado: "Bloqueado", suprimido: "Não enviado (descadastro)" } as Record<string, string>)[e.status] ?? e.status].filter(Boolean).join(" · ") });
    for (const c of convs.data ?? []) items.push({ id: `w:${c.id}`, kind: "whatsapp", at: c.last_message_at ?? c.created_at, title: "Conversa no WhatsApp", body: c.last_preview, link: { to: "/conversas", id: c.id } });
    for (const a of meets.data ?? []) items.push({ id: `m:${a.id}`, kind: "meeting", at: a.starts_at, title: a.title ?? "Reunião", meta: [({ agendado: "Agendada", agendada: "Agendada", confirmado: "Confirmada", cancelado: "Cancelada", cancelada: "Cancelada", realizado: "Realizada", realizada: "Realizada" } as Record<string, string>)[a.status] ?? a.status, a.attendance === "no_show" ? "No-show" : null].filter(Boolean).join(" · ") });
    for (const f of forms.data ?? []) { const d = (f.data ?? {}) as { form?: string | null }; items.push({ id: `f:${f.id}`, kind: "form", at: f.created_at, title: "Envio de formulário", body: d.form ?? (f.origin === "site" ? "Formulário do site" : "Página interna") }); }
    for (const a of acts.data ?? []) if (a.kind !== "task") items.push({ id: `a:${a.id}`, kind: "activity", at: a.occurred_at, title: a.description ?? a.kind });
    for (const h of stages.data ?? []) {
      const to = stageName(h.to_stage_id), from = stageName(h.from_stage_id);
      items.push({ id: `s:${h.id}`, kind: "stage", at: h.changed_at, title: from ? `Etapa alterada: ${from} → ${to}` : `Negócio criado em ${to}`, link: data.entity === "deal" ? null : { to: "/crm/oportunidades/$id", id: h.deal_id } });
    }
    items.sort((a, b) => b.at.localeCompare(a.at));
    return { items };
  });

import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Briefcase, CalendarDays, CheckSquare, ChevronLeft, Mail, MessageCircle, StickyNote } from "lucide-react";
import { getDeal, updateDeal } from "@/lib/crm.functions";
import { initialRevenue } from "@/lib/crm-display";
import { OPT } from "@/lib/crm-properties-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { formatBRL } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { ProcessLinks } from "@/components/revenue/process-links";
import { TasksBox } from "@/components/revenue/notes-tasks";
import { TaskDialog, useOwners } from "@/components/revenue/task-editor";
import { ActivityTimeline, AssociationCard, AssociationItem, Card, PropertyCards, RecordHeader, RecordShell, type NativeValue } from "@/components/revenue/record-page";
import { EmailSheet, MeetingDialog, NoteComposer } from "@/components/revenue/record-actions";
import { useDealStageGate } from "@/components/revenue/deal-stage-gate";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/oportunidades/$id")({
  head: () => ({ meta: [{ title: "Negócio — Azify Revenue" }, { name: "description", content: "Registro do negócio." }] }),
  component: DealPage,
});

type Primary = { id: string; name: string; role: string | null; score: number; identities: { channel: string; normalized_value: string }[] } | null;
const fmtDate = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("pt-BR") : "--");
const withCurrent = (opts: readonly string[], cur: string | null) => [...(cur && !opts.includes(cur) ? [cur] : []), ...opts].map((o) => ({ value: o, label: o }));

function DealPage() {
  const { id } = Route.useParams();
  const tenant = useActiveTenant();
  const fn = useServerFn(getDeal);
  const upd = useServerFn(updateDeal);
  const qc = useQueryClient();
  const owners = useOwners();
  const stageGate = useDealStageGate();
  const q = useQuery({ queryKey: ["deal", tenant.id, id], queryFn: () => fn({ data: { tenantId: tenant.id, id } }) });
  const [tab, setTab] = useState<"overview" | "activities">("overview");
  const [actTab, setActTab] = useState("all");
  const [note, setNote] = useState(false);
  const [email, setEmail] = useState(false);
  const [task, setTask] = useState(false);
  const [meeting, setMeeting] = useState(false);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>;
  const d = q.data;
  if (!d) return <div className="p-6"><ErrorState message="Negócio não encontrado nesta empresa." /></div>;
  const company = d.company as { id: string; name: string; domain: string | null; segment: string | null } | null;
  const primary = d.primary as Primary;
  const stage = d.stage as { id: string; name: string } | null;
  const extra = d as unknown as { hubspot_id?: string | null };
  const primaryMail = primary?.identities.find((i) => i.channel === "email")?.normalized_value ?? "";
  const ownerOpts = (owners.data ?? []).map((o) => ({ value: o.id, label: o.name }));
  const contacts = d.contacts.flatMap((x) => { const c = x.contact as { id: string; name: string; role: string | null } | null; return c ? [{ ...c, primary: x.is_primary }] : []; });

  async function refresh() { await Promise.all([qc.invalidateQueries({ queryKey: ["deal", tenant.id, id] }), qc.invalidateQueries({ queryKey: ["record-properties"] }), qc.invalidateQueries({ queryKey: ["record-timeline"] })]); }
  async function changeStage(stageId: string) {
    const target = d!.stages.find((s) => s.id === stageId);
    if (!target || target.id === stage?.id) return;
    try { if (await stageGate.request({ id: d!.id, title: d!.title, loss_reason: d!.loss_reason }, target, refresh)) toast.success(`Movido para ${target.name}`); }
    catch (e) { toast.error((e as Error).message); }
  }
  const native: Record<string, NativeValue> = {
    title: { value: d.title },
    stage_id: { value: stage?.id ?? "", display: stage?.name ?? "--", options: d.stages.map((s) => ({ value: s.id, label: s.name })) },
    mrr_amount: { value: d.mrr_amount == null ? "" : String(d.mrr_amount), display: d.mrr_amount == null ? "--" : formatBRL(d.mrr_amount) },
    setup_amount: { value: d.setup_amount == null ? "" : String(d.setup_amount), display: d.setup_amount == null ? "--" : formatBRL(d.setup_amount) },
    expected_close_at: { value: d.expected_close_at ?? "", display: fmtDate(d.expected_close_at) },
    owner_id: { value: d.owner_id ?? "", display: ownerOpts.find((o) => o.value === d.owner_id)?.label ?? d.owner_name ?? "Nenhum proprietário", options: ownerOpts },
    source: { value: d.source ?? "", options: withCurrent(OPT.origem, d.source) },
    loss_reason: { value: d.loss_reason ?? "", options: withCurrent(OPT.motivoPerdido, d.loss_reason) },
    hubspot_id: { value: extra.hubspot_id ?? "" },
    created_at: { value: d.created_at, display: new Date(d.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) },
  };
  async function onSaveNative(key: string, value: string) {
    if (key === "stage_id") return changeStage(value);
    const map: Record<string, string> = { title: "title", mrr_amount: "mrr", setup_amount: "setup", expected_close_at: "expectedCloseAt", owner_id: "ownerId", source: "source", loss_reason: "lossReason" };
    if (!map[key]) throw new Error("Campo não editável");
    const parsed = ["mrr_amount", "setup_amount"].includes(key) && value ? String(Number(value.replace(/\./g, "").replace(",", "."))) : value;
    await upd({ data: { tenantId: tenant.id, id, [map[key]]: parsed } });
    toast.success("Propriedade atualizada");
    await refresh();
  }
  const openActivities = (t: string) => { setTab("activities"); setActTab(t); };
  const taskCtx = { deal: { id: d.id, name: d.title }, contact: primary ? { id: primary.id, name: primary.name } : null, contacts: contacts.map((c) => ({ id: c.id, name: c.name })) };
  return (
    <>
      <RecordShell
        left={<>
          <RecordHeader
            back={<Link to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} className="inline-flex items-center gap-1 font-medium hover:text-primary"><ChevronLeft className="h-4 w-4" />Negócios</Link>}
            title={d.title}
            icon={<Briefcase className="h-5 w-5" />}
            extra={<div className="mt-2 space-y-1 text-sm">
              <p>Valor: <span className="font-medium">{d.mrr_amount == null ? "--" : formatBRL(d.mrr_amount)}</span></p>
              <p>Data de fechamento: <span className="font-medium">{fmtDate(d.expected_close_at)}</span></p>
              <label className="flex items-center gap-2">Etapa:
                <select aria-label="Etapa do negócio" value={stage?.id ?? ""} onChange={(e) => void changeStage(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm font-medium">
                  {d.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>}
            quick={[
              { key: "note", label: "Obs.", icon: StickyNote, onClick: () => { setNote(true); openActivities("note"); } },
              { key: "email", label: "E-mail", icon: Mail, onClick: () => setEmail(true), disabled: !primaryMail },
              { key: "wa", label: "WhatsApp", icon: MessageCircle, onClick: () => { window.location.href = "/conversas"; }, disabled: !primary },
              { key: "task", label: "Tarefa", icon: CheckSquare, onClick: () => setTask(true) },
              { key: "meet", label: "Reunião", icon: CalendarDays, onClick: () => setMeeting(true), disabled: !primary },
            ]}
          />
          <PropertyCards entity="deal" recordId={d.id} native={native} onSaveNative={onSaveNative} stageDates />
        </>}
        center={<>
          <div className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card text-sm shadow-sm">
            {([["overview", "Visão geral"], ["activities", "Atividades"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={cn("py-3", tab === k ? "bg-background font-semibold shadow-[inset_0_-2px_0_hsl(var(--primary))]" : "bg-muted/50 text-muted-foreground hover:text-foreground")}>{l}</button>)}
          </div>
          {tab === "overview" ? (
            <div className="space-y-4">
              <ProcessLinks dealId={id} />
              <Card title="Destaques dos dados">
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Data de criação</dt><dd className="mt-1 text-sm">{native.created_at.display}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Etapa do negócio</dt><dd className="mt-1 text-sm">{stage?.name ?? "--"} <span className="text-muted-foreground">({({ aberto: "aberto", ganho: "ganho", perdido: "perdido" } as Record<string, string>)[d.status] ?? d.status})</span></dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Proprietário</dt><dd className="mt-1 text-sm">{native.owner_id.display}</dd></div>
                </dl>
              </Card>
              <Card title="Valores">
                <div className="grid gap-3 sm:grid-cols-3">{([["Setup · pagamento único", d.setup_amount], ["Valor · mensal (MRR)", d.mrr_amount], ["Receita inicial · setup + 1 mês", initialRevenue(d)]] as const).map(([label, value]) => <div key={label} className="rounded-lg bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold text-primary">{formatBRL(value)}</p></div>)}</div>
              </Card>
              <Card title="Tarefas"><TasksBox tasks={d.tasks} context={taskCtx} /></Card>
              <Card title="Atividades recentes"><ActivityTimeline entity="deal" recordId={d.id} tab="all" onTab={() => setTab("activities")} /></Card>
            </div>
          ) : (
            <section className="rounded-lg border bg-card p-4 shadow-sm">
              <ActivityTimeline entity="deal" recordId={d.id} tab={actTab} onTab={setActTab} composer={note ? <NoteComposer target={{ dealId: d.id, contactId: primary?.id }} onDone={() => setNote(false)} /> : <button type="button" onClick={() => setNote(true)} className="mb-4 w-full rounded-lg border border-dashed p-3 text-left text-sm text-muted-foreground hover:border-primary">Criar observação…</button>} />
            </section>
          )}
        </>}
        right={<>
          <AssociationCard title="Contatos" count={contacts.length} empty="Nenhum contato associado.">
            {contacts.map((c) => <AssociationItem key={c.id} to="/crm/leads/$id" id={c.id} title={c.name} lines={[c.role, c.primary ? "Contato principal" : null]} />)}
          </AssociationCard>
          <AssociationCard title="Empresas" count={company ? 1 : 0} empty="Nenhuma empresa associada.">
            {company && <AssociationItem to="/crm/empresa/$id" id={company.id} title={company.name} lines={[company.domain, company.segment]} />}
          </AssociationCard>
        </>}
      />
      {primary && <EmailSheet contactId={primary.id} open={email} onOpenChange={setEmail} />}
      <TaskDialog open={task} onOpenChange={setTask} context={taskCtx} />
      <MeetingDialog contactId={primary?.id} dealId={d.id} open={meeting} onOpenChange={setMeeting} />
      {stageGate.dialog}
    </>
  );
}

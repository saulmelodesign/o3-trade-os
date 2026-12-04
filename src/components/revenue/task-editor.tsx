import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Briefcase, CalendarClock, MoreHorizontal, Pencil, Trash2, User, X } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { crmOwners } from "@/lib/company.functions";
import { toggleTask } from "@/lib/crm.functions";
import { deleteTask, saveTask, taskLookup } from "@/lib/tasks.functions";
import { dueFromForm, dueToForm, formatDue, taskBucket } from "@/lib/tasks-core";
import { TASK_TEMPLATES, taskTemplateDate } from "@/lib/task-templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type TaskItem = {
  id: string;
  title: string;
  due_at: string | null;
  done: boolean;
  assignee_id?: string | null;
  contact_id?: string | null;
  deal_id?: string | null;
  created_at?: string;
  contact?: { id: string; name: string } | null;
  deal?: { id: string; title: string } | null;
};
type Ref = { id: string; name: string };
/** Opções de associação já conhecidas pela tela (ex.: oportunidades do lead, contatos da oportunidade). */
export type TaskContext = { contact?: Ref | null; deal?: Ref | null; contacts?: Ref[]; deals?: Ref[] };

const selectClass = "h-9 w-full rounded-lg border bg-background px-2 text-sm";

export function useOwners() {
  const t = useActiveTenant();
  const fn = useServerFn(crmOwners);
  return useQuery({ queryKey: ["crm-owners", t.id], queryFn: () => fn({ data: { tenantId: t.id } }), staleTime: 60_000 });
}

export function TaskDialog({
  open,
  onOpenChange,
  task,
  context,
  templateId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task?: TaskItem | null;
  context?: TaskContext;
  templateId?: string | null;
}) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveTask);
  const qc = useQueryClient();
  const owners = useOwners();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(() => init(task, context, templateId));
  useEffect(() => {
    if (open) setForm(init(task, context, templateId));
    // reabre limpo a cada abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, templateId]);
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? "Editar tarefa" : "Nova tarefa"}</DialogTitle>
        </DialogHeader>
        <form
          id="task-form"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await save({
                data: {
                  tenantId: tenant.id,
                  id: task?.id,
                  title: form.title,
                  dueAt: dueFromForm(form.date, form.time),
                  assigneeId: form.assignee || null,
                  contactId: form.contact?.id ?? null,
                  dealId: form.deal?.id ?? null,
                },
              });
              toast.success(task ? "Tarefa atualizada" : "Tarefa criada");
              await qc.invalidateQueries();
              onOpenChange(false);
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {!task && <label className="grid gap-1 text-sm">
            <span className="font-medium">Modelo de tarefa</span>
            <select className={selectClass} value={form.templateId} onChange={(e) => {
              const template = TASK_TEMPLATES.find((t) => t.id === e.target.value);
              set({ templateId: e.target.value, ...(template ? { title: template.title, date: taskTemplateDate(template.dueDays), time: "" } : {}) });
            }}>
              <option value="">Criar do zero</option>
              {[...new Set(TASK_TEMPLATES.map((t) => t.group))].map((group) => <optgroup key={group} label={group}>
                {TASK_TEMPLATES.filter((t) => t.group === group).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </optgroup>)}
            </select>
            <span className="text-xs text-muted-foreground">O modelo preenche título e prazo sugerido. Você pode alterar ambos antes de salvar.</span>
          </label>}
          <div className="grid gap-1">
            <Label htmlFor="t-title">Tarefa *</Label>
            <Input id="t-title" required autoFocus maxLength={300} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Ex.: Ligar para confirmar a proposta" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="t-date">Data</Label>
              <Input id="t-date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="t-time">Hora</Label>
              <Input id="t-time" type="time" value={form.time} disabled={!form.date} onChange={(e) => set({ time: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickDates().map((d) => (
              <button key={d.label} type="button" onClick={() => set({ date: d.date })} className={cn("rounded-full border px-2.5 py-1 text-xs hover:border-primary", form.date === d.date && "border-primary bg-primary/10 text-primary")}>
                {d.label}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">Responsável *</span>
            <select className={selectClass} value={form.assignee} onChange={(e) => set({ assignee: e.target.value })} disabled={owners.isLoading}>
              <option value="">Eu</option>
              {owners.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <AssociationPicker label="Oportunidade" kind="deal" value={form.deal} options={context?.deals} onChange={(deal) => set({ deal })} />
          <AssociationPicker label="Lead / contato" kind="contact" value={form.contact} options={context?.contacts} onChange={(contact) => set({ contact })} />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" form="task-form" disabled={busy || !form.title.trim()}>{busy ? "Salvando…" : "Salvar tarefa"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function init(task: TaskItem | null | undefined, ctx?: TaskContext, templateId?: string | null) {
  const due = dueToForm(task?.due_at ?? null);
  const template = !task ? TASK_TEMPLATES.find((t) => t.id === templateId) : undefined;
  return {
    templateId: template?.id ?? "",
    title: task?.title ?? template?.title ?? "",
    date: template ? taskTemplateDate(template.dueDays) : due.date,
    time: due.time,
    assignee: task?.assignee_id ?? "",
    contact: task ? (task.contact ? { id: task.contact.id, name: task.contact.name } : null) : ctx?.contact ?? null,
    deal: task ? (task.deal ? { id: task.deal.id, name: task.deal.title } : null) : ctx?.deal ?? null,
  };
}

function quickDates() {
  const day = (n: number) => {
    const d = new Date(Date.now() + n * 86400000);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
  };
  return [
    { label: "Hoje", date: day(0) },
    { label: "Amanhã", date: day(1) },
    { label: "Em 3 dias", date: day(3) },
    { label: "Em 1 semana", date: day(7) },
  ];
}

function AssociationPicker({ label, kind, value, options, onChange }: { label: string; kind: "deal" | "contact"; value: Ref | null; options?: Ref[]; onChange: (r: Ref | null) => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(taskLookup);
  const [q, setQ] = useState("");
  const look = useQuery({ queryKey: ["task-lookup", tenant.id, q], queryFn: () => fn({ data: { tenantId: tenant.id, q } }), enabled: q.trim().length >= 2, staleTime: 30_000 });
  const found: Ref[] = kind === "deal" ? (look.data?.deals ?? []).map((d) => ({ id: d.id, name: d.title })) : (look.data?.contacts ?? []).map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {value ? (
        <div className="flex h-9 items-center justify-between rounded-lg border bg-muted/40 px-2">
          <span className="truncate">{value.name}</span>
          <button type="button" aria-label={`Remover ${label}`} onClick={() => onChange(null)} className="rounded p-1 hover:bg-muted"><X className="h-3.5 w-3.5" /></button>
        </div>
      ) : (
        <>
          {!!options?.length && (
            <div className="flex flex-wrap gap-1.5">
              {options.map((o) => <button key={o.id} type="button" onClick={() => onChange(o)} className="rounded-full border px-2.5 py-1 text-xs hover:border-primary">{o.name}</button>)}
            </div>
          )}
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${kind === "deal" ? "oportunidade" : "lead"}…`} aria-label={`Buscar ${label}`} />
          {q.trim().length >= 2 && (
            <div className="max-h-40 overflow-auto rounded-lg border">
              {look.isLoading ? <p className="p-2 text-xs text-muted-foreground">Buscando…</p> : !found.length ? <p className="p-2 text-xs text-muted-foreground">Nada encontrado</p> : found.map((r) => (
                <button key={r.id} type="button" onClick={() => { onChange(r); setQ(""); }} className="block w-full truncate px-2 py-1.5 text-left text-sm hover:bg-muted">{r.name}</button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const DUE_TONE = { atrasadas: "text-destructive font-medium", hoje: "text-warning font-medium", proximas: "text-muted-foreground", sem_prazo: "text-muted-foreground", concluidas: "text-muted-foreground" } as const;

export function TaskRow({ task, context, showLinks = true, ownerName }: { task: TaskItem; context?: TaskContext; showLinks?: boolean; ownerName?: string }) {
  const tenant = useActiveTenant();
  const toggle = useServerFn(toggleTask);
  const del = useServerFn(deleteTask);
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [done, setDone] = useState(task.done);
  useEffect(() => setDone(task.done), [task.done]);
  const bucket = taskBucket({ done, due_at: task.due_at }, new Date());
  return (
    <li className="group flex items-start gap-3 rounded-lg border bg-card px-3 py-2.5 text-sm">
      <Checkbox
        className="mt-0.5"
        checked={done}
        aria-label={`Concluir ${task.title}`}
        onCheckedChange={async (v) => {
          const next = v === true;
          setDone(next);
          try { await toggle({ data: { tenantId: tenant.id, id: task.id, done: next } }); await qc.invalidateQueries(); }
          catch (e) { setDone(!next); toast.error((e as Error).message); }
        }}
      />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => setEdit(true)} className={cn("text-left font-medium hover:text-primary", done && "text-muted-foreground line-through")}>{task.title}</button>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className={cn("inline-flex items-center gap-1", DUE_TONE[bucket])}><CalendarClock className="h-3.5 w-3.5" />{task.due_at ? `${bucket === "atrasadas" ? "Atrasada · " : ""}${formatDue(task.due_at)}` : "Sem prazo"}</span>
          {ownerName && <span className="inline-flex items-center gap-1 text-muted-foreground"><User className="h-3.5 w-3.5" />{ownerName}</span>}
          {showLinks && task.deal && <Link to="/crm/oportunidades/$id" params={{ id: task.deal.id }} className="inline-flex items-center gap-1 text-primary hover:underline"><Briefcase className="h-3.5 w-3.5" />{task.deal.title}</Link>}
          {showLinks && task.contact && <Link to="/crm/leads/$id" params={{ id: task.contact.id }} className="inline-flex items-center gap-1 text-primary hover:underline"><User className="h-3.5 w-3.5" />{task.contact.name}</Link>}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Ações da tarefa" className="rounded p-1 text-muted-foreground opacity-60 hover:bg-muted group-hover:opacity-100"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setEdit(true)}><Pencil className="mr-2 h-4 w-4" />Editar</DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            onClick={async () => {
              if (!window.confirm(`Excluir a tarefa "${task.title}"?`)) return;
              try { await del({ data: { tenantId: tenant.id, id: task.id } }); toast.success("Tarefa excluída"); await qc.invalidateQueries(); }
              catch (e) { toast.error((e as Error).message); }
            }}
          ><Trash2 className="mr-2 h-4 w-4" />Excluir</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <TaskDialog open={edit} onOpenChange={setEdit} task={task} context={context} />
    </li>
  );
}

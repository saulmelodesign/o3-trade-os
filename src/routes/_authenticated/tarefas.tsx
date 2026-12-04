import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Search as SearchIcon, LibraryBig } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { listTasks } from "@/lib/tasks.functions";
import { TASK_BUCKETS, sortTasks, taskBucket, type TaskBucket } from "@/lib/tasks-core";
import { TASK_TEMPLATES } from "@/lib/task-templates";
import { Page, PageHeading } from "@/components/revenue/page";
import { EmptyState, ErrorState, LoadingState } from "@/components/revenue/states";
import { TaskDialog, TaskRow, useOwners, type TaskItem } from "@/components/revenue/task-editor";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type View = TaskBucket | "abertas";
export const Route = createFileRoute("/_authenticated/tarefas")({
  validateSearch: (s: Record<string, unknown>): { view?: View; resp?: string } => ({
    view: ["abertas", ...TASK_BUCKETS.map((b) => b.key)].includes(String(s.view)) ? (s.view as View) : undefined,
    resp: typeof s.resp === "string" ? s.resp : undefined,
  }),
  head: () => ({ meta: [{ title: "Tarefas — Azify Revenue" }] }),
  component: Tasks,
});

function Tasks() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const view: View = search.view ?? "abertas";
  const resp = search.resp ?? "me";
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const owners = useOwners();
  const fn = useServerFn(listTasks);
  const q = useQuery({
    queryKey: ["tasks", tenant.id, resp, view === "concluidas", term],
    queryFn: () => fn({ data: { tenantId: tenant.id, assignee: resp, done: view === "concluidas", q: term } }),
  });
  const now = new Date();
  const rows = (q.data?.rows ?? []) as unknown as (TaskItem & { created_at: string })[];
  const counts = Object.fromEntries(TASK_BUCKETS.map((b) => [b.key, 0])) as Record<TaskBucket, number>;
  for (const t of rows) counts[taskBucket(t, now)]++;
  const visible = sortTasks(view === "abertas" || view === "concluidas" ? rows : rows.filter((t) => taskBucket(t, now) === view));
  const name = (id?: string | null) => owners.data?.find((o) => o.id === id)?.name;
  const groups = view === "abertas" ? TASK_BUCKETS.filter((b) => b.key !== "concluidas").map((b) => ({ ...b, rows: visible.filter((t) => taskBucket(t, now) === b.key) })).filter((g) => g.rows.length) : [{ key: view, label: "", rows: visible }];
  const tabs: { key: View; label: string; n?: number; tone?: string }[] = [
    { key: "abertas", label: "Todas abertas", n: rows.length && view !== "concluidas" ? rows.length : undefined },
    { key: "atrasadas", label: "Atrasadas", n: view !== "concluidas" ? counts.atrasadas : undefined, tone: "text-destructive" },
    { key: "hoje", label: "Hoje", n: view !== "concluidas" ? counts.hoje : undefined },
    { key: "proximas", label: "Próximas", n: view !== "concluidas" ? counts.proximas : undefined },
    { key: "sem_prazo", label: "Sem prazo", n: view !== "concluidas" ? counts.sem_prazo : undefined },
    { key: "concluidas", label: "Concluídas" },
  ];
  return (
    <Page>
      <PageHeading title="Tarefas" actions={<>
        <Button variant="outline" onClick={() => setShowTemplates((v) => !v)}><LibraryBig className="h-4 w-4" />Modelos do HubSpot</Button>
        <Button onClick={() => { setTemplateId(null); setOpen(true); }}><Plus className="h-4 w-4" />Nova tarefa</Button>
      </>} />
      {showTemplates && <section className="mb-5 rounded-xl border bg-card p-4" aria-label="Modelos de tarefa">
        <h2 className="font-semibold">Modelos de tarefa da Azify</h2>
        <p className="mb-3 text-xs text-muted-foreground">Baseados nos títulos recorrentes do HubSpot. Escolha um modelo e ajuste o prazo, o responsável e o vínculo antes de criar a tarefa.</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {TASK_TEMPLATES.map((template) => <button key={template.id} type="button" onClick={() => { setTemplateId(template.id); setOpen(true); }} className="rounded-lg border p-3 text-left text-sm hover:border-primary hover:bg-accent/40">
            <span className="block text-[11px] text-muted-foreground">{template.group}</span>
            <span className="font-medium">{template.title}</span>
          </button>)}
        </div>
      </section>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-3 sm:w-64">
          <SearchIcon className="h-4 w-4 text-muted-foreground" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar tarefa…" aria-label="Buscar tarefa" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
        <select aria-label="Responsável" value={resp} onChange={(e) => navigate({ search: { ...search, resp: e.target.value === "me" ? undefined : e.target.value } })} className="h-10 rounded-lg border bg-card px-3 text-sm">
          <option value="me">Minhas tarefas</option>
          <option value="all">Todas as tarefas</option>
          {owners.data?.filter((o) => o.id !== q.data?.userId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <nav className="mb-5 flex gap-5 overflow-x-auto border-b" aria-label="Situação das tarefas">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => navigate({ search: { ...search, view: t.key === "abertas" ? undefined : t.key } })}
            className={cn("-mb-px whitespace-nowrap border-b-2 px-0.5 pb-3 text-[13px]", view === t.key ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label} {t.n != null && <span className={cn("opacity-80", t.n > 0 && t.tone)}>{t.n}</span>}
          </button>
        ))}
      </nav>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : !visible.length ? (
        <EmptyState title={view === "concluidas" ? "Nenhuma tarefa concluída" : "Nada pendente aqui"}>Crie tarefas aqui ou dentro de um lead ou oportunidade.</EmptyState>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.key}>
              {g.label && <h2 className={cn("mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground", g.key === "atrasadas" && "text-destructive")}>{g.label} · {g.rows.length}</h2>}
              <ul className="space-y-2">{g.rows.map((t) => <TaskRow key={t.id} task={t} ownerName={resp === "me" ? undefined : name(t.assignee_id)} />)}</ul>
            </section>
          ))}
        </div>
      )}
      <TaskDialog open={open} onOpenChange={setOpen} templateId={templateId} />
    </Page>
  );
}

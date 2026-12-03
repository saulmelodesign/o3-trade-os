import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { addNote } from "@/lib/crm.functions";
import { sortTasks, taskBucket } from "@/lib/tasks-core";
import { TaskDialog, TaskRow, useOwners, type TaskContext, type TaskItem } from "./task-editor";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Note = { id: string; body: string; created_at: string };
type Target = { contactId?: string | null; dealId?: string | null };

export function NotesBox({ notes, target }: { notes: Note[]; target: Target }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(addNote);
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try { await fn({ data: { tenantId: tenant.id, ...target, body } }); setBody(""); qc.invalidateQueries(); }
          catch (err) { toast.error((err as Error).message); }
          finally { setBusy(false); }
        }}
      >
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Escreva uma anotação" aria-label="Nova anotação" rows={3} />
        <Button size="sm" type="submit" disabled={busy || !body.trim()}>Adicionar anotação</Button>
      </form>
      {notes.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma anotação.</p> : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-lg border bg-muted/30 p-3 text-sm">
              {n.body.length>900?<details><summary className="cursor-pointer font-medium">{n.body.startsWith("Importado do HubSpot")?"Dados importados do HubSpot":"Anotação completa"}</summary><p className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words">{n.body.replaceAll("\\n","\n")}</p></details>:<p className="whitespace-pre-wrap break-words">{n.body}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("pt-BR")}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Seção de tarefas do lead ou da oportunidade: abertas e concluídas, com responsável, prazo e associações. */
export function TasksBox({ tasks, context }: { tasks: TaskItem[]; context: TaskContext }) {
  const [open, setOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const owners = useOwners();
  const name = (id?: string | null) => owners.data?.find((o) => o.id === id)?.name;
  const pending = sortTasks(tasks.filter((t) => !t.done).map((t) => ({ ...t, created_at: t.created_at ?? "" })));
  const done = tasks.filter((t) => t.done);
  const late = pending.filter((t) => taskBucket(t, new Date()) === "atrasadas").length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{pending.length} abertas{late ? ` · ${late} atrasadas` : ""}</p>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1 h-3.5 w-3.5" />Nova tarefa</Button>
      </div>
      {pending.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma tarefa aberta.</p> : (
        <ul className="space-y-2">{pending.map((t) => <TaskRow key={t.id} task={t} context={context} ownerName={name(t.assignee_id)} />)}</ul>
      )}
      {done.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowDone(!showDone)} className="text-xs font-medium text-muted-foreground hover:text-foreground">{showDone ? "Ocultar" : "Ver"} concluídas ({done.length})</button>
          {showDone && <ul className="mt-2 space-y-2">{done.map((t) => <TaskRow key={t.id} task={t} context={context} ownerName={name(t.assignee_id)} />)}</ul>}
        </div>
      )}
      <TaskDialog open={open} onOpenChange={setOpen} context={context} />
    </div>
  );
}

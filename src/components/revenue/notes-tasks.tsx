import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { addNote, addTask, toggleTask } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

type Note = { id: string; body: string; created_at: string };
type Task = { id: string; title: string; due_at: string | null; done: boolean };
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

export function TasksBox({ tasks, target }: { tasks: Task[]; target: Target }) {
  const tenant = useActiveTenant();
  const add = useServerFn(addTask);
  const toggle = useServerFn(toggleTask);
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try { await add({ data: { tenantId: tenant.id, ...target, title, dueAt: due ? new Date(due).toISOString() : "" } }); setTitle(""); setDue(""); qc.invalidateQueries(); }
          catch (err) { toast.error((err as Error).message); }
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nova tarefa" aria-label="Nova tarefa" className="min-w-40 flex-1" />
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Prazo" className="w-40" />
        <Button size="sm" type="submit" disabled={!title.trim()}>Adicionar</Button>
      </form>
      {tasks.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma tarefa.</p> : (
        <ul className="space-y-1">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
              <Checkbox checked={t.done} aria-label={`Concluir ${t.title}`} onCheckedChange={async (v) => { await toggle({ data: { tenantId: tenant.id, id: t.id, done: v === true } }); qc.invalidateQueries(); }} />
              <span className={t.done ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{t.title}</span>
              {t.due_at && <span className="text-xs text-muted-foreground">{new Date(t.due_at).toLocaleDateString("pt-BR")}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

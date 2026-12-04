import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getProcessCase, listProcessCases, processCommand } from "@/lib/process.functions";
import { fieldApplies, isEmpty, missingRequirements, type CaseRow, type ProcessField, type ProcessStage } from "@/lib/process-core";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldInputs } from "./process-field-inputs";
import { KanbanNavigator, useKanbanScroller } from "./kanban-drag";
import { cn } from "@/lib/utils";

type Props = {
  stages: ProcessStage[];
  fields: ProcessField[];
  definitionId: string;
  tenantId: string;
  filters: { q: string; owner: string; status: string; dealId?: string; stage: string };
  editable: boolean;
  onOpen: (id: string) => void;
};
type Values = Record<string, Json>;
/** Mudança de etapa que depende de campos/pendências: o modal pede o que falta antes de mover. */
type Gate = { card: CaseRow; stage: ProcessStage; fields: ProcessField[]; values: Values; blockers: string[] };

const RESULT_TONE: Record<string, string> = {
  approved: "border-t-success",
  completed: "border-t-success",
  rejected: "border-t-destructive",
  cancelled: "border-t-muted-foreground",
};

export function OperationsBoard(props: Props) {
  const [drag, setDrag] = useState<CaseRow | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate | null>(null);
  const save = useServerFn(processCommand);
  const loadCase = useServerFn(getProcessCase);
  const qc = useQueryClient();
  const board = useKanbanScroller(!!drag);

  async function commit(c: CaseRow, stage: string, values?: Values) {
    setMoving(c.id);
    try {
      await save({ data: { tenantId: props.tenantId, definitionId: props.definitionId, action: "save", input: { id: c.id, version: c.version, stage_key: stage, ...(values ? { values } : {}) } } });
      await Promise.all([qc.invalidateQueries({ queryKey: ["process-cases"] }), qc.invalidateQueries({ queryKey: ["process-case"] })]);
      toast.success("Etapa atualizada");
      setGate(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setMoving(null);
    }
  }

  /** Regra de movimentação: confere campos obrigatórios, documentos e tarefas da etapa de destino. */
  async function move(c: CaseRow, stageKey: string) {
    setDrag(null);
    setOver(null);
    if (moving || stageKey === c.stage_key) return;
    const stage = props.stages.find((s) => s.key === stageKey);
    if (!stage) return;
    setMoving(c.id);
    let detail: Awaited<ReturnType<typeof loadCase>>;
    try {
      detail = await loadCase({ data: { tenantId: props.tenantId, id: c.id } });
    } catch (e) {
      setMoving(null);
      toast.error((e as Error).message);
      return;
    }
    setMoving(null);
    const values = (detail.row?.values ?? c.values) as Values;
    const missing = missingRequirements(props.fields, values, stageKey, detail.documents, detail.tasks);
    if (!missing.length) return commit({ ...c, version: detail.row?.version ?? c.version }, stageKey);
    const fillable = props.fields.filter((f) => !f.archived && f.type !== "document" && f.required_stages.includes(stageKey) && fieldApplies(f, values) && isEmpty(values[f.key]));
    const labels = new Set(fillable.map((f) => f.label));
    setGate({ card: { ...c, version: detail.row?.version ?? c.version }, stage, fields: fillable, values, blockers: missing.filter((m) => !labels.has(m)) });
  }

  return (
    <>
      <div ref={board.ref} id="kanban" className="flex items-start gap-4 overflow-x-auto pb-16" aria-label="Kanban de operações">
        {props.stages
          .filter((s) => !props.filters.stage || props.filters.stage === s.key)
          .map((stage) => (
            <Column
              key={props.definitionId + stage.key}
              {...props}
              stage={stage}
              drag={drag}
              over={over === stage.key}
              moving={moving}
              onDrag={setDrag}
              onOver={(on) => setOver(on ? stage.key : null)}
              onDrop={() => drag && void move(drag, stage.key)}
              onMove={move}
            />
          ))}
      </div>
      <KanbanNavigator el={board.el} />
      <MoveGate gate={gate} busy={!!moving} onClose={() => setGate(null)} onConfirm={(values) => gate && void commit(gate.card, gate.stage.key, values)} onOpen={(id) => { setGate(null); props.onOpen(id); }} />
    </>
  );
}

function MoveGate({ gate, busy, onClose, onConfirm, onOpen }: { gate: Gate | null; busy: boolean; onClose: () => void; onConfirm: (v: Values) => void; onOpen: (id: string) => void }) {
  const [values, setValues] = useState<Values>({});
  const [key, setKey] = useState("");
  if (gate && key !== gate.card.id + gate.stage.key) {
    setKey(gate.card.id + gate.stage.key);
    setValues(gate.values);
  }
  const stillEmpty = gate?.fields.filter((f) => isEmpty(values[f.key])).length ?? 0;
  const blocked = !!gate?.blockers.length;
  return (
    <Dialog open={!!gate} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Mover para “{gate?.stage.label}”</DialogTitle>
          <DialogDescription>{gate?.card.title}: preencha o que esta etapa exige.</DialogDescription>
        </DialogHeader>
        {gate && gate.fields.length > 0 && (
          <FieldInputs fields={gate.fields} values={values} onChange={setValues} stage={gate.stage.key} />
        )}
        {blocked && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <p className="mb-1 font-medium">Pendências que só se resolvem no caso:</p>
            <ul className="list-disc pl-5 text-muted-foreground">{gate!.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          {blocked && <Button variant="outline" onClick={() => onOpen(gate!.card.id)}>Abrir caso</Button>}
          <Button disabled={busy || blocked || stillEmpty > 0} onClick={() => onConfirm(values)}>
            {busy ? "Movendo…" : stillEmpty ? `Faltam ${stillEmpty} campo${stillEmpty > 1 ? "s" : ""}` : "Salvar e mover"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Column(
  p: Props & {
    stage: ProcessStage;
    drag: CaseRow | null;
    over: boolean;
    moving: string | null;
    onDrag: (c: CaseRow | null) => void;
    onOver: (on: boolean) => void;
    onDrop: () => void;
    onMove: (c: CaseRow, s: string) => Promise<void>;
  },
) {
  const load = useServerFn(listProcessCases);
  const q = useInfiniteQuery({
    queryKey: ["process-cases", "board", p.tenantId, p.definitionId, p.stage.key, p.filters],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => load({ data: { tenantId: p.tenantId, definitionId: p.definitionId, ...p.filters, stage: p.stage.key, page: pageParam } }),
    getNextPageParam: (r) => ((r.page + 1) * r.pageSize < r.total ? r.page + 1 : undefined),
  });
  const cards = q.data?.pages.flatMap((x) => x.rows) ?? [];
  const target = !!p.drag && p.drag.stage_key !== p.stage.key;
  const required = p.fields.filter((f) => !f.archived && f.required_stages.includes(p.stage.key)).length;
  return (
    <section
      onDragOver={(e) => {
        if (p.editable && target) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (!p.over) p.onOver(true); }
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) p.onOver(false); }}
      onDrop={(e) => { e.preventDefault(); p.onDrop(); }}
      className={cn(
        "w-72 shrink-0 rounded-xl border border-t-4 border-t-transparent bg-muted/30 p-3 transition-colors",
        p.stage.result && RESULT_TONE[p.stage.result],
        target && "border-dashed",
        p.over && "border-primary bg-primary/5 ring-2 ring-primary/30",
      )}
    >
      <h3 className="mb-3 flex justify-between gap-2 text-sm font-semibold">
        {p.stage.label}
        <span>{q.data?.pages[0]?.total ?? "—"}</span>
      </h3>
      {required > 0 && <p className="-mt-2 mb-3 text-[11px] text-muted-foreground">{required} campo{required > 1 ? "s" : ""} obrigatório{required > 1 ? "s" : ""} para entrar</p>}
      <div className="min-h-16 space-y-3">
        {q.isLoading ? (
          <p className="text-xs">Carregando…</p>
        ) : q.error ? (
          <p role="alert" className="text-xs text-destructive">{(q.error as Error).message}</p>
        ) : !cards.length ? (
          <p className="py-6 text-center text-xs text-muted-foreground">{p.over ? "Soltar aqui" : "Nenhum caso nesta etapa"}</p>
        ) : (
          cards.map((c) => (
            <article
              key={c.id}
              draggable={p.editable && !p.moving}
              onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); p.onDrag(c); }}
              onDragEnd={() => { p.onDrag(null); p.onOver(false); }}
              className={cn(
                "rounded-lg border bg-card p-4 shadow-sm transition",
                p.editable && "cursor-grab active:cursor-grabbing hover:shadow-md",
                p.drag?.id === c.id && "opacity-40",
                p.moving === c.id && "animate-pulse",
              )}
            >
              <button onClick={() => p.onOpen(c.id)} className="text-left font-semibold text-primary hover:underline">{c.title}</button>
              <p className="mt-2 text-xs text-muted-foreground">Prioridade: {c.priority}</p>
              <p className="text-xs text-muted-foreground">{c.due_at ? `Prazo: ${new Date(c.due_at + "T12:00:00").toLocaleDateString("pt-BR")}` : "Sem prazo definido"}</p>
              {p.editable && (
                <select
                  aria-label={`Mover ${c.title}`}
                  value={c.stage_key}
                  disabled={!!p.moving}
                  className="mt-3 h-8 w-full rounded border bg-background text-xs"
                  onChange={(e) => void p.onMove(c, e.target.value)}
                >
                  {p.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              )}
            </article>
          ))
        )}
        {q.hasNextPage && <Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Carregar mais</Button>}
      </div>
    </section>
  );
}

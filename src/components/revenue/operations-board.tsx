import { useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { crmOwners } from "@/lib/company.functions";
import { Badge, Initials, relDays } from "./page";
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

const RESULT_DOT: Record<string, string> = { approved: "bg-success", completed: "bg-success", rejected: "bg-destructive", cancelled: "bg-muted-foreground" };

export function OperationsBoard(props: Props) {
  const [drag, setDrag] = useState<CaseRow | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate | null>(null);
  const save = useServerFn(processCommand);
  const loadCase = useServerFn(getProcessCase);
  const qc = useQueryClient();
  const board = useKanbanScroller(!!drag);
  const ownersFn = useServerFn(crmOwners);
  const ownersQ = useQuery({ queryKey: ["crm-owners", props.tenantId], queryFn: () => ownersFn({ data: { tenantId: props.tenantId } }), staleTime: 60000 });
  const owners = new Map((ownersQ.data ?? []).map((o) => [o.id, o.name]));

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
          .map((stage, index) => (
            <Column
              key={props.definitionId + stage.key}
              {...props}
              stage={stage}
              index={index}
              owners={owners}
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

const DOT = ["bg-primary", "bg-secondary-foreground", "bg-warning", "bg-destructive", "bg-success", "bg-muted-foreground"];
const STATUS: Record<string, { label: string; tone: "blue" | "green" | "orange" | "red" }> = {
  open: { label: "Em andamento", tone: "blue" },
  approved: { label: "Aprovado", tone: "green" },
  completed: { label: "Concluído", tone: "green" },
  rejected: { label: "Negado", tone: "red" },
  cancelled: { label: "Cancelado", tone: "orange" },
};
type BoardRow = CaseRow & { company_name?: string | null; deal_title?: string | null };

/** Coluna no mesmo padrão do kanban de oportunidades do CRM. */
function Column(
  p: Props & {
    stage: ProcessStage;
    index: number;
    drag: CaseRow | null;
    over: boolean;
    moving: string | null;
    owners: Map<string, string>;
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
  const cards = (q.data?.pages.flatMap((x) => x.rows) ?? []) as BoardRow[];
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
        "w-[245px] shrink-0 rounded-[11px] border bg-muted/50 p-3 transition-colors",
        target && "border-dashed",
        p.over && "border-primary bg-primary/5 ring-2 ring-primary/30",
      )}
    >
      <div className="mb-4 px-1">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="flex items-center gap-2"><i className={cn("h-1.5 w-1.5 rounded-full", p.stage.result ? RESULT_DOT[p.stage.result] ?? DOT[5] : DOT[p.index % DOT.length])} />{p.stage.label}</span>
          <span className="font-normal text-muted-foreground">{q.data?.pages[0]?.total ?? "—"}</span>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">{required > 0 ? `${required} campo${required > 1 ? "s" : ""} obrigatório${required > 1 ? "s" : ""} para entrar` : p.stage.result ? "Etapa final" : "Sem campos obrigatórios"}</p>
      </div>
      <div className="min-h-16 space-y-2.5">
        {p.over && <div className="rounded-[10px] border-2 border-dashed border-primary/40 py-6 text-center text-[10px] text-primary">Soltar aqui</div>}
        {q.isLoading ? (
          <p className="px-1 text-[11px] text-muted-foreground">Carregando…</p>
        ) : q.error ? (
          <p role="alert" className="text-xs text-destructive">{(q.error as Error).message}</p>
        ) : !cards.length ? (
          !p.over && <p className="py-6 text-center text-[11px] text-muted-foreground">Nenhum caso nesta etapa</p>
        ) : (
          cards.map((c) => {
            const st = STATUS[c.status] ?? STATUS.open;
            const owner = (c.owner_id && p.owners.get(c.owner_id)) || (typeof c.values?.responsavel_hubspot === "string" ? c.values.responsavel_hubspot : null);
            return (
              <article
                key={c.id}
                role="button"
                tabIndex={0}
                draggable={p.editable && !p.moving}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); p.onDrag(c); }}
                onDragEnd={() => { p.onDrag(null); p.onOver(false); }}
                onClick={() => p.onOpen(c.id)}
                onKeyDown={(e) => { if (e.key === "Enter") p.onOpen(c.id); }}
                className={cn(
                  "block rounded-[10px] border bg-card p-4 shadow-sm transition hover:-translate-y-px hover:shadow-md",
                  p.editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                  p.drag?.id === c.id && "opacity-40",
                  p.moving === c.id && "animate-pulse",
                )}
              >
                <div className="flex items-center justify-between gap-2"><Badge tone={st.tone}>{st.label}</Badge>{c.priority === "alta" || c.priority === "urgente" ? <span className="text-[10px] font-medium text-destructive">{c.priority === "urgente" ? "Urgente" : "Alta"}</span> : null}</div>
                <p className={cn("mt-2 text-[11px] font-semibold", /pendên/i.test(p.stage.label) ? "text-warning-foreground" : "text-muted-foreground")}>{p.stage.label}{/pendên/i.test(p.stage.label) ? " · ação comercial" : ""}</p>
                <p className="mt-3 text-[12px] font-semibold">{c.company_name ?? c.title}</p>
                <p className="line-clamp-2 text-[10px] text-muted-foreground">{c.company_name ? c.title : "—"}</p>
                {c.deal_title && <p className="mt-2 truncate text-[10px] text-primary">Oportunidade: {c.deal_title}</p>}
                <div className="mt-3 flex items-center justify-between border-t pt-3 text-[9px] text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{c.due_at ? `Prazo ${new Date(c.due_at + "T12:00:00").toLocaleDateString("pt-BR")}` : relDays(c.updated_at ?? c.created_at)}</span>
                  <span className="flex items-center gap-1.5" title={owner ?? "Sem responsável"}>{owner && <span className="max-w-20 truncate">{owner.split(" ")[0]}</span>}<Initials name={owner ?? "?"} className="h-6 w-6 text-[9px]" /></span>
                </div>
              </article>
            );
          })
        )}
        {q.hasNextPage && <button onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage} className="w-full rounded-lg border border-dashed py-2 text-[10px] text-muted-foreground hover:bg-card hover:text-primary">{q.isFetchingNextPage ? "Carregando…" : "Carregar mais"}</button>}
      </div>
    </section>
  );
}

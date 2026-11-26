import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FlaskConical, ListFilter, Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteSavedList, listSavedLists, previewSavedList, saveSavedList } from "@/lib/lists.functions";
import { emailLists } from "@/lib/email.functions";
import { describeCondition, type AbConfig, type Condition, type SavedList } from "@/lib/engagement-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { NativeSelect } from "./kit";

const TYPES: { value: Condition["type"]; label: string; input: "list" | "number" | "text"; unit?: string; placeholder?: string }[] = [
  { value: "list", label: "Está na etapa, origem ou segmento", input: "list" },
  { value: "engagement_gte", label: "Engajamento mínimo (0 a 100)", input: "number" },
  { value: "opened_days", label: "Abriu e-mail nos últimos", input: "number", unit: "dias" },
  { value: "clicked_days", label: "Clicou em e-mail nos últimos", input: "number", unit: "dias" },
  { value: "form", label: "Converteu no formulário", input: "text", placeholder: "lp-azify-baas" },
  { value: "visited", label: "Visitou página que contém", input: "text", placeholder: "/produtos/pix" },
  { value: "created_days", label: "Lead criado nos últimos", input: "number", unit: "dias" },
];
const blank = (type: Condition["type"]): Condition => (type === "list" ? { type, ref: "" } : type === "form" || type === "visited" ? { type, value: "" } : { type, value: type === "engagement_gte" ? 40 : 30 } as Condition);

function useBaseLists() {
  const tenant = useActiveTenant();
  const fn = useServerFn(emailLists);
  return useQuery({ queryKey: ["email-lists", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
}

/** Aba "Listas": listas de segmentação salvas, por regra, usadas nas campanhas. */
export function SavedListsTab() {
  const tenant = useActiveTenant();
  const fn = useServerFn(listSavedLists), del = useServerFn(deleteSavedList);
  const run = useAction();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["saved-lists", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const base = useBaseLists();
  const label = (ref: string) => base.data?.lists.find((l) => l.ref === ref)?.label ?? ref.split(":").slice(1).join(":");
  const [edit, setEdit] = useState<SavedList | null | "new">(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Listas por regra: entram e saem leads sozinhos conforme o engajamento, as conversões e as páginas visitadas.</p>
        <Button size="sm" onClick={() => setEdit("new")}><Plus className="mr-1 h-4 w-4" />Nova lista</Button>
      </div>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : !q.data?.length ? (
        <div className="rounded-2xl border border-dashed p-8 text-center">
          <ListFilter className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-2 font-semibold">Crie sua primeira lista</p>
          <p className="text-sm text-muted-foreground">Por exemplo: MQLs que abriram e-mail nos últimos 30 dias, ou quem visitou a página de preços.</p>
          <Button size="sm" className="mt-3" onClick={() => setEdit("new")}>Nova lista</Button>
        </div>
      ) : (
        <div className="divide-y rounded-2xl border bg-card">
          {q.data.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{l.name}</p>
                <p className="truncate text-xs text-muted-foreground">{l.match === "any" ? "Qualquer condição: " : "Todas as condições: "}{l.conditions.map((c) => describeCondition(c, label)).join(l.match === "any" ? " ou " : " e ")}</p>
              </div>
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums">{l.count} leads</span>
              <Button size="sm" variant="ghost" aria-label={`Editar ${l.name}`} onClick={() => setEdit(l)}><Pencil className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" aria-label={`Excluir ${l.name}`} onClick={async () => { if (!window.confirm(`Excluir a lista "${l.name}"? Campanhas já enviadas não mudam.`)) return; await run(del({ data: { tenantId: tenant.id, id: l.id } }), "Lista excluída"); qc.invalidateQueries({ queryKey: ["saved-lists"] }); qc.invalidateQueries({ queryKey: ["email-lists"] }); }}><Trash2 className="h-4 w-4" /></Button>
            </div>))}
        </div>
      )}
      {edit && <ListEditor initial={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ListEditor({ initial, onClose }: { initial: SavedList | null; onClose: () => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveSavedList), preview = useServerFn(previewSavedList);
  const run = useAction();
  const qc = useQueryClient();
  const base = useBaseLists();
  const refs = (base.data?.lists ?? []).filter((l) => !l.ref.startsWith("saved:"));
  const [name, setName] = useState(initial?.name ?? "");
  const [match, setMatch] = useState<"all" | "any">(initial?.match ?? "all");
  const [conds, setConds] = useState<Condition[]>(initial?.conditions ?? [blank("list")]);
  const [pv, setPv] = useState<{ count: number; sample: string[] } | null>(null);
  const key = JSON.stringify([match, conds]);
  useEffect(() => { const t = setTimeout(() => { preview({ data: { tenantId: tenant.id, list: { match, conditions: conds } } }).then(setPv).catch(() => setPv(null)); }, 600); return () => clearTimeout(t); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const setC = (i: number, c: Condition) => setConds(conds.map((x, k) => (k === i ? c : x)));
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{initial ? "Editar lista" : "Nova lista"}</DialogTitle><DialogDescription>Os leads entram e saem da lista sozinhos quando os dados mudam.</DialogDescription></DialogHeader>
        <div className="space-y-4 text-sm">
          <label className="grid gap-1.5 font-medium">Nome<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="MQLs engajados" autoFocus /></label>
          <div className="flex items-center gap-2">Leads que atendem
            <NativeSelect value={match} onChange={(e) => setMatch(e.target.value as "all" | "any")} className="w-auto" aria-label="Combinação das condições"><option value="all">todas</option><option value="any">qualquer uma</option></NativeSelect>
            das condições:</div>
          <div className="space-y-2">
            {conds.map((c, i) => { const t = TYPES.find((x) => x.value === c.type)!; return (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border p-2">
                <NativeSelect value={c.type} onChange={(e) => setC(i, blank(e.target.value as Condition["type"]))} className="w-auto" aria-label="Tipo de condição">{TYPES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</NativeSelect>
                {t.input === "list" && c.type === "list" && <NativeSelect value={c.ref} onChange={(e) => setC(i, { type: "list", ref: e.target.value })} className="w-auto min-w-48" aria-label="Lista"><option value="">Escolha…</option>{[...new Set(refs.map((r) => r.group))].map((g) => <optgroup key={g} label={g}>{refs.filter((r) => r.group === g).map((r) => <option key={r.ref} value={r.ref}>{r.label} ({r.count})</option>)}</optgroup>)}</NativeSelect>}
                {t.input === "number" && "value" in c && <><Input type="number" className="h-9 w-24" value={c.value as number} onChange={(e) => setC(i, { ...c, value: Number(e.target.value) } as Condition)} aria-label={t.label} />{t.unit}</>}
                {t.input === "text" && "value" in c && <Input className="h-9 w-56" value={c.value as string} placeholder={t.placeholder} onChange={(e) => setC(i, { ...c, value: e.target.value } as Condition)} aria-label={t.label} />}
                <Button size="sm" variant="ghost" className="ml-auto" aria-label="Remover condição" onClick={() => setConds(conds.filter((_, k) => k !== i))}><X className="h-4 w-4" /></Button>
              </div>); })}
            {conds.length < 12 && <Button size="sm" variant="outline" onClick={() => setConds([...conds, blank("engagement_gte")])}><Plus className="mr-1 h-4 w-4" />Condição</Button>}
          </div>
          <p className="rounded-xl bg-muted/50 px-3 py-2" aria-live="polite">{pv ? <><span className="font-semibold">{pv.count} leads</span> agora{pv.sample.length ? `: ${pv.sample.join(", ")}${pv.count > pv.sample.length ? "…" : ""}` : ""}</> : "Calculando…"}</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={async () => { const r = await run(save({ data: { tenantId: tenant.id, list: { id: initial?.id, name, match, conditions: conds } } }), "Lista salva"); if (!r) return; qc.invalidateQueries({ queryKey: ["saved-lists"] }); qc.invalidateQueries({ queryKey: ["email-lists"] }); onClose(); }}>Salvar lista</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Teste A/B do assunto na etapa de envio. */
export function AbTestCard({ value, onChange, subjectA, eligible, opensTracked }: { value: AbConfig | null; onChange: (v: AbConfig | null) => void; subjectA: string; eligible: number; opensTracked: boolean }) {
  const on = !!value;
  const v = value ?? { subjectB: "", testPct: 20, waitHours: 4, metric: "opens" as const };
  const set = (p: Partial<AbConfig>) => onChange({ ...v, ...p });
  const test = Math.max(4, Math.round((eligible * v.testPct) / 100));
  return (
    <div className="rounded-xl border p-3 text-sm">
      <label className="flex items-center justify-between gap-3 font-semibold"><span className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-primary" />Teste A/B do assunto</span><Switch checked={on} onCheckedChange={(c) => onChange(c ? { ...v } : null)} aria-label="Ativar teste A/B" /></label>
      {on && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-muted-foreground">Assunto A: <span className="font-medium text-foreground">{subjectA}</span></p>
          <label className="grid gap-1 font-medium">Assunto B<Input value={v.subjectB} onChange={(e) => set({ subjectB: e.target.value })} placeholder="Outra versão do assunto" /></label>
          <div className="flex flex-wrap items-center gap-2">Testar com
            <Input type="number" min={10} max={100} className="h-8 w-20" value={v.testPct} onChange={(e) => set({ testPct: Number(e.target.value) })} aria-label="Percentual do teste" />% da lista e decidir em
            <Input type="number" min={1} max={48} className="h-8 w-16" value={v.waitHours} onChange={(e) => set({ waitHours: Number(e.target.value) })} aria-label="Horas até decidir" />h por
            <NativeSelect value={v.metric} onChange={(e) => set({ metric: e.target.value as "opens" | "clicks" })} className="w-auto" aria-label="Métrica"><option value="opens">aberturas</option><option value="clicks">cliques</option></NativeSelect>
          </div>
          <p className="text-xs text-muted-foreground">{eligible < 4 ? "Com menos de 4 pessoas não há teste: todos recebem o assunto A." : v.testPct >= 100 ? `A lista inteira é dividida ao meio entre A e B.` : `${Math.ceil(test / 2)} recebem A e ${Math.floor(test / 2)} recebem B; os outros ${Math.max(0, eligible - test)} recebem o vencedor depois de ${v.waitHours}h. Empate ou sem dados: fica o A.`}</p>
          {!opensTracked && <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">O rastreamento de aberturas e cliques ainda não está ativo (falta o CNAME links.os.azify.com no DNS). Sem ele, o teste sempre fica com o assunto A.</p>}
        </div>
      )}
    </div>
  );
}

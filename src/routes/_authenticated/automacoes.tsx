import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useMemo, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Clock3, Copy, Eye, GripVertical, LogIn, Mail, MessageCircle, Plus, Save, Search, ShieldCheck, Trash2, Workflow, X } from "lucide-react";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Page, PageHeading, Section, Badge, Banner } from "@/components/revenue/page";
import { LoadingState, ErrorState } from "@/components/revenue/states";
import { NativeSelect } from "@/components/revenue/kit";
import { EmailPreviewFrame, SimpleEmailFields, WhatsAppPreview, useEmailRenderer } from "@/components/revenue/email-blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AUTOMATION_MODELS, FLOW_LIMITS, FLOW_VARS, TRIGGERS, WAIT_UNITS, blankFlow, blankStep, entryLabel, fillVars, flowProblems, insertFlowStep, modelFlow, moveFlowStep, newStepId, sampleVars, stepSummary, triggerDef,
  type AutomationFlow, type AutomationModel, type EmailStep, type Entry, type FlowStep, type TriggerKey, type WaitUnit,
} from "@/lib/automations-core";
import type { SimpleEmail } from "@/lib/email-core";
import { deleteAutomationDraft, listAutomationDrafts, saveAutomationDraft } from "@/lib/automations.functions";
import { listSavedLists } from "@/lib/lists.functions";
import { emailOverview } from "@/lib/email.functions";

export const Route = createFileRoute("/_authenticated/automacoes")({
  head: () => ({ meta: [{ title: "Automações — Azify Revenue" }] }),
  component: AutomationsPage,
});

type View = "list" | "models" | "preview" | "editor";
const STEP_META = {
  wait: { icon: Clock3, label: "Espera", tone: "bg-muted text-muted-foreground" },
  email: { icon: Mail, label: "E-mail", tone: "bg-primary/10 text-primary" },
  whatsapp: { icon: MessageCircle, label: "WhatsApp", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
} as const;

function AutomationsPage() {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const listFn = useServerFn(listAutomationDrafts), saveFn = useServerFn(saveAutomationDraft), delFn = useServerFn(deleteAutomationDraft);
  const q = useQuery({ queryKey: ["automation-drafts", tenant.id], queryFn: () => listFn({ data: { tenantId: tenant.id } }) });
  const [view, setView] = useState<View>("list");
  const [modelKey, setModelKey] = useState(AUTOMATION_MODELS[0].key);
  const [flow, setFlow] = useState<AutomationFlow | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const flows = q.data ?? [];
  const model = AUTOMATION_MODELS.find((m) => m.key === modelKey) ?? AUTOMATION_MODELS[0];
  const visibleModels = useMemo(() => AUTOMATION_MODELS.filter((m) => `${m.name} ${m.area} ${m.description}`.toLowerCase().includes(search.toLowerCase())), [search]);
  const open = (f: AutomationFlow) => { setFlow(f); setView("editor"); };
  const applyModel = (m: AutomationModel) => open(flows.find((d) => d.id === `modelo-${m.key}`) ?? modelFlow(m));

  const save = async (status: AutomationFlow["status"]) => {
    if (!flow) return;
    if (status === "em_revisao") { const p = flowProblems(flow); if (p.length) { toast.error(p[0]); return; } }
    setSaving(true);
    try {
      const saved = await saveFn({ data: { tenantId: tenant.id, flow: { ...flow, status } } });
      setFlow(saved);
      await qc.invalidateQueries({ queryKey: ["automation-drafts", tenant.id] });
      toast.success(status === "em_revisao" ? "Fluxo enviado para revisão" : "Rascunho salvo");
      if (status === "em_revisao") setView("list");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar"); }
    finally { setSaving(false); }
  };

  if (q.isLoading) return <Page><LoadingState /></Page>;
  if (q.error) return <Page><ErrorState message={(q.error as Error).message} /></Page>;

  return <Page>
    {view === "list" && <>
      <PageHeading title="Automações" actions={<><Button variant="outline" onClick={() => open(blankFlow())}><Plus className="mr-2 h-4 w-4" />Fluxo em branco</Button><Button onClick={() => { setSearch(""); setView("models"); }}><Workflow className="mr-2 h-4 w-4" />Usar modelo</Button></>} />
      <Banner icon={ShieldCheck} title="Fluxos em preparação" text="Monte entradas e etapas e envie para revisão. Nenhum fluxo envia mensagens sozinho por enquanto." />
      <Section title={`Fluxos de comunicação · ${flows.length}`} bodyClassName="p-0">
        {!flows.length ? <div className="p-6 text-sm text-muted-foreground">Nenhum fluxo salvo. Comece por um modelo ou por um fluxo em branco.</div> :
          <div className="divide-y">{flows.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-semibold">{d.name}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{d.entries.map(entryLabel).join(" ou ") || "Sem entrada"}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1">{d.steps.map((s, i) => { const M = STEP_META[s.type]; return <Fragment key={s.id}>{i > 0 && <span className="text-muted-foreground" aria-hidden>›</span>}<span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${M.tone}`} title={stepSummary(s)}><M.icon className="h-3 w-3" />{s.type === "wait" ? `${s.amount} ${s.unit}` : M.label}</span></Fragment>; })}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={d.status === "em_revisao" ? "orange" : "muted"}>{d.status === "em_revisao" ? "Em revisão" : "Rascunho"}</Badge>
                <Button variant="outline" size="sm" onClick={() => open(d)}>Editar</Button>
                <Button variant="ghost" size="sm" aria-label={`Excluir ${d.name}`} onClick={async () => { if (!window.confirm(`Excluir o fluxo "${d.name}"?`)) return; try { await delFn({ data: { tenantId: tenant.id, id: d.id } }); await qc.invalidateQueries({ queryKey: ["automation-drafts", tenant.id] }); toast.success("Fluxo excluído"); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>))}</div>}
      </Section>
    </>}

    {view === "models" && <>
      <PageHeading title="Modelos de automação" actions={<Button variant="outline" onClick={() => setView("list")}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>} />
      <div className="relative mb-5 max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar modelo" aria-label="Buscar modelo" /></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visibleModels.map((m) => {
        const f = modelFlow(m), ready = f.entries.every((e) => triggerDef(e.trigger)?.ready);
        return <Section key={m.key} title={m.name} subtitle={m.area} className="flex flex-col" bodyClassName="flex h-full flex-col justify-between p-5">
          <div>
            <p className="text-sm text-muted-foreground">{m.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1">{f.steps.map((s, i) => { const M = STEP_META[s.type]; return <Fragment key={s.id}>{i > 0 && <span className="text-muted-foreground" aria-hidden>›</span>}<span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${M.tone}`}><M.icon className="h-3 w-3" />{s.type === "wait" ? `${s.amount} ${s.unit}` : M.label}</span></Fragment>; })}</div>
            {!ready && <p className="mt-3 text-xs text-warning">Fonte de dados pendente</p>}
          </div>
          <div className="mt-6 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => { setModelKey(m.key); setView("preview"); }}><Eye className="mr-1 h-4 w-4" />Visualizar</Button><Button size="sm" onClick={() => applyModel(m)}>Usar modelo</Button></div>
        </Section>;
      })}</div>
    </>}

    {view === "preview" && <ModelPreview model={model} onBack={() => setView("models")} onUse={() => applyModel(model)} />}

    {view === "editor" && flow && <FlowEditor flow={flow} setFlow={setFlow} saving={saving} onSave={save} onBack={() => setView("list")} />}
  </Page>;
}

// ---------- Visualização de modelo ----------
function ModelPreview({ model, onBack, onUse }: { model: AutomationModel; onBack: () => void; onUse: () => void }) {
  const f = useMemo(() => modelFlow(model), [model]);
  const render = useEmailRenderer();
  const vars = sampleVars(f);
  return <>
    <PageHeading title={model.name} actions={<><Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Modelos</Button><Button onClick={onUse}>Usar modelo</Button></>} />
    <Banner icon={Eye} title="Visualização do modelo" text="Prévia com dados ilustrativos. O modelo vira um fluxo editável quando você seleciona Usar modelo." />
    <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-4">
        <Section title="Como o fluxo funciona"><FlowOutline flow={f} /></Section>
        <Section title="Condições antes do envio"><p className="text-sm leading-6">{model.guard}</p></Section>
        <Section title="Quando o fluxo é interrompido"><p className="text-sm leading-6">{model.exit}</p></Section>
      </div>
      <div className="space-y-4">{f.steps.filter((s) => s.type !== "wait").map((s, i) => (
        <Section key={s.id} title={`${i + 1}. ${STEP_META[s.type].label}`}>
          {s.type === "email" ? <EmailPreviewFrame html={render(fillBlocks(s.blocks, vars), fillVars(s.preheader, vars))} subject={fillVars(s.subject, vars)} height={480} />
            : s.type === "whatsapp" ? <WhatsAppPreview text={fillVars(s.text, vars)} buttons={s.buttons} /> : null}
        </Section>))}
      </div>
    </div>
  </>;
}

function FlowOutline({ flow }: { flow: AutomationFlow }) {
  return <ol className="space-y-2 text-sm">
    {flow.entries.map((e, i) => <li key={`e${i}`} className="flex items-start gap-3 rounded-xl border bg-background p-3"><span className="rounded-lg bg-accent p-2 text-primary"><LogIn className="h-4 w-4" /></span><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Entrada</p><p className="font-semibold">{entryLabel(e)}</p><p className="text-xs text-muted-foreground">{triggerDef(e.trigger)?.detail}</p></div></li>)}
    {flow.steps.map((s) => { const M = STEP_META[s.type]; return <li key={s.id} className="flex items-start gap-3 rounded-xl border bg-background p-3"><span className={`rounded-lg p-2 ${M.tone}`}><M.icon className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{M.label}</p><p className="truncate font-semibold">{stepSummary(s)}</p></div></li>; })}
  </ol>;
}

const fillBlocks = (b: SimpleEmail, vars: Record<string, string>): SimpleEmail => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === "string" && !/url|image/i.test(k) ? fillVars(v, vars) : v])) as SimpleEmail;

// ---------- Editor do fluxo ----------
type DragBlock = { kind: "step"; id: string } | { kind: "preset"; key: string };
const BLOCKS: { key: string; label: string; detail: string; type: FlowStep["type"]; create: () => FlowStep }[] = [
  { key: "email", label: "Enviar e-mail", detail: "Mensagem transacional ou marketing", type: "email", create: () => blankStep("email") },
  { key: "whatsapp", label: "Enviar WhatsApp", detail: "Mensagem pelo número conectado", type: "whatsapp", create: () => blankStep("whatsapp") },
  { key: "wait", label: "Esperar", detail: "Minutos, horas ou dias úteis", type: "wait", create: () => blankStep("wait") },
  { key: "site-confirmation", label: "Confirmar formulário", detail: "E-mail de recebimento pronto", type: "email", create: () => modelFlow(AUTOMATION_MODELS[0]).steps[0]! },
  { key: "proposal-followup", label: "Retomar proposta", detail: "Follow-up por e-mail pronto", type: "email", create: () => modelFlow(AUTOMATION_MODELS[1]).steps[1]! },
];

function FlowEditor({ flow, setFlow, saving, onSave, onBack }: { flow: AutomationFlow; setFlow: (f: AutomationFlow) => void; saving: boolean; onSave: (s: AutomationFlow["status"]) => void; onBack: () => void }) {
  const [sel, setSel] = useState<string | null>(flow.steps.find((s) => s.type !== "wait")?.id ?? flow.steps[0]?.id ?? null);
  const [dragged, setDragged] = useState<DragBlock | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [showEntries, setShowEntries] = useState(false);
  const step = flow.steps.find((s) => s.id === sel) ?? null;
  const problems = flowProblems(flow);
  const setSteps = (steps: FlowStep[]) => setFlow({ ...flow, steps });
  const updateStep = (s: FlowStep) => setSteps(flow.steps.map((x) => (x.id === s.id ? s : x)));
  const insertAt = (i: number, key: string) => {
    if (flow.steps.length >= FLOW_LIMITS.steps) { toast.error(`No máximo ${FLOW_LIMITS.steps} etapas`); return; }
    const s = BLOCKS.find((block) => block.key === key)?.create();
    if (!s) return;
    setSteps(insertFlowStep(flow.steps, s, i)); setSel(s.id);
  };
  const move = (i: number, d: -1 | 1) => setSteps(moveFlowStep(flow.steps, flow.steps[i].id, d < 0 ? i - 1 : i + 2));
  const dropAt = (i: number) => {
    if (dragged?.kind === "preset") insertAt(i, dragged.key);
    if (dragged?.kind === "step") setSteps(moveFlowStep(flow.steps, dragged.id, i));
    setDragged(null); setOver(null);
  };
  const startDrag = (e: DragEvent, block: DragBlock) => {
    setDragged(block);
    e.dataTransfer.effectAllowed = block.kind === "preset" ? "copy" : "move";
    e.dataTransfer.setData("application/x-azify-flow", JSON.stringify(block));
  };
  return <>
    <PageHeading title={flow.name || "Fluxo"} actions={<Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>} />
    <Section title="Identificação do fluxo" className="mb-4" bodyClassName="pt-3"><label className="block max-w-xl text-xs font-medium">Nome<Input className="mt-1" value={flow.name} onChange={(e) => setFlow({ ...flow, name: e.target.value })} /></label></Section>
    <Section title="Blocos prontos" subtitle="Arraste um bloco para um ponto do fluxo ou clique em Adicionar." className="mb-4" bodyClassName="flex gap-3 overflow-x-auto pt-3">
      {BLOCKS.map((block) => { const M = STEP_META[block.type]; return <div key={block.key} draggable onDragStart={(e) => startDrag(e, { kind: "preset", key: block.key })} onDragEnd={() => { setDragged(null); setOver(null); }} className="flex w-48 shrink-0 cursor-grab items-start gap-2 rounded-xl border bg-background p-3 shadow-sm active:cursor-grabbing">
        <span className={`rounded-lg p-2 ${M.tone}`}><M.icon className="h-4 w-4" /></span>
        <div className="min-w-0"><p className="text-xs font-semibold">{block.label}</p><p className="mt-1 text-[11px] leading-4 text-muted-foreground">{block.detail}</p><button type="button" onClick={() => insertAt(flow.steps.length, block.key)} className="mt-2 text-[11px] font-semibold text-primary hover:underline">+ Adicionar</button></div>
      </div>; })}
    </Section>
    <Section title={`Fluxo visual · ${flow.steps.length} etapas`} subtitle="Arraste para reordenar ou encaixe um bloco entre as etapas." className="mb-4" bodyClassName="overflow-x-auto pt-3">
          <ol className="flex min-h-44 w-max min-w-full items-stretch gap-1 pb-2">
            <li className="w-60 shrink-0 rounded-xl border border-primary/30 bg-primary/5 p-4"><div className="flex h-full flex-col gap-3"><span className="w-fit rounded-lg bg-accent p-2 text-primary"><LogIn className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Entrada</p><p className="mt-1 text-sm font-semibold">{flow.entries.map(entryLabel).join(" ou ") || "Defina uma entrada"}</p><p className="mt-1 text-xs text-muted-foreground">O lead começa o fluxo quando a condição acontece.</p></div><Button size="sm" variant="outline" onClick={() => setShowEntries(!showEntries)}>{showEntries ? "Fechar" : "Editar entrada"}</Button></div></li>
            {Array.from({ length: flow.steps.length + 1 }, (_, i) => <Fragment key={`slot-${i}`}>
              <DropSlot index={i} active={over === i} dragKind={dragged?.kind ?? null} onOver={() => setOver(i)} onLeave={() => setOver((current) => current === i ? null : current)} onDrop={() => dropAt(i)} onAdd={(key) => insertAt(i, key)} />
              {flow.steps[i] && (() => { const s = flow.steps[i]!; const M = STEP_META[s.type]; const active = s.id === sel; return <li key={s.id} draggable onDragStart={(e) => startDrag(e, { kind: "step", id: s.id })} onDragEnd={() => { setDragged(null); setOver(null); }} className={`group flex w-64 shrink-0 cursor-grab flex-col rounded-xl border p-3 shadow-sm transition active:cursor-grabbing ${active ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "bg-background hover:border-primary/40"} ${dragged?.kind === "step" && dragged.id === s.id ? "opacity-40" : ""}`}>
                <button type="button" onClick={() => setSel(s.id)} className="flex w-full min-w-0 flex-1 items-start gap-3 text-left" aria-current={active || undefined}>
                  <span className={`rounded-lg p-2 ${M.tone}`}><M.icon className="h-4 w-4" /></span>
                  <span className="min-w-0"><span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{i + 1}. {M.label}</span><span className="mt-1 block line-clamp-3 text-sm font-medium">{stepSummary(s)}</span></span>
                </button>
                <div className="mt-3 flex shrink-0 items-center justify-between border-t pt-2">
                  <GripVertical className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Mover etapa ${i + 1} para cima`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Mover etapa ${i + 1} para baixo`} disabled={i === flow.steps.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Duplicar etapa ${i + 1}`} onClick={() => { const c = { ...JSON.parse(JSON.stringify(s)), id: newStepId() } as FlowStep; if (flow.steps.length >= FLOW_LIMITS.steps) return void toast.error(`No máximo ${FLOW_LIMITS.steps} etapas`); setSteps(insertFlowStep(flow.steps, c, i + 1)); setSel(c.id); }}><Copy className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Remover etapa ${i + 1}`} onClick={() => { setSteps(flow.steps.filter((x) => x.id !== s.id)); if (active) setSel(null); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>; })()}
            </Fragment>)}
            <li className="flex w-28 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/30 px-4 py-3 text-center text-xs font-medium text-muted-foreground">Fim do fluxo</li>
          </ol>
    </Section>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-4">
        {showEntries && <EntriesEditor entries={flow.entries} onChange={(entries) => setFlow({ ...flow, entries })} />}
        <Section title="Proteções e saída">
          <div className="space-y-3 text-sm">
            <label className="block font-medium">Condições antes de cada envio<Textarea className="mt-1" rows={2} value={flow.guard} onChange={(e) => setFlow({ ...flow, guard: e.target.value })} placeholder="Ex.: só se a proposta ainda estiver nessa etapa e sem resposta" /></label>
            <label className="block font-medium">Quando interromper o fluxo<Textarea className="mt-1" rows={2} value={flow.exit} onChange={(e) => setFlow({ ...flow, exit: e.target.value })} placeholder="Ex.: resposta, reunião, ganho ou perda" /></label>
            <p className="text-xs text-muted-foreground">Sempre valem: descadastro, recusa de contato e, em e-mails de marketing, o aceite do lead.</p>
          </div>
        </Section>
        {problems.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100" role="status"><p className="font-semibold">Antes de enviar para revisão</p><ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={saving} onClick={() => onSave("rascunho")}><Save className="mr-2 h-4 w-4" />Salvar rascunho</Button><Button disabled={saving || problems.length > 0} onClick={() => onSave("em_revisao")}><Check className="mr-2 h-4 w-4" />Enviar para revisão</Button></div>
      </div>
      <div className="xl:sticky xl:top-4">
        {!step ? <Section title="Etapa"><p className="text-sm text-muted-foreground">Selecione uma etapa para editar, ou adicione uma com o botão +.</p></Section>
          : <StepEditor key={step.id} step={step} flow={flow} onChange={updateStep} />}
      </div>
    </div>
  </>;
}

function DropSlot({ index, active, dragKind, onOver, onLeave, onDrop, onAdd }: { index: number; active: boolean; dragKind: DragBlock["kind"] | null; onOver: () => void; onLeave: () => void; onDrop: () => void; onAdd: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  return <li
    aria-label={`Encaixar bloco na posição ${index + 1}`}
    onDragOver={(e) => { if (!dragKind) return; e.preventDefault(); e.dataTransfer.dropEffect = dragKind === "preset" ? "copy" : "move"; onOver(); }}
    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) onLeave(); }}
    onDrop={(e) => { e.preventDefault(); if (dragKind) onDrop(); }}
    className={`flex shrink-0 flex-col items-center justify-center rounded-xl border-2 border-dashed transition ${open ? "w-56" : "w-16"} ${active ? "border-primary bg-primary/10" : dragKind ? "border-primary/30 bg-primary/5" : "border-transparent"}`}
  >
    {active && <span className="mb-2 text-center text-[10px] font-semibold text-primary">Soltar aqui</span>}
    {open ? <div className="flex flex-wrap items-center justify-center gap-1 rounded-xl border bg-card p-2 shadow-lg">
      {BLOCKS.map((block) => { const M = STEP_META[block.type]; return <Button key={block.key} size="sm" variant="ghost" className="h-7" onClick={() => { onAdd(block.key); setOpen(false); }}><M.icon className="mr-1 h-3.5 w-3.5" />{block.label}</Button>; })}
      <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Fechar" onClick={() => setOpen(false)}><X className="h-3.5 w-3.5" /></Button>
    </div> : <button type="button" onClick={() => setOpen(true)} className="flex h-6 w-6 items-center justify-center rounded-full border bg-card text-muted-foreground hover:border-primary hover:text-primary" aria-label={`Adicionar etapa na posição ${index + 1}`}><Plus className="h-3.5 w-3.5" /></button>}
  </li>;
}

function EntriesEditor({ entries, onChange }: { entries: Entry[]; onChange: (e: Entry[]) => void }) {
  const tenant = useActiveTenant();
  const listsFn = useServerFn(listSavedLists);
  const lists = useQuery({ queryKey: ["saved-lists", tenant.id], queryFn: () => listsFn({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const [adding, setAdding] = useState<TriggerKey | "">("");
  const set = (i: number, e: Entry) => onChange(entries.map((x, k) => (k === i ? e : x)));
  return <Section title={`Entradas · ${entries.length}`}>
    <p className="mb-3 text-xs text-muted-foreground">O lead entra no fluxo quando acontece qualquer uma destas entradas.</p>
    <div className="space-y-2">
      {entries.map((e, i) => { const t = triggerDef(e.trigger)!; return (
        <div key={i} className="rounded-xl border p-3 text-sm">
          <div className="flex items-start gap-2">
            <LogIn className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1"><p className="font-semibold">{t.label}</p><p className="text-xs text-muted-foreground">{t.detail} · {t.source}</p>{!t.ready && <p className="text-xs text-warning">Integração pendente</p>}</div>
            <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remover entrada ${t.label}`} onClick={() => onChange(entries.filter((_, k) => k !== i))}><X className="h-4 w-4" /></Button>
          </div>
          {t.param && <label className="mt-2 block text-xs font-medium">{t.param.label}
            {t.param.kind === "list" ? <NativeSelect className="mt-1" value={e.param ?? ""} onChange={(ev) => set(i, { ...e, param: ev.target.value })}><option value="">Escolha uma lista…</option>{(lists.data ?? []).map((l) => <option key={l.id} value={l.name}>{l.name} ({l.count})</option>)}</NativeSelect>
              : <Input className="mt-1 h-9" type={t.param.kind === "number" ? "number" : "text"} value={e.param ?? ""} placeholder={t.param.placeholder} onChange={(ev) => set(i, { ...e, param: ev.target.value })} />}
          </label>}
        </div>); })}
    </div>
    {entries.length < FLOW_LIMITS.entries && <div className="mt-3 flex gap-2">
      <NativeSelect value={adding} onChange={(e) => setAdding(e.target.value as TriggerKey)} aria-label="Nova entrada"><option value="">Adicionar entrada…</option>{TRIGGERS.filter((t) => !entries.some((e) => e.trigger === t.key) || t.param).map((t) => <option key={t.key} value={t.key}>{t.area} · {t.label}{t.ready ? "" : " (pendente)"}</option>)}</NativeSelect>
      <Button variant="outline" disabled={!adding} onClick={() => { if (!adding) return; onChange([...entries, { trigger: adding, ...(triggerDef(adding)?.param ? { param: "" } : {}) }]); setAdding(""); }}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
    </div>}
  </Section>;
}

function StepEditor({ step, flow, onChange }: { step: FlowStep; flow: AutomationFlow; onChange: (s: FlowStep) => void }) {
  const vars = sampleVars(flow);
  const render = useEmailRenderer();
  if (step.type === "wait") return <Section title="Espera">
    <div className="flex flex-wrap items-center gap-2 text-sm">Esperar
      <Input type="number" min={1} max={365} className="h-9 w-24" value={step.amount} onChange={(e) => onChange({ ...step, amount: Number(e.target.value) })} aria-label="Quantidade" />
      <NativeSelect value={step.unit} onChange={(e) => onChange({ ...step, unit: e.target.value as WaitUnit })} className="w-auto" aria-label="Unidade">{WAIT_UNITS.map((u) => <option key={u}>{u}</option>)}</NativeSelect>
      antes da próxima etapa.
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Dias úteis contam de segunda a sexta.</p>
  </Section>;
  if (step.type === "whatsapp") return <Section title="WhatsApp">
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 text-sm">
        <label className="block font-medium">Mensagem<Textarea className="mt-1" rows={8} value={step.text} onChange={(e) => onChange({ ...step, text: e.target.value })} /></label>
        <div><p className="font-medium">Botões de resposta <span className="font-normal text-muted-foreground">(até {FLOW_LIMITS.buttons}, 20 caracteres)</span></p>
          <div className="mt-1 space-y-1.5">{step.buttons.map((b, i) => <div key={i} className="flex gap-2"><Input maxLength={20} value={b} onChange={(e) => onChange({ ...step, buttons: step.buttons.map((x, k) => (k === i ? e.target.value : x)) })} aria-label={`Botão ${i + 1}`} /><Button size="icon" variant="ghost" aria-label={`Remover botão ${i + 1}`} onClick={() => onChange({ ...step, buttons: step.buttons.filter((_, k) => k !== i) })}><X className="h-4 w-4" /></Button></div>)}</div>
          {step.buttons.length < FLOW_LIMITS.buttons && <Button size="sm" variant="outline" className="mt-2" onClick={() => onChange({ ...step, buttons: [...step.buttons, ""] })}><Plus className="mr-1 h-4 w-4" />Botão</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Variáveis: {FLOW_VARS.map((v) => `{{${v}}}`).join(", ")}. Quando o fluxo for ativado, sai pelo número da empresa; se a Z-API recusar botões, eles vão como opções numeradas.</p>
      </div>
      <div><p className="mb-2 text-xs text-muted-foreground">Prévia</p><WhatsAppPreview text={fillVars(step.text, vars)} buttons={step.buttons.filter(Boolean)} /></div>
    </div>
  </Section>;
  return <EmailStepEditor step={step} vars={vars} render={render} onChange={onChange} />;
}

/** Mesmo editor e layout de E-mail → Transacionais; dá para partir de um modelo de e-mail já salvo. */
function EmailStepEditor({ step, vars, render, onChange }: { step: EmailStep; vars: Record<string, string>; render: (b: SimpleEmail, pre?: string) => string; onChange: (s: FlowStep) => void }) {
  const tenant = useActiveTenant();
  const overview = useServerFn(emailOverview);
  const tpls = useQuery({ queryKey: ["email", tenant.id], queryFn: () => overview({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const simple = ((tpls.data?.templates ?? []) as { id: string; name: string; kind: string; current_version: number; versions: { version: number; mode: string; subject: string; preheader: string | null; blocks: unknown }[] }[])
    .map((t) => ({ t, v: t.versions.find((x) => x.version === t.current_version) })).filter((x) => x.v?.mode === "simple");
  const html = render(fillBlocks(step.blocks, vars), fillVars(step.preheader, vars));
  return <Section title="E-mail" subtitle="Mesmo modelo dos e-mails transacionais">
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <NativeSelect value={step.kind} onChange={(e) => onChange({ ...step, kind: e.target.value as EmailStep["kind"] })} className="w-auto" aria-label="Tipo"><option value="transacional">Operação (sem promoção)</option><option value="marketing">Marketing (exige aceite)</option></NativeSelect>
        {simple.length > 0 && <NativeSelect value="" onChange={(e) => { const x = simple.find((s) => s.t.id === e.target.value); if (x?.v) { onChange({ ...step, subject: x.v.subject, preheader: x.v.preheader ?? "", blocks: (x.v.blocks as SimpleEmail) ?? {} }); toast.success(`Conteúdo de "${x.t.name}" copiado`); } }} className="w-auto" aria-label="Partir de um modelo salvo"><option value="">Partir de um modelo salvo…</option>{simple.map((s) => <option key={s.t.id} value={s.t.id}>{s.t.kind === "transacional" ? "Transacional" : "Marketing"} · {s.t.name}</option>)}</NativeSelect>}
      </div>
      <Input placeholder="Assunto" value={step.subject} onChange={(e) => onChange({ ...step, subject: e.target.value })} aria-label="Assunto" />
      <Input placeholder="Pré-cabeçalho (texto de prévia)" value={step.preheader} onChange={(e) => onChange({ ...step, preheader: e.target.value })} aria-label="Pré-cabeçalho" />
      <SimpleEmailFields value={step.blocks} onChange={(blocks) => onChange({ ...step, blocks })} />
      <p className="text-xs text-muted-foreground">Variáveis: {FLOW_VARS.map((v) => `{{${v}}}`).join(", ")}. A prévia usa dados ilustrativos e a marca de Configurações → Marca.</p>
      <EmailPreviewFrame html={html} subject={fillVars(step.subject, vars)} height={520} />
    </div>
  </Section>;
}

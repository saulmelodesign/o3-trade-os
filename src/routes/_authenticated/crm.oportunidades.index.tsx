import {initialRevenue,moneyTotals} from '@/lib/crm-display';
import {SortSelect} from '@/components/revenue/sort-select';
import {OwnerSelect} from '@/components/revenue/owner-select';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LayoutGrid, List, Search as SearchIcon, Download, Plus, Clock, MoreHorizontal } from "lucide-react";
import { createDeal, createLead, listDeals } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useRows } from "@/hooks/use-rows";
import { PERIODS, formatBRL, type Period } from "@/lib/crm-core";
import { csvSafe } from "@/lib/revenue-core";
import { EmptyState, ErrorState, LoadingState } from "@/components/revenue/states";
import { Page, PageHeading, Badge, Initials, relDays } from "@/components/revenue/page";
import { CrmTabs } from "@/components/revenue/crm-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { KanbanNavigator, useKanbanScroller } from "@/components/revenue/kanban-drag";
import { useDealStageGate } from "@/components/revenue/deal-stage-gate";
import { ShieldCheck } from "lucide-react";

type Search = { period: Period; status: "open" | "all"; view: "kanban" | "table" };
export const Route = createFileRoute("/_authenticated/crm/oportunidades/")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    period: (PERIODS.some((p) => p.value === s.period) ? s.period : "all") as Period,
    status: s.status === "open" ? "open" : "all",
    view: s.view === "table" ? "table" : "kanban",
  }),
  head: () => ({ meta: [{ title: "CRM e oportunidades — Azify Revenue" }, { name: "description", content: "Pipeline de oportunidades em quadro ou lista." }, { property: "og:title", content: "CRM e oportunidades — Azify Revenue" }, { property: "og:description", content: "Pipeline de oportunidades." }] }),
  component: Deals,
});

const DOT = ["bg-primary", "bg-secondary-foreground", "bg-warning", "bg-destructive", "bg-success", "bg-muted-foreground"];
function sourceTone(s?: string | null): "blue" | "purple" | "green" | "orange" {
  const v = (s ?? "").toLowerCase();
  return v.includes("abm") ? "purple" : v.includes("indica") ? "orange" : v.includes("evento") || v.includes("webinar") ? "green" : "blue";
}

function Deals() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const fn = useServerFn(listDeals);
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [stage, setStage] = useState("all");
  const [pipelineId,setPipelineId]=useState(""); const [sort,setSort]=useState("newest");const [owner,setOwner]=useState("");
  const pipelineStorageKey = `azify:crm:pipeline:${tenant.id}`;
  useEffect(() => {
    setPipelineId(window.localStorage.getItem(pipelineStorageKey) ?? "");
    setStage("all");
  }, [pipelineStorageKey]);
  useEffect(() => {
    if (search.view === "kanban" && pipelineId === "all") {
      setPipelineId("");
      window.localStorage.removeItem(pipelineStorageKey);
    }
  }, [pipelineId, pipelineStorageKey, search.view]);
  const [newOpen, setNewOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const board = useKanbanScroller(!!dragId);
  const stageGate = useDealStageGate();
  const key = ["deals", tenant.id, search.period, search.status,pipelineId,search.view,sort];
  const q = useQuery({ queryKey: key, queryFn: () => fn({ data: { tenantId: tenant.id, period: search.period, status: search.status, pipelineId: pipelineId || null, sort } }) });
  const refreshDealViews = () => {
    for (const prefix of ["deals", "dashboard", "dashboard-insights", "report", "forecast-board"])
      void qc.invalidateQueries({ queryKey: [prefix, tenant.id] });
  };

  /** Move na hora (otimista) e desfaz se o servidor recusar. */
  async function onDrop(dealId: string, stageId: string) {
    setDragId(null); setOverStage(null);
    const prev = q.data;
    const deal = prev?.rows.find((d) => d.id === dealId);
    if (!prev || !deal || deal.stage_id === stageId) return;
    const st = prev.stages.find((s) => s.id === stageId);
    qc.setQueryData(key, { ...prev, rows: prev.rows.map((d) => d.id === dealId ? { ...d, stage_id: stageId, stage: st ? { ...(d.stage as object), id: st.id, name: st.name } as typeof d.stage : d.stage } : d) });
    // Regra de movimentação: se a etapa exige propriedades (ou motivo de perda), o modal pede antes de mover.
    try {
      const moved = st ? await stageGate.request({ id: dealId, title: deal.title, loss_reason: (deal as { loss_reason?: string | null }).loss_reason }, st, refreshDealViews) : false;
      if (moved) toast.success(`Movida para ${st?.name ?? "nova etapa"}`);
      else qc.setQueryData(key, prev);
    }
    catch (e) { qc.setQueryData(key, prev); toast.error((e as Error).message); }
  }
  const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const rows = (q.data?.rows ?? []).filter((d) => (!owner||d.owner_id===owner) && (stage === "all" || d.stage_id === stage) && (!term || norm(`${d.title} ${(d.company as { name?: string } | null)?.name ?? ""} ${(d.contact as { name?: string } | null)?.name ?? ""}`).includes(norm(term))));
  const stages = (q.data?.stages ?? []).filter((s) => (search.status === "all" || !s.is_closed) && (stage === "all" || s.id === stage));
  function exportCsv() {
    const csv = ["oportunidade,empresa,contato,etapa,responsavel,setup,mrr,receita_inicial", ...rows.map((d) => [d.title, (d.company as { name?: string } | null)?.name ?? "", (d.contact as { name?: string } | null)?.name ?? "", (d.stage as { name?: string } | null)?.name ?? "", d.owner_name ?? "", String(d.setup_amount??""),String(d.mrr_amount??""),String(initialRevenue(d)??"")].map(csvSafe).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "oportunidades.csv"; a.click();
  }

  return (
    <Page>
      <PageHeading title="CRM e oportunidades" subtitle="Cada conversa tem contexto. Cada oportunidade, um próximo passo."
        actions={<><Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" />Exportar</Button><Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />Nova oportunidade</Button></>} />
      <CrmTabs deals={q.data?.total} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-3 sm:w-56">
          <SearchIcon className="h-4 w-4 text-muted-foreground" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar contato ou empresa..." aria-label="Buscar oportunidade" className="min-w-0 flex-1 bg-transparent text-[12px] outline-none" />
        </label>
        <select aria-label="Pipeline" value={pipelineId && (pipelineId === "all" || q.data?.pipelines.some((p) => p.id === pipelineId)) ? pipelineId : q.data?.pipelineId ?? ""} onChange={e=>{const next=e.target.value;setPipelineId(next);setStage("all");window.localStorage.setItem(pipelineStorageKey,next);}} className="h-10 rounded-lg border bg-card px-3 text-sm">{search.view==='table'&&<option value="all">Todos os pipelines</option>}{q.data?.pipelines.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><SortSelect value={sort} onChange={setSort} amount/><OwnerSelect filter onChange={setOwner}/><select aria-label="Etapa" value={stage} onChange={(e) => setStage(e.target.value)} className="h-10 rounded-lg border bg-card px-3 text-[12px]">
          <option value="all">Todas as etapas</option>
          {(q.data?.stages ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Status" value={search.status} onChange={(e) => navigate({ search: { ...search, status: e.target.value as Search["status"] } })} className="h-10 rounded-lg border bg-card px-3 text-[12px]">
          <option value="all">Todos os negócios</option><option value="open">Somente abertos</option>
        </select>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[12px] text-muted-foreground" data-testid="list-total">{rows.length} negócios · Setup {formatBRL(moneyTotals(rows).setup)} · MRR {formatBRL(moneyTotals(rows).mrr)} · Receita inicial {formatBRL(moneyTotals(rows).initial)}{moneyTotals(rows).incomplete>0?` · ${moneyTotals(rows).incomplete} com valores incompletos`:""}</span>
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5">
            <button aria-label="Quadro" aria-pressed={search.view === "kanban"} onClick={() => {if(pipelineId==='all'){setPipelineId('');window.localStorage.removeItem(pipelineStorageKey);}navigate({ search: { ...search, view: "kanban" } });}} className={cn("rounded-md p-2", search.view === "kanban" && "bg-card shadow-sm")}><LayoutGrid className="h-4 w-4" /></button>
            <button aria-label="Lista" aria-pressed={search.view === "table"} onClick={() => navigate({ search: { ...search, view: "table" } })} className={cn("rounded-md p-2", search.view === "table" && "bg-card shadow-sm")}><List className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : search.view === "kanban" ? (
        <>
          <div ref={board.ref} id="kanban" className="flex gap-4 overflow-x-auto pb-16">
            {stages.map((s, si) => {
              const items = rows.filter((d) => d.stage_id === s.id);
              return (
                <div key={s.id} className={cn("w-[245px] shrink-0 rounded-[11px] border bg-muted/50 p-3 transition-colors", dragId && "border-dashed", overStage === s.id && "border-primary bg-primary/5 ring-2 ring-primary/30")} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (overStage !== s.id) setOverStage(s.id); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage(null); }} onDrop={(e) => { e.preventDefault(); void onDrop(e.dataTransfer.getData("text/plain"), s.id); }}>
                  <div className="mb-4 px-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold"><span className="flex items-center gap-2"><i className={cn("h-1.5 w-1.5 rounded-full", DOT[si % DOT.length])} />{s.name}</span><span className="font-normal text-muted-foreground">{items.length}</span></div>
                    <p className="mt-1.5 text-[10px] text-muted-foreground">Setup {formatBRL(moneyTotals(items).setup)} · MRR {formatBRL(moneyTotals(items).mrr)}</p>
                  </div>
                  <div className="min-h-16 space-y-2.5">
                    {overStage === s.id && !items.some((d) => d.id === dragId) && <div className="rounded-[10px] border-2 border-dashed border-primary/40 py-6 text-center text-[10px] text-primary">Soltar aqui</div>}
                    {items.map((d) => {
                      const c = d.contact as { name: string } | null;
                      const co = d.company as { name: string } | null;
                      return (
                        <Link key={d.id} to="/crm/oportunidades/$id" params={{ id: d.id }} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", d.id); setDragId(d.id); }} onDragEnd={() => { setDragId(null); setOverStage(null); }} className={cn("block cursor-grab rounded-[10px] border bg-card p-4 shadow-sm transition hover:-translate-y-px hover:shadow-md active:cursor-grabbing", dragId === d.id && "opacity-40")}>
                          <div className="flex items-center justify-between"><Badge tone={sourceTone(d.source)}>{d.source || "Cadastro manual"}</Badge><MoreHorizontal className="h-4 w-4 text-muted-foreground" /></div>
                          <p className="mt-3 text-[12px] font-semibold">{co?.name ?? d.title}</p>
                          <p className="text-[10px] text-muted-foreground">{co?.name ? d.title : "—"}</p>
                          <div className="mt-3 space-y-1 text-xs"><p>Setup <strong>{formatBRL(d.setup_amount)}</strong></p><p>MRR <strong>{formatBRL(d.mrr_amount)}/mês</strong></p><p className="font-semibold text-primary">Receita inicial {formatBRL(initialRevenue(d))}</p></div>
                          <ComplianceTag info={q.data?.compliance?.[d.id]} inStage={/compliance/i.test(s.name)} />
                          <div className="mt-3 flex items-center gap-2 text-[11px]"><Initials name={c?.name ?? "?"} className="h-7 w-7 text-[10px]" />{c?.name ?? "—"}</div>
                          <div className="mt-3 flex items-center justify-between border-t pt-3 text-[9px] text-muted-foreground">
                            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{relDays(d.updated_at ?? d.created_at)}</span>
                            <Initials name={d.owner_name ?? "?"} className="h-6 w-6 text-[9px]" />
                          </div>
                        </Link>
                      );
                    })}
                    <button onClick={() => setNewOpen(true)} className="w-full rounded-lg border border-dashed py-2 text-[10px] text-muted-foreground hover:bg-card hover:text-primary">+ Adicionar oportunidade</button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">Receita inicial = setup + um mês de MRR. Arraste os cartões ou abra uma oportunidade para alterar sua etapa.</p>
        </>
      ) : !rows.length ? <EmptyState title="Nenhuma oportunidade">Use “Nova oportunidade”.</EmptyState> : (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <table className="w-full text-[12px]">
            <thead className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3">Oportunidade</th><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Contato</th><th className="px-4 py-3">Etapa</th><th className="px-4 py-3">Responsável</th><th className="px-4 py-3 text-right">Setup</th><th className="px-4 py-3 text-right">MRR / mês</th><th className="px-4 py-3 text-right">Receita inicial</th></tr></thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="px-5 py-3"><Link to="/crm/oportunidades/$id" params={{ id: d.id }} className="font-semibold text-primary hover:underline">{d.title}</Link></td>
                  <td className="px-4 py-3">{(d.company as { name: string } | null)?.name ?? "—"}</td>
                  <td className="px-4 py-3">{(d.contact as { name: string } | null)?.name ?? "—"}</td>
                  <td className="px-4 py-3"><Badge tone="blue">{(d.stage as { name: string } | null)?.name}</Badge></td>
                  <td className="px-4 py-3">{d.owner_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right">{formatBRL(d.setup_amount)}</td><td className="px-4 py-3 text-right">{formatBRL(d.mrr_amount)}</td><td className="px-4 py-3 text-right font-semibold">{formatBRL(initialRevenue(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <NewDealDialog pipelineId={q.data?.pipelineId??undefined} open={newOpen} onOpenChange={setNewOpen} />
      {stageGate.dialog}
      {search.view === "kanban" && <KanbanNavigator el={board.el} />}
    </Page>
  );
}

const COMPLIANCE_TONE: Record<string, string> = { approved: "bg-success/10 text-success", rejected: "bg-destructive/10 text-destructive", open: "bg-warning/15 text-warning-foreground" };
/** Selo do compliance no card: a oportunidade segue no pipe de vendas enquanto Operações analisa. */
function ComplianceTag({ info, inStage }: { info?: { caseId: string; stage: string; status: string }; inStage: boolean }) {
  if (!info && !inStage) return null;
  return (
    <p className={cn("mt-3 flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium", info ? COMPLIANCE_TONE[info.status] ?? "bg-muted text-muted-foreground" : "bg-muted text-muted-foreground")}>
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">Compliance: {info ? info.stage : "aguardando início da análise"}</span>
    </p>
  );
}

function NewDealDialog({ open, onOpenChange,pipelineId }: {pipelineId?:string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const tenant = useActiveTenant();
  const create = useServerFn(createDeal);
  const lead = useServerFn(createLead);
  const [newLead, setNewLead] = useState(false);
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 }, open);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nova oportunidade</DialogTitle></DialogHeader>
        <form id="new-deal" className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          setBusy(true);
          try {
            // Lead novo: cadastra (ou reaproveita pelo telefone/e-mail) e já abre a oportunidade nele.
            const contactId = newLead ? (await lead({ data: { tenantId: tenant.id, name: f.leadName, companyName: f.companyName, phone: f.phone, email: f.email, source: "Cadastro manual" } })).id : f.contactId;
            const r = await create({ data: { tenantId: tenant.id, contactId, title: f.title, setup:f.setup,mrr:f.mrr,ownerId:f.ownerId,pipelineId, expectedCloseAt: f.close || null } });
            toast.success("Oportunidade criada"); qc.invalidateQueries(); onOpenChange(false);
            navigate({ to: "/crm/oportunidades/$id", params: { id: r.id } });
          } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
        }}>
          <div className="flex items-center justify-between"><Label htmlFor={newLead ? "d-lead" : "d-contact"}>Lead</Label><button type="button" onClick={() => setNewLead(!newLead)} className="text-xs font-medium text-primary hover:underline">{newLead ? "Escolher lead existente" : "+ Cadastrar lead novo"}</button></div>
          {newLead ? (
            <div className="grid gap-3 rounded-lg border p-3">
              <Input id="d-lead" name="leadName" required placeholder="Nome do lead *" aria-label="Nome do lead" />
              <div className="grid grid-cols-2 gap-3"><Input name="companyName" placeholder="Empresa" aria-label="Empresa" /><Input name="phone" placeholder="Telefone" aria-label="Telefone" /></div>
              <Input name="email" type="email" placeholder="E-mail" aria-label="E-mail" />
            </div>
          ) : (
            <select id="d-contact" name="contactId" required className="h-10 w-full rounded-lg border bg-card px-3 text-sm">
              <option value="">Selecione…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <div><Label htmlFor="d-title">Título</Label><Input id="d-title" name="title" required placeholder="Ex.: Assistente inteligente de vendas" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="d-setup">Setup (R$)</Label><Input id="d-setup" name="setup" type="number" min="0" step="0.01" /></div><div><Label htmlFor="d-mrr">MRR mensal (R$)</Label><Input id="d-mrr" name="mrr" type="number" min="0" step="0.01" /></div><OwnerSelect/>
            <div><Label htmlFor="d-close">Previsão de fechamento</Label><Input id="d-close" name="close" type="date" /></div>
          </div>
        </form>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button type="submit" form="new-deal" disabled={busy}>Criar oportunidade</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

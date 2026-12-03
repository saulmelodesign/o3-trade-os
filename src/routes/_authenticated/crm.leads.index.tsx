import {SortSelect} from '@/components/revenue/sort-select';
import {archiveLead} from '@/lib/lead-archive.functions';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { EngagementBadge, useLeadEngagement } from "@/components/revenue/lead-engagement";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Download } from "lucide-react";
import { PageHeading } from "@/components/revenue/page";
import { CrmTabs } from "@/components/revenue/crm-tabs";
import { csvSafe } from "@/lib/revenue-core";
import { toast } from "sonner";
import { createDeal, createLead, listLeads } from "@/lib/crm.functions";
import { OwnerSelect } from "@/components/revenue/owner-select";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, type Period } from "@/lib/crm-core";
import { EmptyState, ErrorState, LoadingState } from "@/components/revenue/states";
import { FilterChip } from "@/components/revenue/filter-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Search = { q: string; period: Period; page: number };
export const Route = createFileRoute("/_authenticated/crm/leads/")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s.q === "string" ? s.q : "",
    period: (PERIODS.some((p) => p.value === s.period) ? s.period : "all") as Period,
    page: Math.max(0, Number(s.page) || 0),
  }),
  head: () => ({ meta: [{ title: "Leads — Azify Revenue" }, { name: "description", content: "Base de leads da empresa." }] }),
  component: Leads,
});

function exportCsv(rows: { name: string; role: string | null; source_last: string | null; score: number | null; company: unknown }[]) {
  const csv = ["nome,empresa,cargo,origem,score", ...rows.map((c) => [c.name, (c.company as { name?: string } | null)?.name ?? "", c.role ?? "", c.source_last ?? "", String(c.score ?? "")].map(csvSafe).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "leads.csv"; a.click();
}

function Leads() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const fn = useServerFn(listLeads);
  const [open, setOpen] = useState(false);const [sort,setSort]=useState("newest");const [archived,setArchived]=useState(false);const archive=useServerFn(archiveLead);const listQc=useQueryClient();
  const q = useQuery({ queryKey: ["leads", tenant.id, search,sort,archived], queryFn: () => fn({ data: { tenantId: tenant.id, ...search,sort,archived } }) });
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1;
  const eng = useLeadEngagement((q.data?.rows ?? []).map((c) => c.id));

  return (
    <div className="px-4 py-6 md:px-8 md:py-8">
      <PageHeading title="Leads na base" subtitle="Cada pessoa é um único cadastro, identificado por telefone ou e-mail." actions={<><Button variant="outline" onClick={() => exportCsv(q.data?.rows ?? [])}><Download className="h-4 w-4" /> Exportar leads</Button><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Novo lead</Button></>} />
      <CrmTabs leads={q.data?.total} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form onSubmit={(e) => { e.preventDefault(); navigate({ search: { ...search, q: String(new FormData(e.currentTarget).get("q") ?? ""), page: 0 } }); }}>
          <Input name="q" defaultValue={search.q} key={search.q} placeholder="Buscar por nome" className="h-9 w-64 bg-card" aria-label="Buscar leads" />
        </form>
        <select aria-label="Período" value={search.period} onChange={(e) => navigate({ search: { ...search, period: e.target.value as Period, page: 0 } })} className="h-9 rounded-lg border bg-card px-3 text-sm">
          {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <SortSelect value={sort} onChange={v=>{setSort(v);navigate({search:{...search,page:0}});}}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archived} onChange={e=>{setArchived(e.target.checked);navigate({search:{...search,page:0}});}}/>Excluídos</label>{search.q && <FilterChip label={`Nome: ${search.q}`} onRemove={() => navigate({ search: { ...search, q: "", page: 0 } })} />}
        {search.period !== "all" && <FilterChip label={PERIODS.find((p) => p.value === search.period)!.label} onRemove={() => navigate({ search: { ...search, period: "all", page: 0 } })} />}
      </div>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : !q.data?.rows.length ? <EmptyState title="Nenhum lead encontrado" /> : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <p className="border-b px-4 py-2 text-xs text-muted-foreground" data-testid="list-total">{q.data.total} leads</p>
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">Nome</th><th className="px-4 py-2">Empresa</th><th className="px-4 py-2">Cargo</th><th className="px-4 py-2">Origem</th><th className="px-4 py-2 text-right">Score</th><th className="px-4 py-2">Engajamento</th><th className="px-4 py-2">Ações</th></tr></thead>
            <tbody>
              {q.data.rows.map((c) => {
                const co = c.company as { name: string } | null;
                return (
                  <tr key={c.id} className="border-t hover:bg-muted/30">
                    <td className="px-4 py-2"><Link to="/crm/leads/$id" params={{ id: c.id }} className="font-medium text-primary hover:underline">{c.name}</Link></td>
                    <td className="px-4 py-2">{co?.name ?? "—"}</td>
                    <td className="px-4 py-2">{c.role ?? "—"}</td>
                    <td className="px-4 py-2">{c.source_last ?? "—"}</td>
                    <td className="px-4 py-2 text-right">{c.score}</td><td className="px-4 py-2">{eng.data?.[c.id] ? <EngagementBadge score={eng.data[c.id].score} label={eng.data[c.id].label} tone={eng.data[c.id].tone} /> : <span className="text-xs text-muted-foreground">{eng.isLoading ? "…" : "—"}</span>}</td><td className="px-4 py-2"><Button size="sm" variant="ghost" onClick={async()=>{if(!window.confirm(archived?"Restaurar este lead?":"Excluir este lead da base ativa? O histórico será preservado e você poderá restaurá-lo em Excluídos."))return;try{await archive({data:{tenantId:tenant.id,id:c.id,restore:archived}});await listQc.invalidateQueries();toast.success(archived?"Lead restaurado":"Lead excluído da base ativa");}catch(e){toast.error((e as Error).message);}}}>{archived?"Restaurar":"Excluir lead"}</Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-4 py-2 text-xs">
            <span>Página {search.page + 1} de {pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={search.page === 0} onClick={() => navigate({ search: { ...search, page: search.page - 1 } })}>Anterior</Button>
              <Button size="sm" variant="outline" disabled={search.page + 1 >= pages} onClick={() => navigate({ search: { ...search, page: search.page + 1 } })}>Próxima</Button>
            </div>
          </div>
        </div>
      )}
      <NewLeadDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function NewLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(createLead);
  const newDeal = useServerFn(createDeal);
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const [saving, setSaving] = useState(false);
  const [withDeal, setWithDeal] = useState(true);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setSaving(true);
    try {
      const { dealTitle, setup, mrr, ownerId, close, ...lead } = f;
      const r = await fn({ data: { tenantId: tenant.id, ...lead } });
      // Lead com oportunidade: abre o negócio no pipeline padrão já ligado ao lead (novo ou existente).
      const d = withDeal
        ? await newDeal({ data: { tenantId: tenant.id, contactId: r.id, title: dealTitle || `${f.companyName || f.name} — oportunidade`, setup, mrr, ownerId, expectedCloseAt: close || null } }).catch((err: Error) => { toast.error(`Lead salvo, mas a oportunidade não foi criada: ${err.message}`); return null; })
        : null;
      qc.invalidateQueries();
      onOpenChange(false);
      toast[r.existing ? "info" : "success"](r.existing ? `Este telefone/e-mail já pertence a um lead${d ? "; a oportunidade foi criada nele" : ""}.` : d ? "Lead e oportunidade criados" : "Lead cadastrado");
      if (d) navigate({ to: "/crm/oportunidades/$id", params: { id: d.id } });
      else navigate({ to: "/crm/leads/$id", params: { id: r.id } });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Novo lead</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <Field name="name" label="Nome *" required />
          <div className="grid grid-cols-2 gap-3"><Field name="companyName" label="Empresa" /><Field name="role" label="Cargo" /></div>
          <div className="grid grid-cols-2 gap-3"><Field name="phone" label="Telefone" placeholder="(11) 99999-0000" /><Field name="email" label="E-mail" type="email" /></div>
          <Field name="source" label="Origem" placeholder="Ex.: Evento, Indicação" />
          <label className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm font-medium">
            <input type="checkbox" checked={withDeal} onChange={(e) => setWithDeal(e.target.checked)} className="h-4 w-4 accent-primary" />
            Criar oportunidade junto
          </label>
          {withDeal && (
            <div className="grid gap-3 rounded-lg border p-3">
              <Field name="dealTitle" label="Título da oportunidade" placeholder="Se vazio: empresa — oportunidade" />
              <div className="grid grid-cols-2 gap-3"><Field name="setup" label="Setup (R$)" type="number" min="0" step="0.01" /><Field name="mrr" label="MRR mensal (R$)" type="number" min="0" step="0.01" /></div>
              <div className="grid grid-cols-2 gap-3"><OwnerSelect /><Field name="close" label="Previsão de fechamento" type="date" /></div>
            </div>
          )}
          <DialogFooter><Button type="submit" disabled={saving}>{saving ? "Salvando…" : withDeal ? "Salvar lead e oportunidade" : "Salvar lead"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="grid gap-1.5"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...rest} /></div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LayoutGrid, Table2 } from "lucide-react";
import { listDeals, updateDeal } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, formatBRL, type Period } from "@/lib/crm-core";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { FilterChip } from "@/components/revenue/filter-chip";
import { cn } from "@/lib/utils";

type Search = { period: Period; status: "open" | "all"; view: "kanban" | "table" };
export const Route = createFileRoute("/_authenticated/crm/oportunidades/")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    period: (PERIODS.some((p) => p.value === s.period) ? s.period : "all") as Period,
    status: s.status === "open" ? "open" : "all",
    view: s.view === "table" ? "table" : "kanban",
  }),
  head: () => ({ meta: [{ title: "Oportunidades — Azify Revenue" }, { name: "description", content: "Pipeline de oportunidades em Kanban ou tabela." }] }),
  component: Deals,
});

function Deals() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const fn = useServerFn(listDeals);
  const move = useServerFn(updateDeal);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["deals", tenant.id, search.period, search.status], queryFn: () => fn({ data: { tenantId: tenant.id, period: search.period, status: search.status } }) });

  async function onDrop(dealId: string, stageId: string) {
    try { await move({ data: { tenantId: tenant.id, id: dealId, stageId } }); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
  }

  const stages = (q.data?.stages ?? []).filter((s) => search.status === "all" || !s.is_closed);
  return (
    <div className="p-6">
      <PageTitle
        title="Oportunidades"
        subtitle={q.data ? `${q.data.total} negócios · ${formatBRL(q.data.amount)}` : undefined}
        actions={
          <div className="inline-flex rounded-lg border bg-card p-0.5">
            <button aria-label="Kanban" aria-pressed={search.view === "kanban"} onClick={() => navigate({ search: { ...search, view: "kanban" } })} className={cn("rounded-md p-1.5", search.view === "kanban" && "bg-primary text-primary-foreground")}><LayoutGrid className="h-4 w-4" /></button>
            <button aria-label="Tabela" aria-pressed={search.view === "table"} onClick={() => navigate({ search: { ...search, view: "table" } })} className={cn("rounded-md p-1.5", search.view === "table" && "bg-primary text-primary-foreground")}><Table2 className="h-4 w-4" /></button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label="Status" value={search.status} onChange={(e) => navigate({ search: { ...search, status: e.target.value as Search["status"] } })} className="h-9 rounded-lg border bg-card px-3 text-sm">
          <option value="all">Todos os negócios</option><option value="open">Somente abertos</option>
        </select>
        <select aria-label="Período" value={search.period} onChange={(e) => navigate({ search: { ...search, period: e.target.value as Period } })} className="h-9 rounded-lg border bg-card px-3 text-sm">
          {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        {search.status === "open" && <FilterChip label="Somente abertos" onRemove={() => navigate({ search: { ...search, status: "all" } })} />}
        {search.period !== "all" && <FilterChip label={PERIODS.find((p) => p.value === search.period)!.label} onRemove={() => navigate({ search: { ...search, period: "all" } })} />}
      </div>
      <p className="sr-only" data-testid="list-total">{q.data?.total}</p>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : !q.data?.rows.length ? <EmptyState title="Nenhuma oportunidade">Crie uma a partir do cadastro de um lead.</EmptyState> : search.view === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {stages.map((s) => {
            const items = q.data!.rows.filter((d) => d.stage_id === s.id);
            return (
              <div key={s.id} className="w-64 shrink-0 rounded-2xl bg-muted/60 p-2" onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e.dataTransfer.getData("text/plain"), s.id)}>
                <div className="mb-2 flex justify-between px-2 pt-1 text-xs font-semibold"><span>{s.name}</span><span className="text-muted-foreground">{items.length} · {formatBRL(items.reduce((a, d) => a + Number(d.amount), 0))}</span></div>
                <div className="space-y-2">
                  {items.map((d) => {
                    const c = d.contact as { name: string } | null;
                    const co = d.company as { name: string } | null;
                    return (
                      <Link key={d.id} to="/crm/oportunidades/$id" params={{ id: d.id }} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", d.id)} className="block rounded-xl border bg-card p-3 text-sm shadow-sm hover:border-primary">
                        <p className="font-medium">{d.title}</p>
                        <p className="text-xs text-muted-foreground">{co?.name ?? "—"} · {c?.name ?? "—"}</p>
                        <p className="mt-2 text-xs font-semibold text-primary">{formatBRL(d.amount)}</p>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">Oportunidade</th><th className="px-4 py-2">Empresa</th><th className="px-4 py-2">Contato</th><th className="px-4 py-2">Etapa</th><th className="px-4 py-2">Responsável</th><th className="px-4 py-2 text-right">Valor</th></tr></thead>
            <tbody>
              {q.data.rows.map((d) => (
                <tr key={d.id} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-2"><Link to="/crm/oportunidades/$id" params={{ id: d.id }} className="font-medium text-primary hover:underline">{d.title}</Link></td>
                  <td className="px-4 py-2">{(d.company as { name: string } | null)?.name ?? "—"}</td>
                  <td className="px-4 py-2">{(d.contact as { name: string } | null)?.name ?? "—"}</td>
                  <td className="px-4 py-2">{(d.stage as { name: string } | null)?.name}</td>
                  <td className="px-4 py-2">{d.owner_name ?? "—"}</td>
                  <td className="px-4 py-2 text-right">{formatBRL(d.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

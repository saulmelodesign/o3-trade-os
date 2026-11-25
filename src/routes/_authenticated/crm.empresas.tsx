import {useState} from 'react';
import {SortSelect} from '@/components/revenue/sort-select';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCompanies } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { EmptyState, ErrorState, LoadingState } from "@/components/revenue/states";
import { PageHeading } from "@/components/revenue/page";
import { CrmTabs } from "@/components/revenue/crm-tabs";

export const Route = createFileRoute("/_authenticated/crm/empresas")({
  head: () => ({ meta: [{ title: "Empresas — Azify Revenue" }, { name: "description", content: "Empresas dos leads." }] }),
  component: Companies,
});

function Companies() {
  const tenant = useActiveTenant();const [sort,setSort]=useState("name_asc");
  const fn = useServerFn(listCompanies);
  const q = useQuery({ queryKey: ["companies", tenant.id,sort], queryFn: () => fn({ data: { tenantId: tenant.id,sort } }) });
  return (
    <div className="px-4 py-6 md:px-8 md:py-8">
      <PageHeading title="CRM e oportunidades" subtitle="Cada conversa tem contexto. Cada oportunidade, um próximo passo." />
      <CrmTabs /><div className="mb-4"><SortSelect value={sort} onChange={setSort}/></div>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : !q.data?.length ? <EmptyState title="Nenhuma empresa" /> : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">Empresa</th><th className="px-4 py-2">Segmento</th><th className="px-4 py-2">Leads</th></tr></thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="px-4 py-2 font-medium"><Link to="/crm/empresa/$id" params={{id:c.id}} className="text-primary hover:underline">{c.name}</Link></td>
                  <td className="px-4 py-2">{c.segment ?? "—"}</td>
                  <td className="px-4 py-2">
                    {c.contacts.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link to="/crm/leads/$id" params={{ id: p.id }} className="text-primary hover:underline">{p.name}</Link></span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

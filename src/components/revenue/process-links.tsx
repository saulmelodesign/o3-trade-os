import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getProcesses, listProcessCases } from "@/lib/process.functions";
import { Card } from "./record-page";
export function ProcessLinks({ dealId, companyId, contactId }: { dealId?: string; companyId?: string; contactId?: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(listProcessCases);
  const loadDefinitions = useServerFn(getProcesses);
  const q = useQuery({
    queryKey: ["process-cases", tenant.id, "record", dealId, companyId, contactId],
    queryFn: () => fn({ data: { tenantId: tenant.id, dealId, companyId, contactId, page: 0 } }),
  });
  const definitions = useQuery({
    queryKey: ["process-definitions", tenant.id],
    queryFn: () => loadDefinitions({ data: { tenantId: tenant.id } }),
    enabled: !!q.data?.rows.length,
  });
  const rows = q.data?.rows ?? [];
  const defs = new Map((definitions.data?.definitions ?? []).map((d) => [d.id, d]));
  return (
    <Card title="Compliance, Jurídico e Onboarding" count={q.data ? q.data.total : undefined} actions={<Link to="/operacoes" search={{ deal: dealId }} className="text-sm font-medium text-primary hover:underline">Ver processos</Link>}>
      <div className="space-y-2 text-sm">
        {q.isLoading ? <p className="text-muted-foreground">Carregando…</p>
          : q.error ? <p className="text-xs text-muted-foreground">Tickets indisponíveis para este acesso.</p>
          : !rows.length ? <p className="text-muted-foreground">Nenhum processo associado.</p>
          : rows.map((c) => {
            const def = defs.get(c.definition_id);
            const stage = def?.stages.find((s) => s.key === c.stage_key)?.label ?? c.stage_key;
            const pending = def?.kind === "compliance" && /pendên/i.test(stage);
            const status = ({ open: "Em andamento", approved: "Aprovado", rejected: "Negado", completed: "Concluído", cancelled: "Cancelado" } as Record<string, string>)[c.status] ?? c.status;
            return <Link key={c.id} to="/operacoes" search={{ case: c.id, deal: dealId }} className={`block rounded-lg border p-3 hover:border-primary ${pending ? "border-warning/50 bg-warning/10" : ""}`}>
              <span className="block text-xs font-semibold text-muted-foreground">{def?.label ?? "Processo"} · {status}</span>
              <span className="mt-1 block font-semibold text-primary">{c.title}</span>
              <span className={`mt-1 block text-xs ${pending ? "font-semibold text-warning-foreground" : "text-muted-foreground"}`}>Etapa atual: {stage}</span>
              {pending && <span className="mt-1 block text-xs">Ação comercial pendente · abrir caso para ver tarefas e observações</span>}
            </Link>;
          })}
      </div>
    </Card>
  );
}

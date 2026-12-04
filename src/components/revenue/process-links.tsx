import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { listProcessCases } from "@/lib/process.functions";
import { Card } from "./record-page";
export function ProcessLinks({ dealId }: { dealId: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(listProcessCases);
  const q = useQuery({
    queryKey: ["process-cases", tenant.id, "deal", dealId],
    queryFn: () => fn({ data: { tenantId: tenant.id, dealId, page: 0 } }),
  });
  const rows = q.data?.rows ?? [];
  return (
    <Card title="Tickets (Operações)" count={q.data ? q.data.total : undefined} actions={<Link to="/operacoes" search={{ deal: dealId }} className="text-sm font-medium text-primary hover:underline">Abrir</Link>}>
      <div className="space-y-2 text-sm">
        {q.isLoading ? <p className="text-muted-foreground">Carregando…</p>
          : q.error ? <p className="text-xs text-muted-foreground">Tickets indisponíveis para este acesso.</p>
          : !rows.length ? <p className="text-muted-foreground">Nenhum ticket associado (compliance, jurídico, onboarding).</p>
          : rows.map((c) => (
            <Link key={c.id} to="/operacoes" search={{ case: c.id, deal: dealId }} className="block rounded-lg border p-3 hover:border-primary">
              <span className="font-semibold text-primary">{c.title}</span>
              <span className="block text-xs text-muted-foreground">Etapa: {c.stage_key} · {({ open: "Aberto", approved: "Aprovado", rejected: "Negado", completed: "Concluído", cancelled: "Cancelado" } as Record<string, string>)[c.status] ?? c.status}</span>
            </Link>
          ))}
      </div>
    </Card>
  );
}

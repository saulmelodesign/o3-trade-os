import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { listProcessCases } from "@/lib/process.functions";
import { Section } from "./page";
export function ProcessLinks({ dealId }: { dealId: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(listProcessCases);
  const q = useQuery({
    queryKey: ["process-cases", tenant.id, "deal", dealId],
    queryFn: () => fn({ data: { tenantId: tenant.id, dealId, page: 0 } }),
  });
  return (
    <Section title="Processos vinculados">
      <div className="space-y-2 text-sm">
        {q.isLoading ? (
          <p className="text-muted-foreground">Carregando processos…</p>
        ) : q.error ? (
          <p className="text-xs text-muted-foreground">Processos indisponíveis para este acesso.</p>
        ) : !q.data?.rows.length ? (
          <p className="text-xs text-muted-foreground">Nenhum processo vinculado.</p>
        ) : (
          q.data.rows.map((c) => (
            <Link
              key={c.id}
              className="block text-primary hover:underline"
              to="/operacoes"
              search={{ case: c.id, deal: dealId }}
            >
              {c.title}
            </Link>
          ))
        )}
        <Link
          to="/operacoes"
          search={{ deal: dealId }}
          className="mt-3 block text-xs font-medium text-primary hover:underline"
        >
          Abrir Compliance, Jurídico e Onboarding →
        </Link>
      </div>
    </Section>
  );
}

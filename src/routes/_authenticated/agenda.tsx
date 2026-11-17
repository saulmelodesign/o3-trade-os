import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMeetings } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { PERIODS, type Period } from "@/lib/crm-core";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { FilterChip } from "@/components/revenue/filter-chip";

export const Route = createFileRoute("/_authenticated/agenda")({
  validateSearch: (s: Record<string, unknown>): { period: Period } => ({
    period: (PERIODS.some((p) => p.value === s.period) ? s.period : "all") as Period,
  }),
  head: () => ({ meta: [{ title: "Agenda — Azify Revenue" }, { name: "description", content: "Reuniões agendadas com leads." }] }),
  component: Agenda,
});

function Agenda() {
  const tenant = useActiveTenant();
  const { period } = Route.useSearch();
  const navigate = Route.useNavigate();
  const fn = useServerFn(listMeetings);
  const q = useQuery({ queryKey: ["meetings", tenant.id, period], queryFn: () => fn({ data: { tenantId: tenant.id, period } }) });
  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageTitle title="Agenda" subtitle="Reserva, confirmação e calendário externo entram no prompt 04. Aqui você vê as reuniões ativas." />
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip label="Status: agendadas ou confirmadas" />
        {period !== "all" && <FilterChip label={PERIODS.find((p) => p.value === period)!.label} onRemove={() => navigate({ search: { period: "all" } })} />}
      </div>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : !q.data?.rows.length ? <EmptyState title="Nenhuma reunião agendada" /> : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <p className="border-b px-4 py-2 text-xs text-muted-foreground" data-testid="list-total">{q.data.total} reuniões</p>
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2">Reunião</th><th className="px-4 py-2">Quando</th><th className="px-4 py-2">Lead</th><th className="px-4 py-2">Responsável</th></tr></thead>
            <tbody>
              {q.data.rows.map((m) => {
                const c = m.contact as { id: string; name: string } | null;
                return (
                  <tr key={m.id} className="border-t">
                    <td className="px-4 py-2 font-medium">{m.title}</td>
                    <td className="px-4 py-2">{new Date(m.starts_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="px-4 py-2">{c?.name ?? "—"}</td>
                    <td className="px-4 py-2">{m.owner_name ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

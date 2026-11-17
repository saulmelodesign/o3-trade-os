import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getSettings, renameStage } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { ROLE_LABELS } from "@/lib/crm-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Azify Revenue" }, { name: "description", content: "Empresa, usuários e pipeline." }] }),
  component: Settings,
});

function Settings() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getSettings);
  const rename = useServerFn(renameStage);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["settings", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageTitle title="Configurações" subtitle={tenant.name} />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Empresa</h2>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Nome</dt><dd>{q.data.tenant?.name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Fuso horário</dt><dd>{q.data.tenant?.timezone}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Moeda</dt><dd>{q.data.tenant?.currency}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Tipo</dt><dd>{q.data.tenant?.is_demo ? "Demonstração (dados fictícios)" : "Produção"}</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Usuários</h2>
            <ul className="space-y-2 text-sm">
              {q.data.members.map((m) => (
                <li key={m.id} className="flex justify-between"><span>{m.profile?.display_name || m.profile?.email || m.user_id.slice(0, 8)}</span><span className="text-muted-foreground">{ROLE_LABELS[m.role]}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Convites por e-mail entram na fase 2 (e-mail desativado no piloto).</p>
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold">Etapas do pipeline</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {q.data.stages.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="w-6 text-xs text-muted-foreground">{s.position}</span>
                  <Input
                    defaultValue={s.name}
                    disabled={!canEdit}
                    aria-label={`Nome da etapa ${s.position}`}
                    onBlur={async (e) => {
                      if (e.target.value === s.name) return;
                      try { await rename({ data: { tenantId: tenant.id, id: s.id, name: e.target.value } }); toast.success("Etapa renomeada"); qc.invalidateQueries(); }
                      catch (err) { toast.error((err as Error).message); }
                    }}
                  />
                  {s.is_won && <span className="text-xs text-primary">ganho</span>}
                  {s.is_lost && <span className="text-xs text-destructive">perdido</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

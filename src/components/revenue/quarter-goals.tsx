import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Target } from "lucide-react";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { quarterGoals, saveGoal } from "@/lib/reports.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "./states";

/** Meta do trimestre (Setup e MRR) por pessoa; o total alimenta os medidores de Relatórios. */
export function QuarterGoalsSection() {
  const tenant = useActiveTenant();
  const fn = useServerFn(quarterGoals);
  const save = useServerFn(saveGoal);
  const qc = useQueryClient();
  const [which, setWhich] = useState<"current" | "next">("current");
  const q = useQuery({ queryKey: ["quarter-goals", tenant.id, which], queryFn: () => fn({ data: { tenantId: tenant.id, which } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  const d = q.data;
  const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: d?.currency ?? "BRL", maximumFractionDigits: 0 });
  const total = (m: "setup" | "mrr") => (d?.people ?? []).reduce((a, p) => a + (p[m] ?? 0), 0);
  const onSave = async (membershipId: string, metric: "setup" | "mrr", raw: string, prev: number | null) => {
    const amount = raw.trim() === "" ? null : Number(raw.replace(/\./g, "").replace(",", "."));
    if (amount === prev) return;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return toast.error("Informe um valor válido");
    try {
      await save({ data: { tenantId: tenant.id, membershipId, year: d!.year, quarter: d!.quarter, metric, amount } });
      toast.success("Meta salva");
      qc.invalidateQueries({ queryKey: ["quarter-goals", tenant.id] });
      qc.invalidateQueries({ queryKey: ["report"] });
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Target className="h-4 w-4 text-primary" />Meta do trimestre{d && <span className="font-normal text-muted-foreground">· {d.label}</span>}</h2>
          <p className="text-xs text-muted-foreground">Setup e MRR por pessoa. A soma vira a meta da equipe nos medidores de Relatórios.</p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Trimestre">
          <Button size="sm" variant={which === "current" ? "default" : "outline"} onClick={() => setWhich("current")}>Este trimestre</Button>
          <Button size="sm" variant={which === "next" ? "default" : "outline"} onClick={() => setWhich("next")}>Próximo</Button>
        </div>
      </div>
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : d && (
        !d.people.length ? <p className="text-sm text-muted-foreground">Nenhum usuário ativo com papel comercial.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground"><tr><th scope="col" className="py-2 pr-3 font-medium">Pessoa</th><th scope="col" className="py-2 pr-3 font-medium">Meta de Setup</th><th scope="col" className="py-2 font-medium">Meta de MRR</th></tr></thead>
              <tbody className="divide-y">
                {d.people.map((p) => (
                  <tr key={p.membershipId + d.quarter + d.year}>
                    <td className="py-2 pr-3"><span className="font-medium">{p.name}</span></td>
                    {(["setup", "mrr"] as const).map((m) => (
                      <td key={m} className="py-2 pr-3">
                        <Input inputMode="decimal" className="h-8 w-36 tabular-nums" aria-label={`Meta de ${m === "setup" ? "Setup" : "MRR"} de ${p.name}`} placeholder="—" disabled={!canEdit} defaultValue={p[m] ?? ""} onBlur={(e) => onSave(p.membershipId, m, e.target.value, p[m])} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t font-semibold"><tr><td className="py-2 pr-3">Equipe</td><td className="py-2 pr-3 tabular-nums">{money(total("setup"))}</td><td className="py-2 tabular-nums">{money(total("mrr"))}</td></tr></tfoot>
            </table>
            {!canEdit && <p className="mt-2 text-xs text-muted-foreground">Somente admin ou gestor pode editar as metas.</p>}
          </div>
        )
      )}
    </section>
  );
}

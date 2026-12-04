import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { hubspotSyncControl, hubspotSyncStatus } from "@/lib/hubspot-sync.functions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Configurações → Sincronização automática com o HubSpot (empresas, contatos e negócios).

const PHASE: Record<string, string> = {
  company: "Empresas",
  contact: "Contatos",
  deal: "Negócios",
  idle: "Em dia",
};
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

export function HubspotSync() {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const statusFn = useServerFn(hubspotSyncStatus);
  const control = useServerFn(hubspotSyncControl);
  const [busy, setBusy] = useState<string | null>(null);
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  const q = useQuery({
    queryKey: ["hubspot-sync", tenant.id],
    queryFn: () => statusFn({ data: { tenantId: tenant.id } }),
    enabled: canEdit,
    refetchInterval: (query) =>
      query.state.data?.enabled && query.state.data.phase !== "idle" ? 15_000 : false,
  });
  if (!canEdit) return null;
  const s = q.data;

  async function act(action: "enable" | "disable" | "test" | "run" | "restart") {
    setBusy(action);
    try {
      const r = await control({ data: { tenantId: tenant.id, action } });
      qc.setQueryData(["hubspot-sync", tenant.id], r);
      if (action === "test" && "test" in r)
        toast.success(
          `Conexão ok: ${(r as { test: { owners: number } }).test.owners} proprietários no HubSpot`,
        );
      else if (r.error) toast.error(r.error);
      else
        toast.success(
          action === "disable"
            ? "Sincronização pausada"
            : action === "enable"
              ? "Sincronização ligada: a primeira volta traz o histórico inteiro"
              : "Sincronização avançou",
        );
      qc.invalidateQueries({ queryKey: ["forecast-board"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const total = (k: "company" | "contact" | "deal") => s?.counts?.[k];
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Sincronização automática com o HubSpot</h2>
          <p className="max-w-2xl text-xs text-muted-foreground">
            Traz empresas, contatos e negócios (ganhos e perdidos inclusive) com datas reais de
            criação e de entrada nas etapas. A primeira volta copia o histórico inteiro; depois, a
            cada 15 minutos, só o que mudou. O HubSpot não é alterado.
          </p>
        </div>
        {s && (
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-semibold",
              !s.enabled
                ? "bg-muted text-muted-foreground"
                : s.error
                  ? "bg-destructive/10 text-destructive"
                  : "bg-emerald-500/10 text-emerald-700",
            )}
          >
            {!s.enabled
              ? "Desligada"
              : s.error
                ? "Com erro"
                : s.running
                  ? "Sincronizando…"
                  : s.phase === "idle"
                    ? "Em dia"
                    : `Em andamento: ${PHASE[s.phase]}`}
          </span>
        )}
      </div>
      {q.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {s && !s.tokenConfigured && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          Falta o token. No HubSpot, crie um app privado (Configurações → Integrações → Apps
          privados) com leitura de contatos, empresas, negócios e proprietários, e salve o token
          como segredo <code className="font-mono">HUBSPOT_PRIVATE_APP_TOKEN</code> no projeto.
        </div>
      )}
      {s && s.tokenConfigured && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {(["company", "contact", "deal"] as const).map((k) => (
              <div
                key={k}
                className={cn(
                  "rounded-lg border p-3",
                  s.enabled && s.phase === k && "border-primary/50 bg-primary/5",
                )}
              >
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {PHASE[k]}
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {(total(k)?.ok ?? 0).toLocaleString("pt-BR")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  gravados nesta volta{total(k)?.err ? ` · ${total(k)!.err} com erro` : ""}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Última execução: {when(s.lastRunAt)} · Última volta completa: {when(s.lastFullAt)}
          </p>
          {s.error && (
            <p className="rounded-lg bg-destructive/10 p-2 text-xs text-destructive">{s.error}</p>
          )}
          {s.lastErrors.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground">
                Registros com erro ({s.lastErrors.length})
              </summary>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {s.lastErrors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex flex-wrap gap-2">
            {s.enabled ? (
              <>
                <Button size="sm" disabled={!!busy || s.running} onClick={() => act("run")}>
                  <RefreshCw className={cn("mr-1.5 size-3.5", busy === "run" && "animate-spin")} />
                  Sincronizar agora
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => act("disable")}
                >
                  Pausar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!!busy || s.running}
                  onClick={() => {
                    if (confirm("Recomeçar do zero e copiar o histórico inteiro de novo?"))
                      void act("restart");
                  }}
                >
                  Recomeçar do zero
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" disabled={!!busy} onClick={() => act("enable")}>
                  {busy === "enable" ? "Ligando…" : "Ligar sincronização"}
                </Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act("test")}>
                  Testar conexão
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BellRing, Mail } from "lucide-react";
import { getAlertSettings, saveAlertSettings, sendDigestNow } from "@/lib/alerts.functions";
import { DEFAULT_ALERTS, type AlertSettings } from "@/lib/alerts-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

/** Alertas por e-mail para admins e gestores: SLA de resposta e resumo diário. */
export function AlertsSettingsSection() {
  const tenant = useActiveTenant();
  const get = useServerFn(getAlertSettings), save = useServerFn(saveAlertSettings), now = useServerFn(sendDigestNow);
  const run = useAction();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["alert-settings", tenant.id], queryFn: () => get({ data: { tenantId: tenant.id } }) });
  const [v, setV] = useState<AlertSettings>(DEFAULT_ALERTS);
  useEffect(() => { if (q.data) setV(q.data); }, [q.data]);
  const set = (p: Partial<AlertSettings>) => setV({ ...v, ...p });
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <h2 className="flex items-center gap-2 font-semibold"><BellRing className="h-4 w-4 text-primary" />Alertas por e-mail</h2>
      <p className="mt-1 text-sm text-muted-foreground">Vão para todos os administradores e gestores ativos.</p>
      {q.error ? <p role="alert" className="mt-3 text-sm text-destructive">{(q.error as Error).message}</p> : (
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border p-4">
            <label className="flex items-center justify-between gap-3 text-sm font-medium">Cliente sem resposta (SLA)<Switch checked={v.slaEnabled} onCheckedChange={(c) => set({ slaEnabled: c })} aria-label="Ativar alerta de SLA" /></label>
            <label className="flex items-center gap-2 text-sm">Avisar depois de
              <Input type="number" min={5} max={1440} className="h-8 w-20" value={v.slaMinutes} onChange={(e) => set({ slaMinutes: Number(e.target.value) })} disabled={!v.slaEnabled} aria-label="Minutos sem resposta" />min</label>
            <p className="text-xs text-muted-foreground">Vale para conversas privadas e grupos de suporte. Cada mensagem pendente avisa uma vez, e a checagem roda a cada 5 minutos.</p>
          </div>
          <div className="space-y-3 rounded-xl border p-4">
            <label className="flex items-center justify-between gap-3 text-sm font-medium">Resumo diário<Switch checked={v.digestEnabled} onCheckedChange={(c) => set({ digestEnabled: c })} aria-label="Ativar resumo diário" /></label>
            <label className="flex items-center gap-2 text-sm">Enviar às
              <Input type="number" min={0} max={23} className="h-8 w-16" value={v.digestHour} onChange={(e) => set({ digestHour: Number(e.target.value) })} disabled={!v.digestEnabled} aria-label="Hora do resumo" />h (horário da empresa)</label>
            <p className="text-xs text-muted-foreground">Metas do trimestre, conversas e grupos esperando resposta, grupos com humor negativo e reuniões do dia.</p>
            <Button size="sm" variant="outline" onClick={() => run(now({ data: { tenantId: tenant.id } }), (r) => r.queued ? `Resumo enviado para ${r.queued} pessoa(s)` : "Nenhum admin ou gestor com e-mail")}><Mail className="mr-1 h-4 w-4" />Enviar resumo agora</Button>
          </div>
          <div className="md:col-span-2">
            <Button disabled={q.isLoading} onClick={async () => { const r = await run(save({ data: { tenantId: tenant.id, alerts: v } }), "Alertas salvos"); if (r) qc.setQueryData(["alert-settings", tenant.id], r); }}>Salvar alertas</Button>
          </div>
        </div>
      )}
    </section>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Save, RefreshCw, Activity, Coins } from "lucide-react";
import { toast } from "sonner";
import {
  getZapiSettings,
  saveZapiSettings,
  probeZapiStatus,
  listRecentCreditUsage,
} from "@/lib/zapi-admin.functions";

export const Route = createFileRoute("/_app/gcom-admin")({
  head: () => ({
    meta: [
      { title: "Admin — Z-API & Créditos" },
      { name: "description", content: "Configuração da Z-API e consumo de créditos de IA." },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getZapiSettings);
  const saveFn = useServerFn(saveZapiSettings);
  const probeFn = useServerFn(probeZapiStatus);
  const usageFn = useServerFn(listRecentCreditUsage);

  const settingsQ = useQuery({ queryKey: ["zapi-settings"], queryFn: () => getFn() });
  const usageQ = useQuery({ queryKey: ["credit-usage"], queryFn: () => usageFn() });

  const [instanceId, setInstanceId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");

  // hydrate once
  if (settingsQ.data?.settings && instanceId === "" && webhookUrl === "") {
    setInstanceId(settingsQ.data.settings.instance_id ?? "");
    setWebhookUrl(settingsQ.data.settings.webhook_url ?? "");
  }

  const saveMut = useMutation({
    mutationFn: () =>
      saveFn({ data: { instance_id: instanceId || null, webhook_url: webhookUrl || null } }),
    onSuccess: () => {
      toast.success("Configurações salvas");
      qc.invalidateQueries({ queryKey: ["zapi-settings"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao salvar"),
  });

  const probeMut = useMutation({
    mutationFn: () => probeFn(),
    onSuccess: (r: any) => {
      toast[r.connected ? "success" : "warning"](
        r.connected ? "Z-API conectada" : `Desconectada${r.error ? ": " + r.error : ""}`,
      );
      qc.invalidateQueries({ queryKey: ["zapi-settings"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro ao verificar"),
  });

  const s = settingsQ.data;
  const usage = usageQ.data;

  return (
    <>
      <AppHeader title="Admin" subtitle="Z-API e consumo de créditos de IA" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <Tabs defaultValue="zapi">
          <TabsList>
            <TabsTrigger value="zapi"><Activity className="mr-2 h-4 w-4" /> Z-API</TabsTrigger>
            <TabsTrigger value="creditos"><Coins className="mr-2 h-4 w-4" /> Créditos</TabsTrigger>
          </TabsList>

          <TabsContent value="zapi" className="mt-6 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Status da instância</CardTitle>
                <CardDescription>
                  Segredos:{" "}
                  <Badge variant={s?.instanceIdFromSecret ? "default" : "destructive"}>ZAPI_INSTANCE_ID</Badge>{" "}
                  <Badge variant={s?.tokenFromSecret ? "default" : "destructive"}>ZAPI_TOKEN</Badge>{" "}
                  <Badge variant={s?.clientTokenFromSecret ? "default" : "secondary"}>ZAPI_CLIENT_TOKEN</Badge>
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center gap-3">
                <Badge variant={s?.settings?.status === "connected" ? "default" : "secondary"}>
                  {s?.settings?.status ?? "desconhecido"}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {s?.settings?.last_checked_at
                    ? `Verificado em ${new Date(s.settings.last_checked_at).toLocaleString("pt-BR")}`
                    : "Nunca verificado"}
                </span>
                <Button size="sm" variant="outline" onClick={() => probeMut.mutate()} disabled={probeMut.isPending}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${probeMut.isPending ? "animate-spin" : ""}`} />
                  Verificar agora
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Configuração</CardTitle>
                <CardDescription>
                  Os tokens ficam nos segredos do backend. Aqui você mantém o ID da instância e a URL de webhook para referência.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="iid">Instance ID</Label>
                  <Input id="iid" value={instanceId} onChange={(e) => setInstanceId(e.target.value)} placeholder="3E..." />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="whook">Webhook URL</Label>
                  <Input
                    id="whook"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://…/api/public/zapi-webhook"
                  />
                </div>
                <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
                  <Save className="mr-2 h-4 w-4" /> Salvar
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="creditos" className="mt-6 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Consumo recente</CardTitle>
                <CardDescription>
                  Total (últimos 100 registros): <strong>{usage?.total ?? 0}</strong> créditos
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-[520px] overflow-auto rounded border border-border/60">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="p-2 text-left">Data</th>
                        <th className="p-2 text-left">Ação</th>
                        <th className="p-2 text-left">Ref</th>
                        <th className="p-2 text-right">Créditos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(usage?.items ?? []).map((r: any) => (
                        <tr key={r.id} className="border-t border-border/40">
                          <td className="p-2 text-xs">{new Date(r.created_at).toLocaleString("pt-BR")}</td>
                          <td className="p-2 font-mono text-xs">{r.action_type}</td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {r.reference_type ? `${r.reference_type}:${r.reference_id ?? "-"}` : "-"}
                          </td>
                          <td className="p-2 text-right">{r.credits_used}</td>
                        </tr>
                      ))}
                      {(usage?.items?.length ?? 0) === 0 && (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-sm text-muted-foreground">
                            Nenhum consumo registrado ainda.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

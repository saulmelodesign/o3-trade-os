import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Loader2, Link2, Sparkles, ImageIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  applyWebhookUrls,
  getIntegrationHealth,
  runContactNameAutofill,
  runProfilePhotoSync,
} from "@/lib/contact-names.functions";

function fmt(dt: string | null) {
  if (!dt) return "nunca";
  return new Date(dt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function WhatsappHealthCard() {
  const qc = useQueryClient();
  const healthFn = useServerFn(getIntegrationHealth);
  const fixFn = useServerFn(applyWebhookUrls);
  const autofillFn = useServerFn(runContactNameAutofill);
  const photosFn = useServerFn(runProfilePhotoSync);

  const healthQ = useQuery({
    queryKey: ["wa-health"],
    queryFn: () => healthFn(),
    staleTime: 30_000,
  });

  const fixMut = useMutation({
    mutationFn: () => fixFn(),
    onSuccess: (r) => {
      toast.success(`Webhooks apontados para este app (${r.applied} de ${r.applied + r.failed})`, {
        description: r.url,
      });
      qc.invalidateQueries({ queryKey: ["wa-health"] });
    },
    onError: (e: unknown) =>
      toast.error("Falha ao configurar webhooks", {
        description: e instanceof Error ? e.message : String(e),
      }),
  });

  const autofillMut = useMutation({
    mutationFn: () => autofillFn({ data: { limit: 120, refreshAvatars: false } }),
    onSuccess: (r) => {
      toast.success(`${r.names_filled} nomes e ${r.avatars_filled} fotos preenchidos`, {
        description: `${r.scanned} contatos verificados · ${r.awaiting_first_message} aguardando 1ª mensagem`,
      });
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["wa-health"] });
    },
    onError: (e: unknown) =>
      toast.error("Falha ao puxar nomes", {
        description: e instanceof Error ? e.message : String(e),
      }),
  });

  const photosMut = useMutation({
    mutationFn: (refresh: boolean) => photosFn({ data: { limit: 200, refresh } }),
    onSuccess: (r) => {
      toast.success(`${r.photos_filled} fotos sincronizadas`, {
        description: `${r.scanned} contatos verificados · ${r.no_photo} sem foto pública · ${r.remaining} ainda sem foto`,
      });
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["wa"] });
      qc.invalidateQueries({ queryKey: ["wa-health"] });
    },
    onError: (e: unknown) =>
      toast.error("Falha ao sincronizar fotos", {
        description: e instanceof Error ? e.message : String(e),
      }),
  });

  const h = healthQ.data;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 pb-3 md:flex-row md:items-center md:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Link2 className="h-4 w-4" />
          Captura automática de nomes
        </CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => autofillMut.mutate()}
            disabled={autofillMut.isPending}
          >
            {autofillMut.isPending ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="mr-1 h-3 w-3" />
            )}
            Puxar nomes agora
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => photosMut.mutate(false)}
            disabled={photosMut.isPending}
          >
            {photosMut.isPending ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : (
              <ImageIcon className="mr-1 h-3 w-3" />
            )}
            Sincronizar fotos
          </Button>
          {h && !h.webhooksOk && (
            <Button size="sm" onClick={() => fixMut.mutate()} disabled={fixMut.isPending}>
              {fixMut.isPending && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
              Conectar webhooks a este app
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {healthQ.isLoading || !h ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={h.connected ? "default" : "destructive"}>
                {h.connected ? "WhatsApp conectado" : "WhatsApp desconectado"}
              </Badge>
              <Badge variant={h.webhooksOk ? "default" : "destructive"} className="gap-1">
                {h.webhooksOk ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {h.webhooksOk ? "Webhooks OK" : "Webhooks apontando para outro projeto"}
              </Badge>
              <Badge variant="outline">
                {h.withOriginalName}/{h.totalContacts} com nome original
              </Badge>
              <Badge variant="outline">{h.withAvatar} com foto</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Último evento recebido: {fmt(h.lastEventAt)} · última mensagem de grupo:{" "}
              {fmt(h.lastGroupMessageAt)}
            </p>
            {!h.webhooksOk && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Enquanto os webhooks não apontarem para este app, nenhum nome novo chega
                automaticamente. Clique em “Conectar webhooks a este app”.
              </p>
            )}
            {h.awaitingFirstMessage > 0 && (
              <p className="text-xs text-muted-foreground">
                {h.awaitingFirstMessage} contatos não têm nome em nenhuma fonte do WhatsApp — o nome
                é preenchido sozinho na primeira mensagem que enviarem no grupo.
              </p>
            )}
            {h.error && <p className="text-xs text-destructive">Z-API: {h.error}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

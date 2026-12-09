import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { centralWhatsappDisconnect, centralWhatsappQr, centralWhatsappStatus } from "@/lib/central-whatsapp.functions";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/revenue/kit";

// O QR só fica em memória enquanto o administrador mantém esta seção aberta.
export function CentralWhatsappQrSection() {
  const tenant = useActiveTenant();
  const statusFn = useServerFn(centralWhatsappStatus);
  const qrFn = useServerFn(centralWhatsappQr);
  const disconnectFn = useServerFn(centralWhatsappDisconnect);
  const [removing, setRemoving] = useState(false);
  const qc = useQueryClient();
  const [image, setImage] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const admin = tenant.role === "admin";
  const query = useQuery({
    queryKey: ["gabi-whatsapp", tenant.id],
    queryFn: () => statusFn({ data: { tenantId: tenant.id } }),
    enabled: admin,
    refetchInterval: image ? 5000 : false,
  });
  const refetchStatus = query.refetch;
  const connected = query.data?.connected ?? false;

  const fetchQr = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await qrFn({ data: { tenantId: tenant.id } });
      if (result.connected) {
        setImage(null);
        await Promise.all([
          refetchStatus(),
          qc.invalidateQueries({ queryKey: ["integration", tenant.id] }),
        ]);
      } else {
        setImage(result.image);
        setAttempts((n) => n + 1);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o QR Code");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [qrFn, tenant.id, qc, refetchStatus]);

  useEffect(() => {
    if (connected) setImage(null);
  }, [connected]);

  useEffect(() => {
    if (!image || connected || attempts >= 3) return;
    const timer = window.setTimeout(() => void fetchQr(), 16_000);
    return () => window.clearTimeout(timer);
  }, [image, connected, attempts, fetchQr]);

  const removeNumber = async () => {
    if (!window.confirm("Remover o número da Gabi? O celular será desconectado e a Gabi para de enviar e receber mensagens até um novo número ser conectado pelo QR Code.")) return;
    setRemoving(true);
    try {
      await disconnectFn({ data: { tenantId: tenant.id, confirm: true } });
      setImage(null);
      toast.success("Número removido. Gere um QR Code para conectar outro.");
      await Promise.all([refetchStatus(), qc.invalidateQueries({ queryKey: ["integration", tenant.id] })]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover o número");
    } finally {
      setRemoving(false);
    }
  };

  if (!admin) return null;
  const data = query.data;
  return <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="text-sm font-semibold">Número da Gabi</h2><p className="mt-1 text-xs text-muted-foreground">Instância central da Z-API usada pela assistente inteligente, Comunidade e Suporte.</p></div>
      <Pill tone={connected ? "ok" : data?.reachable ? "warn" : "muted"}>{connected ? "Conectado" : !data?.configured ? "Não configurado" : data.reachable ? "Desconectado" : "Status indisponível"}</Pill>
    </div>
    {query.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Consultando a Z-API…</p> : query.error ? <p className="mt-4 text-sm text-destructive">{(query.error as Error).message}</p> : <div className="mt-4 space-y-4 text-sm">
      <div className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-primary" />{data?.phone ? `${connected ? "Número" : "Último número"}: +${data.phone}` : "Número ainda não identificado"}</div>
      {data?.configured && (connected || data.phone) && <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={removing} onClick={() => void removeNumber()}>{removing ? "Removendo…" : "Remover número"}</Button>}
      {connected ? <p className="text-muted-foreground">A conexão está ativa. O QR Code só aparece quando a instância estiver desconectada.</p> : !data?.configured ? <p className="text-muted-foreground">As credenciais da instância central precisam estar configuradas no servidor antes de gerar o QR Code.</p> : <>
        <p className="text-muted-foreground">No celular que será o número da Gabi, abra WhatsApp → Aparelhos conectados → Conectar aparelho e leia o código.</p>
        {image && <div className="w-fit rounded-xl border bg-white p-4"><img src={image} alt="QR Code para conectar o número da Gabi" className="h-56 w-56" /></div>}
        {image && <p className="text-xs text-muted-foreground">O QR Code expira em cerca de 20 segundos. Atualizamos até três vezes; depois, peça um novo código.</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => { setAttempts(0); void fetchQr(); }}>{busy ? "Gerando…" : image ? "Gerar novo QR Code" : "Gerar QR Code"}</Button>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Verificar conexão</Button>
        </div>
        {data?.detail && <p className="text-xs text-muted-foreground">{data.detail}</p>}
      </>}
    </div>}
  </section>;
}

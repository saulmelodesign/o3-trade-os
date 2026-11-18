import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Smartphone } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { disconnectMyWhatsapp, getMyWhatsapp, refreshMyQr } from "@/lib/my-whatsapp.functions";
import { Card, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";

// Conexão própria do vendedor. QR e estado vêm do provedor; nada ilustrativo.
export function MyWhatsapp() {
  const tenant = useActiveTenant();
  const get = useServerFn(getMyWhatsapp);
  const qrFn = useServerFn(refreshMyQr);
  const disc = useServerFn(disconnectMyWhatsapp);
  const q = useQuery({ queryKey: ["my-wa", tenant.id], queryFn: () => get({ data: { tenantId: tenant.id } }), refetchInterval: (s) => (s.state.data && "connected" in s.state.data && !s.state.data.connected ? 10000 : false) });
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = q.data;
  return (
    <Card title="Meu WhatsApp">
      {q.isLoading ? <p className="text-sm text-muted-foreground">Verificando…</p> : q.error ? <p className="text-sm text-destructive">{(q.error as Error).message}</p> : !d?.assigned ? (
        <div className="text-sm"><Pill tone="warn">Instância não atribuída</Pill><p className="mt-2 text-muted-foreground">Peça ao administrador para atribuir uma instância de WhatsApp à sua conta.</p></div>
      ) : (
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2"><Smartphone className="h-4 w-4" />{d.phone ? `+${d.phone}` : "Número ainda não identificado"}</div>
          <Pill tone={d.connected ? "ok" : "warn"}>{d.connected ? "Conectado" : d.providerReachable ? "Desconectado" : "Provedor indisponível"}</Pill>
          {!d.connected && qr && <div><img src={qr} alt="QR para conectar seu WhatsApp" className="mx-auto h-48 w-48" /><p className="text-xs text-muted-foreground">Abra o WhatsApp no seu celular → Aparelhos conectados → Conectar e leia o código. Ele expira em poucos segundos.</p></div>}
          <div className="flex flex-wrap gap-2">
            {!d.connected && <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { const r = await qrFn({ data: { tenantId: tenant.id } }); setQr(r.image); if (r.connected) q.refetch(); } catch (e) { toast.error((e as Error).message); } setBusy(false); }}>{qr ? "Atualizar QR" : "Gerar QR"}</Button>}
            <Button size="sm" variant="outline" onClick={() => { setQr(null); q.refetch(); }}>Reconferir conexão</Button>
            {d.connected && <Button size="sm" variant="ghost" onClick={async () => { if (!confirm("Desconectar seu WhatsApp deste app?")) return; try { await disc({ data: { tenantId: tenant.id, confirm: true } }); q.refetch(); } catch (e) { toast.error((e as Error).message); } }}>Desconectar</Button>}
          </div>
        </div>
      )}
    </Card>
  );
}

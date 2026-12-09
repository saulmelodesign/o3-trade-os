import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, Pill, fmtDT } from "@/components/revenue/kit";
import { LoadingState } from "@/components/revenue/states";
import { useActiveTenant } from "@/hooks/use-tenant";
import { lastEmailTests, sendTestEmail } from "@/lib/email.functions";

export function EmailSection() {
  const tenant = useActiveTenant();
  const list = useServerFn(lastEmailTests);
  const send = useServerFn(sendTestEmail);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const q = useQuery({ queryKey: ["email-tests", tenant.id], queryFn: () => list({ data: { tenantId: tenant.id } }) });
  const admin = tenant.role === "admin";

  async function run() {
    setBusy(true); setResult(null);
    try {
      const r = await send({ data: { tenantId: tenant.id, attemptKey: crypto.randomUUID() } });
      if (r.status === "accepted") setResult({ ok: true, text: `Aceito pelo Resend · ID ${r.provider_id} · ${fmtDT(r.created_at)}. Aceito não significa entregue.` });
      else setResult({ ok: false, text: r.error ?? "Erro no envio" });
    } catch (e) { setResult({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); qc.invalidateQueries({ queryKey: ["email-tests", tenant.id] }); }
  }

  return (
    <Card title="E-mail (Resend)" actions={<Pill tone="muted">modo teste</Pill>}>
      {!q.data ? <LoadingState /> : (
        <div className="space-y-3 text-sm">
          <dl className="space-y-1">
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Remetente</dt><dd>{q.data.from}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Destinatário</dt><dd>{q.data.to}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Conexão</dt><dd>{q.data.configured ? "vinculada" : "ausente"}</dd></div>
          </dl>
          <p className="text-xs text-muted-foreground">Campanhas, envios automáticos e suporte por e-mail ficam desligados até o domínio o3trade.com ser verificado.</p>
          <Button size="sm" disabled={!admin || busy} onClick={run}>{busy ? "Enviando…" : "Enviar e-mail de teste"}</Button>
          {!admin && <p className="text-xs text-muted-foreground">Apenas administradores podem enviar.</p>}
          {result && <p className={result.ok ? "text-foreground" : "text-destructive"}>{result.text}</p>}
          {q.data.rows.length > 0 && (
            <ul className="space-y-1 border-t pt-2 text-xs">
              {q.data.rows.map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span>{fmtDT(r.created_at)}</span>
                  <span className={r.status === "error" ? "text-destructive" : "text-muted-foreground"}>
                    {r.status === "accepted" ? `Aceito pelo Resend · ${r.provider_id}` : r.status === "error" ? r.error : "pendente"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

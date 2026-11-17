import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useRows } from "@/hooks/use-rows";
import { PageTitle, EmptyState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, fmtDT } from "@/components/revenue/kit";

export const Route = createFileRoute("/_authenticated/mensagens")({
  head: () => ({ meta: [{ title: "Fila de mensagens — Azify Revenue" }, { name: "description", content: "Todos os envios do WhatsApp com status, supressões e falhas." }] }),
  component: Outbox,
});

function Outbox() {
  const [status, setStatus] = useState("");
  const q = useRows({ table: "outbox", order: "created_at", limit: 300, eq: status ? { status } : undefined });
  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageTitle title="Fila de mensagens" subtitle="Cada envio tem chave única: reexecutar não duplica. 'Incerto' = sem confirmação do provedor; conciliar antes de reenviar." />
      <Card actions={<NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Todos</option>{["pendente", "enviando", "enviado", "suprimido", "falhou", "incerto", "cancelado"].map((s) => <option key={s}>{s}</option>)}</NativeSelect>} title={`${q.data?.total ?? 0} envios`}>
        {!q.data?.rows.length ? <EmptyState title="Nada na fila" /> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Criado</th><th>Tipo</th><th>Destino</th><th>Mensagem</th><th>Status</th><th>Detalhe</th></tr></thead>
            <tbody>{q.data.rows.map((o) => <tr key={o.id} className="border-t align-top"><td className="py-1">{fmtDT(o.created_at)}</td><td>{o.kind}</td><td>{String(o.target).replace(/\d(?=\d{4})/g, "•")}</td><td className="max-w-72 truncate">{(o.payload as { text?: string }).text}</td><td><Pill tone={o.status === "enviado" ? "ok" : ["falhou", "incerto"].includes(o.status) ? "danger" : "muted"}>{o.status}</Pill></td><td className="max-w-56 truncate text-xs">{o.error}</td></tr>)}</tbody></table>
        )}
      </Card>
    </div>
  );
}

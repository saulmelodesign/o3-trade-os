import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useRows } from "@/hooks/use-rows";
import { PageTitle, EmptyState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, fmtDT } from "@/components/revenue/kit";
import { TemplateLibrary } from "@/components/revenue/template-library";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/mensagens")({
  head: () => ({ meta: [{ title: "Mensagens — Azify Revenue" }, { name: "description", content: "Modelos prontos de mensagem e fila de envios do WhatsApp." }, { property: "og:title", content: "Mensagens — Azify Revenue" }, { property: "og:description", content: "Modelos prontos e fila de envios." }] }),
  component: Outbox,
});

function Outbox() {
  const [tab, setTab] = useState<"modelos" | "fila">("modelos");
  const [status, setStatus] = useState("");
  const q = useRows({ table: "outbox", order: "created_at", limit: 300, eq: status ? { status } : undefined });
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageTitle title="Mensagens" subtitle="Modelos para conduzir a conversa, confirmar compromissos e acompanhar. A fila mostra cada envio real." />
      <div className="flex gap-2"><Button size="sm" variant={tab === "modelos" ? "default" : "outline"} onClick={() => setTab("modelos")}>Modelos</Button><Button size="sm" variant={tab === "fila" ? "default" : "outline"} onClick={() => setTab("fila")}>Fila de envios</Button></div>
      {tab === "modelos" ? <TemplateLibrary scope="mensagem" title="Modelos de mensagem" /> : <Card actions={<NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Todos</option>{["pendente", "enviando", "enviado", "suprimido", "falhou", "incerto", "cancelado"].map((s) => <option key={s}>{s}</option>)}</NativeSelect>} title={`${q.data?.total ?? 0} envios`}>
        {!q.data?.rows.length ? <EmptyState title="Nada na fila" /> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Criado</th><th>Tipo</th><th>Destino</th><th>Mensagem</th><th>Status</th><th>Detalhe</th></tr></thead>
            <tbody>{q.data.rows.map((o) => <tr key={o.id} className="border-t align-top"><td className="py-1">{fmtDT(o.created_at)}</td><td>{o.kind}</td><td>{String(o.target).replace(/\d(?=\d{4})/g, "•")}</td><td className="max-w-72 truncate">{(o.payload as { text?: string }).text}</td><td><Pill tone={o.status === "enviado" ? "ok" : ["falhou", "incerto"].includes(o.status) ? "danger" : "muted"}>{o.status}</Pill></td><td className="max-w-56 truncate text-xs">{o.error}</td></tr>)}</tbody></table>
        )}
      </Card>}
    </div>
  );
}

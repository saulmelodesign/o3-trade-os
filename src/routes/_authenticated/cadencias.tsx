import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { enrollContact, seedSequences } from "@/lib/revenue.functions";
import { EmptyState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/cadencias")({
  head: () => ({ meta: [{ title: "Cadências — Azify Revenue" }, { name: "description", content: "Follow-ups automáticos no WhatsApp com checagens antes de cada envio." }] }),
  component: Cadences,
});

function Cadences() {
  const tenant = useActiveTenant();
  const seqs = useRows({ table: "sequences", order: "created_at", asc: true });
  const contacts = useRows({ table: "contacts", select: "id,name,opted_out_at", order: "name", asc: true, limit: 500 });
  const jobs = useRows({ table: "jobs", order: "run_at", limit: 100 });
  const seed = useServerFn(seedSequences);
  const enroll = useServerFn(enrollContact);
  const { save } = useSave();
  const act = useAction();
  const [pick, setPick] = useState<Record<string, string>>({});
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageTitle title="Cadências" subtitle="Até 2 tentativas proativas por contato em 7 dias. Antes de cada envio: descadastro, resposta nova, humano ativo e reunião marcada." />
      {!seqs.data?.rows.length ? (
        <EmptyState title="Nenhuma cadência"><Button className="mt-2" onClick={() => act(seed({ data: { tenantId: tenant.id } }), "Cadências iniciais criadas")}>Criar cadências iniciais</Button></EmptyState>
      ) : seqs.data.rows.map((s) => (
        <Card key={s.id} title={<>{s.name} <span className="text-xs text-muted-foreground">v{s.version}</span></>} actions={<Switch checked={s.active} onCheckedChange={(v) => save("sequences", { id: s.id, active: v })} aria-label="Ativa" />}>
          <ol className="mb-3 list-decimal pl-5 text-sm">{(s.steps as { bizDays: number; text: string }[]).map((st, i) => <li key={i}>+{st.bizDays} dia(s) útil(eis): {st.text}</li>)}</ol>
          <div className="flex gap-2">
            <NativeSelect value={pick[s.id] ?? ""} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })} aria-label="Contato"><option value="">Inscrever lead…</option>{(contacts.data?.rows ?? []).filter((c) => !c.opted_out_at).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
            <Button size="sm" disabled={!pick[s.id] || !s.active} onClick={() => act(enroll({ data: { tenantId: tenant.id, sequenceId: s.id, contactId: pick[s.id] } }), (r) => `${r.steps} follow-ups agendados`)}>Inscrever</Button>
          </div>
        </Card>
      ))}
      <Card title="Fila de execução (servidor)">
        {!jobs.data?.rows.length ? <p className="text-sm text-muted-foreground">Sem tarefas.</p> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Quando</th><th>Tipo</th><th>Status</th><th>Tentativas</th><th>Erro</th></tr></thead>
            <tbody>{jobs.data.rows.map((j) => <tr key={j.id} className="border-t"><td className="py-1">{fmtDT(j.run_at)}</td><td>{j.kind}</td><td><Pill>{j.status}</Pill></td><td>{j.attempts}</td><td className="max-w-64 truncate text-xs">{j.error}</td></tr>)}</tbody></table>
        )}
      </Card>
    </div>
  );
}

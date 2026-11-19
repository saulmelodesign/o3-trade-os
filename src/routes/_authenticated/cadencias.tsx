import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { enrollContact, installPresets } from "@/lib/revenue.functions";
import { SEQUENCE_PRESETS } from "@/lib/revenue-presets";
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
  const install = useServerFn(installPresets);
  const enroll = useServerFn(enrollContact);
  const { save } = useSave();
  const act = useAction();
  const [pick, setPick] = useState<Record<string, string>>({});
  return (
    <div className="space-y-4 p-6 lg:px-8">
      <PageTitle title="O próximo contato, no momento certo." subtitle="Até 2 tentativas proativas por contato em 7 dias. Antes de cada envio: descadastro, resposta nova, humano ativo e reunião marcada." />
      <Presets have={(seqs.data?.rows ?? []).map((s) => s.preset_key ?? s.name)} onUse={(key) => act(install({ data: { tenantId: tenant.id, kind: "sequences", keys: key ? [key] : undefined } }), (r) => (r.created ? `${r.created} cadência(s) criada(s)` : "Já estava criada"))} />
      {!seqs.data?.rows.length ? (
        <EmptyState title="Nenhuma cadência">Use um dos modelos prontos acima.</EmptyState>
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

function Presets({ have, onUse }: { have: string[]; onUse: (key?: string) => void }) {
  const left = SEQUENCE_PRESETS.filter((p) => !have.includes(p.key) && !have.includes(p.name));
  if (!left.length) return null;
  return (
    <Card title="Modelos prontos" actions={left.length > 1 ? <Button size="sm" variant="outline" onClick={() => onUse()}>Usar todos</Button> : undefined}>
      <div className="grid gap-3 md:grid-cols-2">
        {left.map((p) => (
          <div key={p.key} className="rounded-xl border bg-card p-3">
            <p className="text-sm font-medium">{p.name}</p>
            <p className="text-sm text-muted-foreground">{p.description}</p>
            <p className="mt-1 text-xs text-muted-foreground">{p.steps.length} passos</p>
            <Button size="sm" className="mt-2" onClick={() => onUse(p.key)}>Usar modelo</Button>
          </div>
        ))}
      </div>
    </Card>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useRows, useSave } from "@/hooks/use-rows";
import { PageTitle, EmptyState } from "@/components/revenue/states";
import { Card, Pill } from "@/components/revenue/kit";
import { formatBRL } from "@/lib/crm-core";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/relacionamento")({
  head: () => ({ meta: [{ title: "Relacionamento — Azify Revenue" }, { name: "description", content: "Onboarding após ganho, renovações e próximos passos dos clientes." }] }),
  component: Relationship,
});

function Relationship() {
  const won = useRows({ table: "deals", select: "id,title,amount,renewal_at,next_step,primary_contact_id,stage:stages!inner(name,is_won),contact:contacts!deals_tenant_id_primary_contact_id_fkey(name,opted_out_at)", eq: { "stage.is_won": true }, limit: 200 });
  const { save } = useSave();
  const rows = won.data?.rows ?? [];
  const days = (d?: string | null) => (d ? Math.ceil((new Date(d + "T00:00:00").getTime() - Date.now()) / 86400000) : null);
  return (
    <div className="space-y-4 p-6 lg:px-8">
      <PageTitle title="A relação continua depois da venda." subtitle="Clientes ganhos. Saúde do cliente: não disponível (sem sinais de produto/faturamento conectados)." />
      <Card title="Clientes">
        {!rows.length ? <EmptyState title="Nenhum negócio ganho ainda" /> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Negócio</th><th>Contato</th><th>Valor</th><th>Renovação</th><th>Próximo passo</th><th>Saúde</th><th></th></tr></thead>
            <tbody>{rows.map((d) => { const left = days(d.renewal_at); return (
              <tr key={d.id} className="border-t"><td className="py-2"><Link to="/crm/oportunidades/$id" params={{ id: d.id }} className="text-primary hover:underline">{d.title}</Link></td><td>{d.contact?.name}{d.contact?.opted_out_at && <Pill tone="danger">descadastrado</Pill>}</td><td>{formatBRL(d.amount)}</td>
                <td><Input type="date" className="h-8 w-40" defaultValue={d.renewal_at ?? ""} onBlur={(e) => save("deals", { id: d.id, renewal_at: e.target.value || null }, "Renovação salva")} />{left != null && left <= 60 && <Pill tone="warn">{left} dias</Pill>}</td>
                <td className="max-w-48 truncate">{d.next_step ?? "—"}</td><td className="text-xs text-muted-foreground">não disponível</td>
                <td><Button size="sm" variant="ghost" onClick={() => save("tasks", { title: `Onboarding: ${d.title}`, deal_id: d.id, contact_id: d.primary_contact_id, due_at: new Date(Date.now() + 2 * 86400000).toISOString() }, "Tarefa de onboarding criada")}>Onboarding</Button></td></tr>
            ); })}</tbody></table>
        )}
      </Card>
    </div>
  );
}

import {OwnerSelect} from '@/components/revenue/owner-select';
import {initialRevenue} from '@/lib/crm-display';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Building2, ExternalLink, Mail, Phone, Star, Sparkles } from "lucide-react";
import { getDeal, updateDeal } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { formatBRL } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { ProcessLinks } from "@/components/revenue/process-links";
import { RecordSelectFields } from "@/components/revenue/crm-select-fields";
import { NotesBox, TasksBox } from "@/components/revenue/notes-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/crm/oportunidades/$id")({
  head: () => ({ meta: [{ title: "Oportunidade — Azify Revenue" }, { name: "description", content: "Detalhes da oportunidade." }] }),
  component: DealPage,
});

type Primary = { id: string; name: string; role: string | null; score: number; identities: { channel: string; normalized_value: string }[]; address: { confirmation_status: string; city: string | null; state: string | null }[] | { confirmation_status: string; city: string | null; state: string | null } | null } | null;

function DealPage() {
  const { id } = Route.useParams();
  const tenant = useActiveTenant();
  const fn = useServerFn(getDeal);
  const upd = useServerFn(updateDeal);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["deal", tenant.id, id], queryFn: () => fn({ data: { tenantId: tenant.id, id } }) });
  const [editing, setEditing] = useState(false);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>;
  const d = q.data;
  if (!d) return <div className="p-6"><ErrorState message="Oportunidade não encontrada nesta empresa." /></div>;
  const company = d.company as { id: string; name: string; segment: string | null } | null;
  const primary = d.primary as Primary;
  const stage = d.stage as { id: string; name: string } | null;
  const addr = primary ? (Array.isArray(primary.address) ? primary.address[0] : primary.address) : null;

  async function patch(p: Record<string, unknown>) {
    try { await upd({ data: { tenantId: tenant.id, id, ...p } }); qc.invalidateQueries(); toast.success("Oportunidade atualizada"); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="p-6">
      <Link to="/crm/oportunidades" search={{ period: "all", status: "all", view: "kanban" }} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Oportunidades</Link>
      <section className="mb-5 rounded-2xl border bg-card p-5"><h2 className="mb-4 font-semibold">Valores da oportunidade</h2><div className="grid gap-4 sm:grid-cols-3">{[["Setup · pagamento único",d.setup_amount],["MRR · receita mensal",d.mrr_amount],["Receita inicial · setup + 1 mês",initialRevenue(d)]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-muted/40 p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold text-primary">{formatBRL(value)}</p></div>)}</div><p className="mt-3 text-xs text-muted-foreground">A receita inicial não representa o valor total do contrato.</p></section><section className="mb-5 rounded-2xl border bg-card p-5"><h2 className="mb-3 font-semibold">Campos personalizados</h2><RecordSelectFields entity="deal" recordId={d.id} /></section><div className="grid gap-4 xl:grid-cols-[300px_1fr_280px]">
        {/* Esquerda: dados e ações */}
        <aside className="space-y-4">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            {primary ? (
              <Link to={company?"/crm/empresa/$id":"/crm/leads/$id"} params={{ id: company?.id??primary.id }} className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                <Building2 className="h-4 w-4" /> {company?.name ?? "Sem empresa"}
              </Link>
            ) : <p className="text-sm">{company?.name ?? "Sem empresa"}</p>}
            {primary && (
              <div className="mt-3 rounded-xl border-2 border-primary/30 bg-primary/5 p-3">
                <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-primary"><Star className="h-3 w-3" /> Contato principal</p>
                <p className="mt-1 font-semibold">{primary.name}</p>
                <p className="text-xs text-muted-foreground">{primary.role ?? "—"} · Score {primary.score}</p>
                <ul className="mt-2 space-y-0.5 text-xs">
                  {primary.identities.map((i) => <li key={i.normalized_value} className="flex items-center gap-1.5">{i.channel === "email" ? <Mail className="h-3 w-3" /> : <Phone className="h-3 w-3" />}{i.normalized_value}</li>)}
                </ul>
                <Button asChild size="sm" className="mt-3 w-full">
                  <Link to="/crm/leads/$id" params={{ id: primary.id }}><ExternalLink className="mr-1 h-3.5 w-3.5" /> Abrir lead</Link>
                </Button>
              </div>
            )}
            <h1 className="mt-4 text-lg font-semibold">{d.title}</h1>
            <p className="text-sm text-muted-foreground">{stage?.name}</p><div className="mt-3"><OwnerSelect key={d.owner_id??"unassigned"} value={d.owner_id} onChange={ownerId=>void patch({ownerId})}/></div>
            <div className="mt-3 grid gap-1">
              <Label htmlFor="stage" className="text-xs">Etapa</Label>
              <select id="stage" value={stage?.id} onChange={(e) => {
                const target = d.stages.find((s) => s.id === e.target.value);
                if (target?.is_lost && !d.loss_reason) {
                  const reason = window.prompt("Motivo da perda (obrigatório)")?.trim();
                  if (!reason) { e.target.value = stage?.id ?? ""; return; }
                  patch({ stageId: e.target.value, lossReason: reason });
                } else patch({ stageId: e.target.value });
              }} className="h-9 rounded-lg border bg-background px-2 text-sm">
                {d.stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <dl className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between"><dt className="text-muted-foreground">Responsável</dt><dd>{d.owner_name ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Previsão</dt><dd>{d.expected_close_at ? new Date(d.expected_close_at + "T12:00").toLocaleDateString("pt-BR") : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Status</dt><dd>{({ aberto: "Aberta", ganho: "Ganha", perdido: "Perdida" } as Record<string, string>)[d.status] ?? d.status}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Setup</dt><dd>{d.setup_amount === null ? "—" : formatBRL(d.setup_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">MRR</dt><dd>{d.mrr_amount === null ? "—" : formatBRL(d.mrr_amount)}</dd></div>
              {d.status !== "aberto" && <div className="flex justify-between"><dt className="text-muted-foreground">Fechamento efetivo</dt><dd className={d.closed_at ? "" : "text-destructive"}>{d.closed_at ? new Date(d.closed_at + "T12:00").toLocaleDateString("pt-BR") : "Pendente"}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Origem</dt><dd>{d.source ?? "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Prioridade</dt><dd>{({ baixa: "Baixa", media: "Média", alta: "Alta" } as Record<string, string>)[d.priority ?? ""] ?? "—"}</dd></div>
              {d.loss_reason && <div className="flex justify-between"><dt className="text-muted-foreground">Motivo da perda</dt><dd>{d.loss_reason}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Entrega</dt><dd>{addr ? (addr.confirmation_status === "confirmed" ? `Confirmado · ${addr.city}/${addr.state}` : "Rascunho") : "Não informado"}</dd></div>
            </dl>
            <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setEditing((v) => !v)}>{editing ? "Fechar edição" : "Editar"}</Button>
            {editing && (
              <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; patch({ title: f.title, nextStep: f.nextStep, expectedCloseAt: f.expectedCloseAt, setup: f.setup, mrr: f.mrr, source: f.source, priority: f.priority, actionPlan: f.actionPlan,ownerId:f.ownerId, ...(d.status !== "aberto" ? { closedAt: f.closedAt, lossReason: f.lossReason } : {}) }); setEditing(false); }}>
                <Input name="title" defaultValue={d.title} aria-label="Título" required />
                <OwnerSelect value={d.owner_id}/>
                <Input name="expectedCloseAt" type="date" defaultValue={d.expected_close_at ?? ""} aria-label="Previsão de fechamento" />
                <Input name="nextStep" defaultValue={d.next_step ?? ""} placeholder="Próximo passo" aria-label="Próximo passo" />
                <div className="grid grid-cols-2 gap-2">
                  <Input name="setup" type="number" min={0} defaultValue={d.setup_amount ?? ""} placeholder="Setup" aria-label="Setup" />
                  <Input name="mrr" type="number" min={0} defaultValue={d.mrr_amount ?? ""} placeholder="MRR" aria-label="MRR" />
                </div>
                <Input name="source" defaultValue={d.source ?? ""} placeholder="Origem do negócio" aria-label="Origem do negócio" />
                <select name="priority" defaultValue={d.priority ?? ""} aria-label="Prioridade" className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="">Sem prioridade</option><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select>
                <Input name="actionPlan" defaultValue={d.action_plan ?? ""} placeholder="Plano de ação" aria-label="Plano de ação" />
                {d.status !== "aberto" && <Label className="text-xs">Fechamento efetivo<Input name="closedAt" type="date" defaultValue={d.closed_at ?? ""} /></Label>}
                {d.status === "perdido" && <Input name="lossReason" defaultValue={d.loss_reason ?? ""} placeholder="Motivo da perda" aria-label="Motivo da perda" required />}
                <p className="text-[11px] text-muted-foreground">Setup e MRR vazios ficam como "não informado" (diferente de zero).</p>
                <Button size="sm" type="submit">Salvar</Button>
              </form>
            )}
          </section>
        </aside>

        {/* Centro: abas */}
        <section className="min-w-0 rounded-2xl border bg-card p-5 shadow-sm">
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Visão geral</TabsTrigger>
              <TabsTrigger value="activities">Atividades</TabsTrigger>
              <TabsTrigger value="intel">Inteligência</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="space-y-6 pt-4">
              <div><h3 className="mb-1 text-sm font-semibold">Próximo passo</h3><p className="text-sm text-muted-foreground">{d.next_step ?? "Não definido"}</p></div>
              <div><h3 className="mb-2 text-sm font-semibold">Tarefas</h3><TasksBox tasks={d.tasks} context={{ deal: { id: d.id, name: d.title }, contact: primary ? { id: primary.id, name: primary.name } : null, contacts: d.contacts.flatMap((x) => { const c = x.contact as { id: string; name: string } | null; return c ? [{ id: c.id, name: c.name }] : []; }) }} /></div>
              <div><h3 className="mb-2 text-sm font-semibold">Anotações</h3><NotesBox notes={d.notes} target={{ dealId: d.id, contactId: primary?.id }} /></div>
            </TabsContent>
            <TabsContent value="activities" className="pt-4">
              {d.activities.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma atividade registrada.</p> : (
                <ol className="space-y-3 border-l pl-4">
                  {d.activities.map((a) => <li key={a.id} className="text-sm"><p>{a.description}</p><p className="text-xs text-muted-foreground">{new Date(a.occurred_at).toLocaleString("pt-BR")}</p></li>)}
                </ol>
              )}
            </TabsContent>
            <TabsContent value="intel" className="pt-4">
              <div className="flex items-start gap-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                <Sparkles className="mt-0.5 h-4 w-4 text-primary" />
                <p>Resumo e sugestões do assistente inteligente: implementação pendente (prompt 03). Nenhuma análise é simulada.</p>
              </div>
            </TabsContent>
          </Tabs>
        </section>

        {/* Direita: pessoas envolvidas */}
        <aside className="space-y-4"><section className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold">Pessoas na negociação</h2>
          <ul className="space-y-2">
            {d.contacts.map((dc) => {
              const c = dc.contact as { id: string; name: string; role: string | null } | null;
              if (!c) return null;
              return (
                <li key={c.id}>
                  <Link to="/crm/leads/$id" params={{ id: c.id }} className="block rounded-lg border p-2.5 text-sm hover:border-primary">
                    <span className="font-medium">{c.name}</span>{dc.is_primary && <span className="ml-2 rounded bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">Principal</span>}
                    <span className="block text-xs text-muted-foreground">{c.role ?? "—"}</span>
                  </Link>
                </li>
              );
            })}
          </ul></section><ProcessLinks dealId={id} />
        </aside>
      </div>
    </div>
  );
}

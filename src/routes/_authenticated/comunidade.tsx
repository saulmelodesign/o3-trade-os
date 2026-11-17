import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { groupInsights, importGroups, scheduleGroupPost, summarizeGroup } from "@/lib/revenue.functions";
import { EmptyState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/comunidade")({
  head: () => ({ meta: [{ title: "Comunidade — Azify Revenue" }, { name: "description", content: "Grupos monitorados do WhatsApp com conversa, insights e posts agendados." }] }),
  component: Community,
});

function Community() {
  const tenant = useActiveTenant();
  const groups = useRows({ table: "community_groups", order: "name", asc: true });
  const imp = useServerFn(importGroups);
  const act = useAction();
  const { save } = useSave();
  const [sel, setSel] = useState<string | null>(null);
  const g = groups.data?.rows.find((x) => x.id === sel);
  return (
    <div className="flex h-screen flex-col p-4">
      <PageTitle title="Comunidade" subtitle="Só grupos selecionados e monitorados. Sem chatbot nesta página." actions={<Button size="sm" variant="outline" onClick={() => act(imp({ data: { tenantId: tenant.id } }), (r) => `${r.found} grupos encontrados (ative o monitoramento dos que quiser)`)}>Buscar grupos</Button>} />
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[260px_1fr_320px]">
        <Card className="min-h-0 overflow-y-auto p-2">
          {!groups.data?.rows.length ? <EmptyState title="Nenhum grupo">Use “Buscar grupos”.</EmptyState> : groups.data.rows.map((x) => (
            <div key={x.id} className={`mb-1 flex items-center justify-between gap-2 rounded-lg p-2 text-sm hover:bg-muted ${sel === x.id ? "bg-muted" : ""}`}>
              <button className="flex-1 truncate text-left" onClick={() => setSel(x.id)}>{x.name}{x.tags?.length ? <span className="block text-xs text-muted-foreground">{x.tags.join(", ")}</span> : null}</button>
              <Switch checked={x.monitored} onCheckedChange={(v) => save("community_groups", { id: x.id, monitored: v }, v ? "Monitorando" : "Pausado (dados preservados)")} aria-label="Monitorar" />
            </div>))}
        </Card>
        {g ? <GroupView g={g} /> : <Card className="col-span-2 flex items-center justify-center text-sm text-muted-foreground">Selecione um grupo</Card>}
      </div>
    </div>
  );
}

function GroupView({ g }: { g: Record<string, any> }) {
  const tenant = useActiveTenant();
  const [days, setDays] = useState(7);
  const fn = useServerFn(groupInsights);
  const sum = useServerFn(summarizeGroup);
  const sched = useServerFn(scheduleGroupPost);
  const act = useAction();
  const { save } = useSave();
  const q = useQuery({ queryKey: ["ginsights", g.id, days], queryFn: () => fn({ data: { tenantId: tenant.id, groupId: g.id, days } }) });
  const posts = useRows({ table: "community_posts", eq: { group_id: g.id }, order: "created_at" });
  const [post, setPost] = useState("");
  const [when, setWhen] = useState("");
  const d = q.data;
  return (
    <>
      <Card className="flex min-h-0 flex-col p-0">
        <div className="border-b p-3"><p className="font-semibold">{g.name}</p>
          <div className="mt-1 flex gap-2"><Input className="h-7 w-48" defaultValue={(g.tags ?? []).join(", ")} placeholder="tags" onBlur={(e) => save("community_groups", { id: g.id, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} /><Input className="h-7 w-40" defaultValue={g.owner_name ?? ""} placeholder="responsável" onBlur={(e) => save("community_groups", { id: g.id, owner_name: e.target.value })} /></div></div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
          {q.isLoading ? <LoadingState /> : !d?.messages.length ? <p className="text-sm text-muted-foreground">Sem mensagens no período (histórico anterior à conexão não é garantido pela API).</p> : d.messages.map((m) => (
            <div key={m.id} id={`m-${m.id}`} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${m.from_me ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>
              {!m.from_me && <p className="text-xs font-semibold">{m.sender_name ?? m.sender_phone ?? m.sender_lid}</p>}<p className="whitespace-pre-wrap">{m.body}</p><p className="text-[10px] opacity-70">{fmtDT(m.sent_at)}</p>
            </div>))}
        </div>
        <div className="space-y-2 border-t p-3">
          <Textarea rows={2} value={post} onChange={(e) => setPost(e.target.value)} placeholder="Novo post para o grupo (rascunho → aprovação → agendamento)" />
          <Button size="sm" disabled={!post.trim()} onClick={async () => { await save("community_posts", { group_id: g.id, body: post.trim() }, "Rascunho criado"); setPost(""); }}>Salvar rascunho</Button>
          <ul className="space-y-1 text-sm">{(posts.data?.rows ?? []).filter((p) => !["enviado", "cancelado"].includes(p.status)).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2"><Pill>{p.status}</Pill><span className="flex-1 truncate">{p.body}</span>
              {p.status === "rascunho" && <Button size="sm" variant="outline" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "aprovar" } }), "Aprovado")}>Aprovar</Button>}
              {p.status === "aprovado" && <><Input type="datetime-local" className="h-8 w-48" value={when} onChange={(e) => setWhen(e.target.value)} /><Button size="sm" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "agendar", scheduledAt: when ? new Date(when).toISOString() : undefined } }), "Agendado — o servidor envia mesmo com o navegador fechado")}>Agendar</Button></>}
              <Button size="sm" variant="ghost" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "cancelar" } }), "Cancelado")}>Cancelar</Button></li>))}</ul>
        </div>
      </Card>
      <div className="min-h-0 space-y-3 overflow-y-auto">
        <Card title="Insights" actions={<NativeSelect value={days} onChange={(e) => setDays(+e.target.value)}><option value={1}>24h</option><option value={7}>7 dias</option><option value={30}>30 dias</option></NativeSelect>}>
          <div className="grid grid-cols-2 gap-2"><Stat label="Mensagens" value={d?.total ?? "—"} /><Stat label="Participantes ativos" value={d?.participants ?? "—"} /></div>
          <p className="mt-3 text-xs font-semibold">Mais ativos</p><ul className="text-sm">{(d?.top ?? []).map((t) => <li key={t.name} className="flex justify-between"><span>{t.name}</span><span>{t.count}</span></li>)}</ul>
        </Card>
        <Card title="Perguntas em aberto"><p className="mb-1 text-xs text-muted-foreground">Regra: termina com “?” e sem resposta da empresa depois.</p>
          <ul className="space-y-1 text-sm">{(d?.openQuestions ?? []).map((o) => <li key={o.id}><a href={`#m-${o.id}`} className="hover:underline">{o.who}: {o.body}</a></li>)}</ul></Card>
        <Card title="Resumo e temas" actions={<Button size="sm" variant="outline" onClick={() => act(sum({ data: { tenantId: tenant.id, groupId: g.id } }), (r) => (r.unchanged ? "Sem mensagens novas" : "Resumo atualizado"))}>Atualizar</Button>}>
          <p className="text-sm">{d?.summary ?? "Ainda sem resumo."}</p>
          <ul className="mt-2 space-y-1 text-sm">{((d?.insights as { themes?: { theme: string; sentiment: string; message_ids: string[] }[] })?.themes ?? []).map((t) => <li key={t.theme}><Pill tone={t.sentiment === "negativo" ? "danger" : t.sentiment === "positivo" ? "ok" : "muted"}>{t.sentiment}</Pill> {t.theme} {t.message_ids?.[0] && <a href={`#m-${t.message_ids[0]}`} className="text-xs text-primary">fonte</a>}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Atualizado: {fmtDT(d?.summaryAt)} · sentimento é sinal incerto.</p>
        </Card>
      </div>
    </>
  );
}

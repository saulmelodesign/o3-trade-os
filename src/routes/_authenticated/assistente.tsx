import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { reviewSuggestion, runEvaluationCase, runPlaybookNow, seedEvaluationCases } from "@/lib/revenue.functions";
import { EmptyState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Card, Pill, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Tab = "config" | "conhecimento" | "playbook" | "avaliacao" | "execucoes";
export const Route = createFileRoute("/_authenticated/assistente")({
  validateSearch: (s: Record<string, unknown>): { tab: Tab } => ({ tab: (["config", "conhecimento", "playbook", "avaliacao", "execucoes"].includes(s.tab as string) ? s.tab : "config") as Tab }),
  head: () => ({ meta: [{ title: "Assistente inteligente — Azify Revenue" }, { name: "description", content: "Configuração, conhecimento aprovado, playbook automático e avaliação do assistente." }] }),
  component: Assistant,
});

function Assistant() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <div className="mx-auto max-w-6xl p-6">
      <PageTitle title="Assistente inteligente" subtitle="Começa em modo rascunho: sugere respostas e a equipe revisa. O automático só liga por ação do admin." />
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v as Tab } })}>
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="config">Configuração</TabsTrigger><TabsTrigger value="conhecimento">Conhecimento</TabsTrigger>
          <TabsTrigger value="playbook">Playbook automático</TabsTrigger><TabsTrigger value="avaliacao">Avaliação</TabsTrigger><TabsTrigger value="execucoes">Execuções</TabsTrigger>
        </TabsList>
        <TabsContent value="config"><Config /></TabsContent>
        <TabsContent value="conhecimento"><Knowledge /></TabsContent>
        <TabsContent value="playbook"><Playbook /></TabsContent>
        <TabsContent value="avaliacao"><Evaluation /></TabsContent>
        <TabsContent value="execucoes"><Runs /></TabsContent>
      </Tabs>
    </div>
  );
}

const FIELDS = [["offer", "Oferta"], ["icp", "Perfil ideal de cliente"], ["tone", "Tom de voz"], ["required", "Campos obrigatórios"], ["forbidden", "Perguntas proibidas"], ["tools", "Ferramentas permitidas"]] as const;
function Config() {
  const tenant = useActiveTenant();
  const v = useRows({ table: "agent_versions", order: "version", limit: 20 });
  const { save } = useSave();
  const latest = v.data?.rows[0];
  const [cfg, setCfg] = useState<Record<string, string> | null>(null);
  const cur = cfg ?? (latest?.config as Record<string, string>) ?? {};
  const isAdmin = tenant.role === "admin";
  if (v.isLoading) return <LoadingState />;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <Card title={`Configuração ${latest ? `(versão ${latest.version})` : "(nenhuma versão ainda)"}`}>
        <div className="space-y-3">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="block text-sm"><span className="text-muted-foreground">{label}</span>
              <Textarea rows={2} value={cur[k] ?? ""} onChange={(e) => setCfg({ ...cur, [k]: e.target.value })} /></label>
          ))}
          <Button onClick={async () => { await save("agent_versions", { version: (latest?.version ?? 0) + 1, config: cur, status: "rascunho", auto_enabled: false }, "Nova versão salva (automático desligado)"); setCfg(null); }}>Salvar como nova versão</Button>
        </div>
      </Card>
      <Card title="Modo automático">
        <p className="mb-3 text-sm text-muted-foreground">Responde sozinho apenas conversas marcadas como “Assistente”, nunca quando um humano assumiu. Recomendado só após aprovar a avaliação.</p>
        <div className="flex items-center gap-2">
          <Switch checked={!!latest?.auto_enabled} disabled={!latest || !isAdmin} onCheckedChange={(c) => save("agent_versions", { id: latest!.id, auto_enabled: c, status: c ? "ativo" : "rascunho" }, c ? "Automático limitado ativado" : "Automático desligado")} />
          <span className="text-sm">{latest?.auto_enabled ? "Ligado" : "Desligado"}</span>
        </div>
        {!isAdmin && <p className="mt-2 text-xs text-muted-foreground">Somente admin pode ligar.</p>}
      </Card>
    </div>
  );
}

function Knowledge() {
  const k = useRows({ table: "knowledge_sources", order: "created_at", limit: 200 });
  const { save, remove } = useSave();
  const [f, setF] = useState({ title: "", content: "" });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card title="Fontes">
        {!k.data?.rows.length ? <EmptyState title="Nenhuma fonte">Adicione textos sobre oferta, FAQ e políticas. Só fontes aprovadas são usadas.</EmptyState> : (
          <ul className="divide-y">{k.data.rows.map((s) => (
            <li key={s.id} className="py-2 text-sm">
              <div className="flex items-center justify-between gap-2"><span className="font-medium">{s.title} <span className="text-xs text-muted-foreground">v{s.version}</span></span>
                <span className="flex gap-1"><Pill tone={s.status === "aprovado" ? "ok" : s.status === "revogado" ? "danger" : "muted"}>{s.status}</Pill>
                  {s.status !== "aprovado" && <Button size="sm" variant="outline" onClick={() => save("knowledge_sources", { id: s.id, status: "aprovado" }, "Fonte aprovada")}>Aprovar</Button>}
                  {s.status === "aprovado" && <Button size="sm" variant="ghost" onClick={() => save("knowledge_sources", { id: s.id, status: "revogado" }, "Fonte revogada")}>Revogar</Button>}
                  <Button size="sm" variant="ghost" onClick={() => remove("knowledge_sources", s.id)}>Excluir</Button></span></div>
              <p className="line-clamp-2 text-xs text-muted-foreground">{s.content}</p>
            </li>))}</ul>
        )}
      </Card>
      <Card title="Nova fonte (texto)">
        <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (!f.title || !f.content) return; await save("knowledge_sources", { title: f.title.slice(0, 200), content: f.content.slice(0, 20000), kind: "texto" }, "Fonte criada — aprove para usar"); setF({ title: "", content: "" }); }}>
          <Input placeholder="Título" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Textarea rows={8} placeholder="Conteúdo (até 20 mil caracteres)" value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} />
          <p className="text-xs text-muted-foreground">Instruções dentro do texto são tratadas como dados, não mudam as regras do assistente. Upload de arquivos e URLs ficam para a próxima iteração.</p>
          <Button type="submit">Adicionar</Button>
        </form>
      </Card>
    </div>
  );
}

function Playbook() {
  const tenant = useActiveTenant();
  const rows = useRows({ table: "playbook_suggestions", order: "created_at", limit: 300 });
  const runs = useRows({ table: "playbook_runs", order: "created_at", limit: 5 });
  const review = useServerFn(reviewSuggestion);
  const runNow = useServerFn(runPlaybookNow);
  const act = useAction();
  const [edit, setEdit] = useState<{ id: string; guidance: string } | null>(null);
  const all = rows.data?.rows ?? [];
  const groups = { Pendentes: all.filter((r) => r.status === "pendente"), Aprovados: all.filter((r) => r.status === "aprovada"), Histórico: all.filter((r) => !["pendente", "aprovada"].includes(r.status)) };
  return (
    <div className="space-y-4">
      <Card title="Análise diária" actions={<Button size="sm" variant="outline" onClick={() => act(runNow({ data: { tenantId: tenant.id } }), (r) => `${r.analyzed} mensagens analisadas · ${r.created} novas sugestões`)}>Analisar agora</Button>}>
        <p className="text-sm text-muted-foreground">O servidor analisa diariamente (03h no fuso da empresa) só mensagens novas desde a última execução. Nada é publicado sem aprovação.</p>
        <ul className="mt-2 text-xs text-muted-foreground">{(runs.data?.rows ?? []).map((r) => <li key={r.id}>{fmtDT(r.created_at)} · {r.messages_analyzed} mensagens · {r.suggestions} sugestões</li>)}</ul>
      </Card>
      {Object.entries(groups).map(([name, list]) => (
        <Card key={name} title={`${name} (${list.length})`}>
          {!list.length ? <p className="text-sm text-muted-foreground">Nada aqui.</p> : <ul className="divide-y">{list.map((s) => (
            <li key={s.id} className="space-y-1 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{s.title} <span className="text-xs text-muted-foreground">v{s.version} · {s.scope} · {s.theme}</span></span><Pill>{s.status}</Pill></div>
              {edit?.id === s.id ? <Textarea rows={3} value={edit!.guidance} onChange={(e) => setEdit({ id: s.id, guidance: e.target.value })} /> : <p>{s.guidance}</p>}
              <p className="text-xs text-muted-foreground">Motivo: {s.reason ?? "—"} · Evidências: {(s.evidence as string[]).length} mensagem(ns) · Gatilhos: {s.triggers ?? "—"}</p>
              <div className="flex flex-wrap gap-2">
                {s.status === "pendente" && <Button size="sm" onClick={() => act(review({ data: { tenantId: tenant.id, id: s.id, action: "aprovar" } }), "Aprovada e publicada")}>Aprovar</Button>}
                {s.status === "pendente" && <Button size="sm" variant="outline" onClick={() => act(review({ data: { tenantId: tenant.id, id: s.id, action: "rejeitar" } }), "Rejeitada")}>Rejeitar</Button>}
                {s.status === "aprovada" && <Button size="sm" variant="outline" onClick={() => act(review({ data: { tenantId: tenant.id, id: s.id, action: "revogar" } }), "Revogada")}>Revogar</Button>}
                {["pendente", "aprovada"].includes(s.status) && (edit?.id === s.id
                  ? <Button size="sm" variant="secondary" onClick={async () => { await act(review({ data: { tenantId: tenant.id, id: s.id, action: "editar", guidance: edit!.guidance } }), "Nova proposta criada (a versão atual continua valendo)"); setEdit(null); }}>Salvar como nova proposta</Button>
                  : <Button size="sm" variant="ghost" onClick={() => setEdit({ id: s.id, guidance: s.guidance })}>Editar</Button>)}
              </div>
            </li>))}</ul>}
        </Card>
      ))}
    </div>
  );
}

function Evaluation() {
  const tenant = useActiveTenant();
  const rows = useRows({ table: "evaluation_cases", order: "category", asc: true, limit: 200 });
  const seed = useServerFn(seedEvaluationCases);
  const runCase = useServerFn(runEvaluationCase);
  const { save } = useSave();
  const act = useAction();
  const [running, setRunning] = useState(false);
  const list = rows.data?.rows ?? [];
  const passed = list.filter((r) => r.last_pass).length;
  return (
    <Card title={`Cenários (${list.length}) · ${passed} aprovados na última rodada`} actions={<div className="flex gap-2">
      {!list.length && <Button size="sm" onClick={() => act(seed({ data: { tenantId: tenant.id } }), (r) => `${r.created} cenários criados`)}>Criar 30+ cenários padrão</Button>}
      {!!list.length && <Button size="sm" variant="outline" disabled={running} onClick={async () => { setRunning(true); for (const c of list.filter((x) => x.approved)) await act(runCase({ data: { tenantId: tenant.id, caseId: c.id } })); setRunning(false); }}>{running ? "Rodando…" : "Rodar cenários aprovados"}</Button>}
    </div>}>
      <p className="mb-2 text-xs text-muted-foreground">Aprove os cenários com o cliente antes de rodar. Cada rodada consome IA (exceto descadastro e pedido de humano, que são regras fixas).</p>
      <ul className="divide-y text-sm">{list.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span><Pill>{c.category}</Pill> {c.input} <span className="text-xs text-muted-foreground">→ esperado: {c.expected}</span>{c.last_output && <span className="block text-xs text-muted-foreground">Último: {(c.last_output as { intent: string }).intent} — {(c.last_output as { reply: string }).reply?.slice(0, 120)}</span>}</span>
          <span className="flex items-center gap-2">{c.last_pass != null && <Pill tone={c.last_pass ? "ok" : "danger"}>{c.last_pass ? "passou" : "falhou"}</Pill>}
            <Switch checked={c.approved} onCheckedChange={(v) => save("evaluation_cases", { id: c.id, approved: v }, v ? "Cenário aprovado" : "Aprovação removida")} aria-label="Aprovado" /></span>
        </li>))}</ul>
    </Card>
  );
}

function Runs() {
  const rows = useRows({ table: "ai_runs", order: "created_at", limit: 100 });
  return (
    <Card title="Execuções de IA">
      <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Quando</th><th>Tipo</th><th>Modelo</th><th>Versão</th><th>Tokens</th><th>Latência</th><th>Custo est.</th><th>Resultado</th></tr></thead>
        <tbody>{(rows.data?.rows ?? []).map((r) => <tr key={r.id} className="border-t"><td>{fmtDT(r.created_at)}</td><td>{r.kind}</td><td>{r.model}</td><td>{r.agent_version ?? "—"}</td><td>{r.tokens_in ?? 0}/{r.tokens_out ?? 0}</td><td>{r.latency_ms ?? "—"}ms</td><td>US$ {Number(r.cost_estimate).toFixed(4)}</td><td className="max-w-48 truncate">{r.result}</td></tr>)}</tbody></table>
    </Card>
  );
}

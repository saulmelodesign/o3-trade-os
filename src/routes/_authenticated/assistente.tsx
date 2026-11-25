import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { assistantLab, reviewSuggestion, runEvaluationCase, runPlaybookNow, seedEvaluationCases } from "@/lib/revenue.functions";
import { EmptyState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Card, Pill, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

type Tab = "config" | "conhecimento" | "jornada" | "playbook" | "avaliacao" | "execucoes";
const TABS: Tab[] = ["config", "conhecimento", "jornada", "playbook", "avaliacao", "execucoes"];
export const Route = createFileRoute("/_authenticated/assistente")({
  validateSearch: (s: Record<string, unknown>): { tab: Tab } => ({ tab: (TABS.includes(s.tab as Tab) ? s.tab : "config") as Tab }),
  head: () => ({ meta: [{ title: "Assistente inteligente — Azify Revenue" }, { name: "description", content: "Configure a assistente, o conhecimento aprovado, a jornada de conversa e teste no laboratório." }, { property: "og:title", content: "Assistente inteligente — Azify Revenue" }, { property: "og:description", content: "Configure a assistente e teste no laboratório de conversa." }] }),
  component: Assistant,
});

type Cfg = Record<string, string>;
const DEFAULTS: Cfg = { name: "Gabi", company: "Azify", goal: "Qualificar leads e agendar reuniões", mode: "Automático", tone: "Adaptativo", disc: "true" };

function useAgent() {
  const v = useRows({ table: "agent_versions", order: "version", limit: 20 });
  const latest = v.data?.rows[0];
  return { v, latest, cfg: { ...DEFAULTS, ...((latest?.config as Cfg) ?? {}) } };
}

function Assistant() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <AssistantSettings initialTab={tab} onTabChange={(tab)=>navigate({search:{tab}})} />;
}
export function AssistantSettings({initialTab='config',onTabChange}:{initialTab?:Tab;onTabChange?:(tab:Tab)=>void}) {
  const [localTab,setLocalTab]=useState<Tab>(initialTab);
  const tab=onTabChange?initialTab:localTab;
  const navigate=({search}:{search:{tab:Tab}})=>{setLocalTab(search.tab);onTabChange?.(search.tab);};
  const { v, latest, cfg } = useAgent();
  const { save } = useSave();
  const [draft, setDraft] = useState<Cfg | null>(null);
  const cur = draft ?? cfg;
  const saveCfg = async () => {
    const auto = cur.mode === "Automático";
    await save("agent_versions", { version: (latest?.version ?? 0) + 1, config: cur, status: auto ? "ativo" : "rascunho", auto_enabled: auto }, auto ? "Configuração salva · respondendo automaticamente" : "Configuração salva · modo rascunho");
    setDraft(null);
  };
  return (
    <div className="p-6 lg:px-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <PageTitle title="Uma assistente. Conversas com contexto." subtitle={`Configure a ${cur.name}, teste os estilos e revise as respostas antes de ativar.`} />
        <Button onClick={saveCfg}>Salvar configuração</Button>
      </div>
      <Tabs value={tab} onValueChange={(t) => navigate({ search: { tab: t as Tab } })}>
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="config">Configuração</TabsTrigger><TabsTrigger value="conhecimento">Conhecimento</TabsTrigger><TabsTrigger value="jornada">Jornada e estilos</TabsTrigger>
        </TabsList>
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="min-w-0">
            <TabsContent value="config" className="mt-0">{v.isLoading ? <LoadingState /> : <Config cur={cur} set={setDraft} />}</TabsContent>
            <TabsContent value="conhecimento" className="mt-0 space-y-4"><Knowledge /><Card title="Aprendizados"><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => navigate({ search: { tab: "playbook" } })}>Revisar playbook automático</Button><Button variant="ghost" onClick={() => navigate({ search: { tab: "avaliacao" } })}>Avaliação</Button><Button variant="ghost" onClick={() => navigate({ search: { tab: "execucoes" } })}>Execuções de IA</Button></div></Card></TabsContent>
            <TabsContent value="jornada" className="mt-0"><Journey /></TabsContent>
            <TabsContent value="playbook" className="mt-0"><Playbook /></TabsContent>
            <TabsContent value="avaliacao" className="mt-0"><Evaluation /></TabsContent>
            <TabsContent value="execucoes" className="mt-0"><Runs /></TabsContent>
          </div>
          <Lab name={cur.name} company={cur.company} />
        </div>
      </Tabs>
    </div>
  );
}

const FIELDS = [["offer", "Oferta"], ["icp", "Perfil ideal de cliente"], ["required", "Campos obrigatórios"], ["forbidden", "Perguntas proibidas"]] as const;
function Config({ cur, set }: { cur: Cfg; set: (c: Cfg) => void }) {
  const up = (k: string, val: string) => set({ ...cur, [k]: val });
  const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";
  return (
    <div className="space-y-4">
      <Card title="Identidade e objetivo" actions={<Pill tone="primary">Assistente inteligente</Pill>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm"><span className="text-muted-foreground">Nome da assistente</span><Input value={cur.name} onChange={(e) => up("name", e.target.value)} /></label>
          <label className="text-sm"><span className="text-muted-foreground">Empresa</span><Input value={cur.company} onChange={(e) => up("company", e.target.value)} /></label>
          <label className="text-sm sm:col-span-2"><span className="text-muted-foreground">Objetivo da conversa</span><Textarea rows={2} value={cur.goal} onChange={(e) => up("goal", e.target.value)} /></label>
          <label className="text-sm"><span className="text-muted-foreground">Modo de atuação</span><select className={sel} value={cur.mode} onChange={(e) => up("mode", e.target.value)}><option>Automático</option><option>Rascunho</option></select></label>
          <label className="text-sm"><span className="text-muted-foreground">Tom padrão</span><select className={sel} value={cur.tone} onChange={(e) => up("tone", e.target.value)}>{["Adaptativo", "Direto", "Acolhedor", "Analítico"].map((t) => <option key={t}>{t}</option>)}</select></label>
          {FIELDS.map(([k, label]) => <label key={k} className="text-sm sm:col-span-2"><span className="text-muted-foreground">{label}</span><Textarea rows={2} value={cur[k] ?? ""} onChange={(e) => up(k, e.target.value)} /></label>)}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm"><Switch checked={cur.disc === "true"} onCheckedChange={(c) => up("disc", String(c))} />Adaptar a forma de responder a sinais de comunicação, com hipótese revisável.</label>
        <p className="mt-3 rounded-md bg-muted p-3 text-xs text-muted-foreground">A apresentação identifica a {cur.name} como assistente inteligente. Fatos, preços e condições permanecem iguais em todos os estilos. No modo Automático ela responde sozinha toda conversa individual que não estiver com uma pessoa da equipe.</p>
      </Card>
      <Card title="Limites e passagem para a equipe">
        <ul className="divide-y text-sm">{([["Responder com conhecimento aprovado", true], ["Oferecer horários disponíveis", true], ["Transferir quando solicitado", true], ["Alterar preços e condições", false]] as const).map(([t, ok]) => <li key={t} className="flex items-center justify-between py-2"><span>{t}</span><Pill tone={ok ? "ok" : "warn"}>{ok ? "Permitido" : "Revisão humana"}</Pill></li>)}</ul>
      </Card>
    </div>
  );
}

const STEPS: [string, string][] = [["Apresentar e confirmar o contato", "Identificar-se como assistente inteligente."], ["Explicar a próxima ação", "Explicar o motivo antes de pedir uma ação."], ["Resolver a pendência na conversa", "Usar o link ou orientação aprovada."], ["Entregar material de apoio", "Usar apenas material disponível na base."], ["Descobrir motivação e problema", "Fazer uma pergunta por vez."], ["Conectar a necessidade à oferta", "Não inventar ganho ou prova social."], ["Combinar um compromisso", "Aceitar recusa e respeitar o tempo do lead."], ["Oferecer agendamento", "Confirmar somente após a reserva."]];
const STYLES: [string, string, string][] = [["D", "Direto", "Objetividade e próximo passo claro."], ["I", "Influente", "Proximidade e espaço para a conversa."], ["S", "Estável", "Acolhimento e explicação em etapas."], ["C", "Analítico", "Estrutura, detalhes e fontes disponíveis."]];
function Journey() {
  return (
    <Card title="Jornada de conversa em 8 etapas">
      <ol className="space-y-3">{STEPS.map(([t, d], i) => <li key={t} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span><div><p className="font-medium">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div></li>)}</ol>
      <h3 className="mt-6 mb-2 font-semibold">Adaptação de comunicação</h3>
      <ul className="divide-y text-sm">{STYLES.map(([k, n, d]) => <li key={k} className="flex justify-between gap-3 py-2"><strong>{n}</strong><span className="text-muted-foreground">{d}</span></li>)}</ul>
      <p className="mt-3 rounded-md bg-muted p-3 text-xs text-muted-foreground">Hipótese de estilo, não diagnóstico de personalidade. Uma ou duas palavras não bastam para classificar alguém. Preferência explícita prevalece; voz ou volume não são inferidos de transcrição. A hipótese pode ficar indefinida.</p>
    </Card>
  );
}

function Lab({ name, company }: { name: string; company: string }) {
  const tenant = useActiveTenant();
  const run = useServerFn(assistantLab);
  const [style, setStyle] = useState("auto");
  const [msgs, setMsgs] = useState<{ side: "in" | "out"; text: string }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const greeting = { side: "out" as const, text: `Olá! Sou a ${name}, assistente inteligente da ${company}. O que você gostaria de melhorar na sua operação?` };
  const all = msgs.length ? msgs : [greeting];
  const send = async () => {
    if (!text.trim() || busy) return;
    const next = [...all, { side: "in" as const, text: text.trim() }];
    setMsgs(next); setText(""); setBusy(true);
    try { const r = await run({ data: { tenantId: tenant.id, style, history: next } }); setMsgs([...next, { side: "out", text: r.reply }]); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Card title="Laboratório de conversa" className="h-fit lg:sticky lg:top-4" actions={<Button size="sm" variant="ghost" onClick={() => setMsgs([])}>Limpar</Button>}>
      <p className="mb-2 text-xs text-muted-foreground">Usa a IA com a configuração salva · nada é enviado no WhatsApp</p>
      <label className="text-sm"><span className="text-muted-foreground">Estilo para explorar</span>
        <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={style} onChange={(e) => setStyle(e.target.value)}><option value="auto">Automático · neutro inicialmente</option>{STYLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <div className="my-3 max-h-[420px] space-y-2 overflow-y-auto rounded-md bg-muted/50 p-3">
        {all.map((m, i) => <div key={i} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.side === "in" ? "ml-auto bg-primary text-primary-foreground" : "bg-card"}`}>{m.text}</div>)}
        {busy && <div className="w-fit rounded-lg bg-card px-3 py-2 text-sm text-muted-foreground">digitando…</div>}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Input placeholder="Escreva como se fosse o lead…" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" disabled={busy}>Enviar</Button>
      </form>
    </Card>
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

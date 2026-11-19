import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, CalendarDays, Plus, RefreshCw, Search, Settings2, Ticket, UsersRound } from "lucide-react";
import { Page, PageHeading, Badge, Initials } from "@/components/revenue/page";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { groupInsights, importGroups, scheduleGroupPost, summarizeGroup } from "@/lib/revenue.functions";
import { listHubMembers, sendHubRich, setHubMemberProfile, type HubMember } from "@/lib/community-hub.functions";
import { getGroupCategory, setGroupCategory, GROUP_CATEGORIES } from "@/lib/group-playbook.functions";
import { EmptyState, LoadingState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { MessageComposer, type ComposerPayload } from "@/components/message-composer";
import { GroupMoodStrip } from "@/components/group-mood-strip";
import { SupportMoodPanel, GroupInsightsPanel } from "@/components/insights-panels";
import { GroupPlaybookPanel } from "@/components/group-playbook-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export const Route = createFileRoute("/_authenticated/comunidade")({
  head: () => ({ meta: [{ title: "Comunidade — Azify Revenue" }, { name: "description", content: "Grupos do WhatsApp com conversa, humor, insights, playbook de suporte e membros." }] }),
  component: Community,
});

const CAT_LABEL: Record<string, string> = { suporte: "Suporte", interno: "Interno", vendas: "Vendas", gestores: "Gestores", externo: "Externo" };

function Community() {
  const tenant = useActiveTenant();
  const imp = useServerFn(importGroups);
  const act = useAction();
  const [view, setView] = useState<"grupos" | "membros">("grupos");
  const [tab, setTab] = useState("conversa");
  return (
    <Page>
      <PageHeading title="Comunidade" subtitle="Conversas e contexto no mesmo lugar. Acompanhe o que merece atenção."
        actions={<><Button variant="outline" onClick={() => act(imp({ data: { tenantId: tenant.id } }), (r) => `${r.found} grupos encontrados (ative o monitoramento dos que quiser)`)}><RefreshCw className="h-4 w-4" />Sincronizar grupos</Button>
          <Button onClick={() => { setView("grupos"); setTab("posts"); }}><CalendarDays className="h-4 w-4" />Agendar post</Button></>} />
      <div className="mb-4 flex gap-6 border-b">
        {(["grupos", "membros"] as const).map((t) => <button key={t} onClick={() => setView(t)} className={`-mb-px border-b-2 pb-3 text-[13px] ${view === t ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground"}`}>{t === "grupos" ? "Grupos" : "Membros"}</button>)}
      </div>
      {view === "grupos" ? <Groups tab={tab} setTab={setTab} /> : <Members />}
    </Page>
  );
}

function Groups({ tab, setTab }: { tab: string; setTab: (t: string) => void }) {
  const groups = useRows({ table: "community_groups", order: "name", asc: true });
  const [sel, setSel] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const rows = (groups.data?.rows ?? []).filter((x) => !term || x.name.toLowerCase().includes(term.toLowerCase()));
  const g = (groups.data?.rows ?? []).find((x) => x.id === sel) ?? (groups.data?.rows ?? []).find((x) => x.monitored);
  const monitored = (groups.data?.rows ?? []).filter((x) => x.monitored).length;
  return (
    <div className="grid min-h-[640px] overflow-hidden rounded-[14px] border bg-card lg:h-[calc(100vh-230px)] lg:grid-cols-[280px_minmax(0,1fr)_300px]">
      <aside className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-[14px] font-extrabold">Seus grupos</h2><Badge tone="blue">{groups.data?.rows.length ?? 0}</Badge></div>
          <label className="flex h-9 items-center gap-2 rounded-lg border bg-muted/40 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar grupo..." aria-label="Buscar grupo" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
        </div>
        <div className="max-h-72 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
          {!rows.length ? <p className="p-4 text-sm text-muted-foreground">Nenhum grupo. Use “Sincronizar grupos”.</p> : rows.map((x) => (
            <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-3 border-t px-4 py-3.5 text-left hover:bg-muted/40 ${g?.id === x.id ? "border-l-[3px] border-l-primary bg-accent/50" : ""}`}>
              <Initials name={x.name} className="h-9 w-9" />
              <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold">{x.name}</span><span className="block truncate text-[10px] text-muted-foreground">{x.monitored ? (x.tags?.length ? x.tags.join(", ") : "Monitorado") : "Monitoramento pausado"}</span></span>
            </button>))}
        </div>
        <p className="flex items-center gap-2 border-t px-4 py-3 text-[10px] text-muted-foreground"><i className="h-1.5 w-1.5 rounded-full bg-success" />{monitored} grupos monitorados</p>
      </aside>
      {g ? <GroupView key={g.id} g={g} tab={tab} setTab={setTab} /> : <div className="col-span-2 flex items-center justify-center p-10 text-sm text-muted-foreground">Selecione um grupo</div>}
    </div>
  );
}

function GroupView({ g, tab, setTab }: { g: Record<string, any>; tab: string; setTab: (t: string) => void }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const qc = useQueryClient();
  const getCat = useServerFn(getGroupCategory);
  const setCat = useServerFn(setGroupCategory);
  const cat = useQuery({ queryKey: ["gcat", g.chat_key], queryFn: () => getCat({ data: { groupId: g.chat_key } }) });
  const category = cat.data?.category ?? null;
  const [cfg, setCfg] = useState(false);
  return (
    <>
      <section className="flex min-h-[560px] min-w-0 flex-col border-b lg:min-h-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <Initials name={g.name} className="h-9 w-9" />
          <div className="min-w-0 flex-1"><p className="truncate font-display text-[14px] font-extrabold">{g.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{g.chat_key}{category ? ` · ${CAT_LABEL[category]}` : ""}</p></div>
          <Button variant="outline" size="icon" aria-label="Configurar grupo" aria-expanded={cfg} onClick={() => setCfg(!cfg)}><Settings2 className="h-4 w-4" /></Button>
        </div>
        {cfg && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-5 py-3">
            <label className="flex items-center gap-2 text-[11px]"><Switch checked={g.monitored} onCheckedChange={(v) => save("community_groups", { id: g.id, monitored: v }, v ? "Monitorando" : "Pausado (dados preservados)")} aria-label="Monitorar" />Monitorar</label>
            <NativeSelect value={category ?? ""} onChange={async (e) => { await setCat({ data: { groupId: g.chat_key, category: (e.target.value || null) as never } }); qc.invalidateQueries({ queryKey: ["gcat", g.chat_key] }); toast.success("Categoria salva"); }}>
              <option value="">Sem categoria</option>{GROUP_CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
            </NativeSelect>
            <Input className="h-8 w-40" defaultValue={(g.tags ?? []).join(", ")} placeholder="tags" onBlur={(e) => save("community_groups", { id: g.id, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} />
            <Input className="h-8 w-36" defaultValue={g.owner_name ?? ""} placeholder="responsável" onBlur={(e) => save("community_groups", { id: g.id, owner_name: e.target.value })} />
          </div>
        )}
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b px-5">
            <TabsList className="h-auto gap-4 bg-transparent p-0">
              {[["conversa", "Conversa"], ["posts", "Posts agendados"], ["humor", "Humor"], ...(category === "suporte" ? [["playbook", "Playbook IA"]] : [])].map(([v, l]) => (
                <TabsTrigger key={v} value={v} className="rounded-none border-b-2 border-transparent px-0 pb-3 pt-3 text-[11px] shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none">{l}</TabsTrigger>
              ))}
            </TabsList>
            <Badge tone={g.monitored ? "green" : "muted"}>{g.monitored ? "Monitoramento ativo" : "Monitoramento pausado"}</Badge>
          </div>
          <TabsContent value="conversa" className="mt-0 flex min-h-0 flex-1 flex-col"><Conversation g={g} tenantId={tenant.id} /></TabsContent>
          <TabsContent value="posts" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5"><Posts g={g} /></TabsContent>
          <TabsContent value="humor" className="mt-0 min-h-0 flex-1 space-y-3 overflow-y-auto p-5"><SupportMoodPanel groupId={g.chat_key} /><GroupInsightsPanel groupId={g.chat_key} /></TabsContent>
          {category === "suporte" && <TabsContent value="playbook" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5"><GroupPlaybookPanel groupId={g.chat_key} /></TabsContent>}
        </Tabs>
      </section>
      <InsightsRail g={g} onSchedule={() => setTab("posts")} />
    </>
  );
}

function Conversation({ g, tenantId }: { g: Record<string, any>; tenantId: string }) {
  const fn = useServerFn(groupInsights);
  const sched = useServerFn(scheduleGroupPost);
  const rich = useServerFn(sendHubRich);
  const { save } = useSave();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["ginsights", g.id, 7], queryFn: () => fn({ data: { tenantId, groupId: g.id, days: 7 } }), refetchInterval: 15000 });
  const msgs = q.data?.messages ?? [];

  async function submit(p: ComposerPayload) {
    setBusy(true);
    try {
      if (p.kind === "text") {
        const row: any = await save("community_posts", { group_id: g.id, body: p.text.trim() });
        const id = row?.id ?? row?.row?.id;
        if (!id) throw new Error("Não foi possível criar a mensagem");
        await sched({ data: { tenantId, postId: id, action: "aprovar" } });
        await sched({ data: { tenantId, postId: id, action: "agendar" } });
        toast.success("Na fila de envio — chega ao grupo em até 1 minuto");
      } else {
        const payload = p.kind === "poll" ? { kind: "poll" as const, question: p.poll!.question, options: p.poll!.options }
          : p.kind === "buttons" ? { kind: "buttons" as const, text: p.text, buttons: p.buttons! }
          : p.kind === "link" ? { kind: "link" as const, text: p.text, linkUrl: p.link!.linkUrl, title: p.link?.title, description: p.link?.description, image: p.link?.image }
          : p.kind === "image" ? { kind: "image" as const, text: p.text, mediaUrl: p.mediaUrl! }
          : { kind: "document" as const, mediaUrl: p.mediaUrl!, fileName: p.mediaFilename ?? "arquivo.pdf" };
        await rich({ data: { tenantId, chatKey: g.chat_key, payload } });
        toast.success("Enviado ao grupo");
      }
      setText("");
      setTimeout(() => qc.invalidateQueries({ queryKey: ["ginsights", g.id] }), 4000);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="px-3 pt-2"><GroupMoodStrip groupId={g.chat_key} onUseReply={setText} /></div>
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-3">
        <div className="space-y-2">
          {q.isLoading ? <LoadingState /> : !msgs.length ? <p className="text-sm text-muted-foreground">Sem mensagens nos últimos 7 dias (histórico anterior à conexão não é garantido).</p> : msgs.map((m) => (
            <div key={m.id} id={`m-${m.id}`} className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${m.from_me ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"}`}>
              {!m.from_me && <p className="text-xs font-semibold">{m.sender_name ?? m.sender_phone ?? m.sender_lid}</p>}<p className="whitespace-pre-wrap break-words">{m.body}</p><p className="text-[10px] opacity-70">{fmtDT(m.sent_at)}</p>
            </div>))}
        </div>
      </div>
      <div className="max-h-[55%] shrink-0 overflow-y-auto border-t p-3">
        <MessageComposer placeholder="Escrever para o grupo…" value={text} onValueChange={setText} onSubmit={submit} busy={busy} allowPoll allowButtons allowLink allowDocument />
      </div>
    </>
  );
}

function InsightsRail({ g, onSchedule }: { g: Record<string, any>; onSchedule: () => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(groupInsights);
  const sum = useServerFn(summarizeGroup);
  const act = useAction();
  const q = useQuery({ queryKey: ["ginsights", g.id, 30], queryFn: () => fn({ data: { tenantId: tenant.id, groupId: g.id, days: 30 } }) });
  const d = q.data;
  const themes = ((d?.insights as { themes?: { theme: string; sentiment: string }[] })?.themes ?? []);
  const neg = themes.filter((t) => t.sentiment === "negativo").length, pos = themes.filter((t) => t.sentiment === "positivo").length;
  const mood = !themes.length ? "Sem leitura" : neg > pos ? "Atenção" : pos > neg ? "Positivo" : "Neutro";
  const open = d?.openQuestions ?? [];
  return (
    <aside className="min-h-0 overflow-y-auto">
      <div className="flex items-start gap-3 border-b p-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary"><BarChart3 className="h-4 w-4" /></span>
        <div><h2 className="font-display text-[14px] font-extrabold">Insights do grupo</h2>
          <Button variant="outline" size="sm" className="mt-2" asChild><Link to="/suporte"><Ticket className="h-4 w-4" />Criar ticket</Link></Button>
          <p className="mt-2 text-[10px] text-muted-foreground">Contexto para agir melhor</p></div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 border-b p-5">
        <div className="rounded-[10px] border bg-muted/30 p-3"><p className="font-display text-[22px] font-extrabold">{d?.total ?? "—"}</p><p className="text-[9px] text-muted-foreground">Mensagens · 30d</p></div>
        <div className="rounded-[10px] border bg-muted/30 p-3"><p className="font-display text-[22px] font-extrabold text-warning">{open.length}</p><p className="text-[9px] text-muted-foreground">Para revisar</p></div>
      </div>
      <div className="border-b p-5">
        <div className="mb-2 flex items-center justify-between"><p className="text-[12px] font-semibold">Resumo</p><Badge tone={mood === "Atenção" ? "red" : mood === "Positivo" ? "green" : "muted"}>{mood}</Badge></div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{d?.summary ?? "Ainda sem resumo. Atualize para a IA ler as mensagens recentes."}</p>
        <div className="mt-2 flex items-center justify-between text-[9px] text-muted-foreground"><span>Atualizado: {fmtDT(d?.summaryAt)}</span>
          <button className="font-semibold text-primary" onClick={() => act(sum({ data: { tenantId: tenant.id, groupId: g.id } }), (r) => (r.unchanged ? "Sem mensagens novas" : "Resumo atualizado"))}>Atualizar</button></div>
      </div>
      <div className="border-b p-5">
        <p className="mb-2 text-[12px] font-semibold">Tópicos em destaque</p>
        {!themes.length ? <p className="text-[11px] text-muted-foreground">Sem tópicos ainda.</p> : <ul className="divide-y">{themes.slice(0, 5).map((t) => <li key={t.theme} className="flex items-center gap-2 py-2.5 text-[11px] text-muted-foreground"><i className={`h-1.5 w-1.5 rounded-full ${t.sentiment === "negativo" ? "bg-destructive" : t.sentiment === "positivo" ? "bg-success" : "bg-primary"}`} />{t.theme}</li>)}</ul>}
      </div>
      <div className="border-b p-5">
        <div className="mb-2 flex items-center justify-between"><p className="text-[12px] font-semibold">Pendências</p><Badge tone="orange">{open.length}</Badge></div>
        {!open.length ? <p className="text-[11px] text-muted-foreground">Nenhuma pergunta sem resposta.</p> : (
          <ul className="space-y-2">{open.slice(0, 5).map((o) => <li key={o.id}><button className="text-left text-[11px] text-muted-foreground hover:text-foreground" onClick={() => document.getElementById(`m-${o.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })}><span className="font-semibold text-foreground">{o.who}:</span> {o.body}</button></li>)}</ul>
        )}
        <p className="mt-3 text-[10px] text-muted-foreground">Revise os relatos, atribua uma resposta e confirme a resolução.</p>
      </div>
      <div className="p-5">
        <p className="mb-3 text-[12px] font-semibold">Próximos passos</p>
        <ul className="space-y-2.5 text-[11px] text-muted-foreground">
          <li className="flex gap-2"><UsersRound className="h-4 w-4 shrink-0" />{g.owner_name ? `Responsável: ${g.owner_name}.` : "Defina um responsável pelo acompanhamento."}</li>
          <li className="flex gap-2"><CalendarDays className="h-4 w-4 shrink-0" />Preparar conteúdo relevante para a próxima conversa.</li>
        </ul>
        <Button variant="outline" className="mt-4 w-full" onClick={onSchedule}><Plus className="h-4 w-4" />Agendar um post</Button>
        <p className="mt-4 text-[9px] text-muted-foreground">Sentimento é um sinal incerto. Insights não substituem a revisão da equipe.</p>
      </div>
    </aside>
  );
}

function Posts({ g }: { g: Record<string, any> }) {
  const tenant = useActiveTenant();
  const sched = useServerFn(scheduleGroupPost);
  const act = useAction();
  const { save } = useSave();
  const posts = useRows({ table: "community_posts", eq: { group_id: g.id }, order: "created_at" });
  const [post, setPost] = useState("");
  const [when, setWhen] = useState("");
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Posts agendados passam por rascunho → aprovação → agendamento e saem mesmo com o navegador fechado.</p>
      <MessageComposer compact placeholder="Novo post agendado…" value={post} onValueChange={setPost} sendLabel="Salvar rascunho" onSubmit={async (p) => { if (!p.text.trim()) return; await save("community_posts", { group_id: g.id, body: p.text.trim() }, "Rascunho criado"); setPost(""); }} />
      <ul className="space-y-2 text-sm">{(posts.data?.rows ?? []).map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2"><Pill>{p.status}</Pill><span className="flex-1 truncate">{p.body}</span>{p.scheduled_at && <span className="text-xs text-muted-foreground">{fmtDT(p.scheduled_at)}</span>}
          {p.status === "rascunho" && <Button size="sm" variant="outline" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "aprovar" } }), "Aprovado")}>Aprovar</Button>}
          {p.status === "aprovado" && <><Input type="datetime-local" className="h-8 w-48" value={when} onChange={(e) => setWhen(e.target.value)} /><Button size="sm" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "agendar", scheduledAt: when ? new Date(when).toISOString() : undefined } }), "Agendado")}>Agendar</Button></>}
          {!["enviado", "cancelado"].includes(p.status) && <Button size="sm" variant="ghost" onClick={() => act(sched({ data: { tenantId: tenant.id, postId: p.id, action: "cancelar" } }), "Cancelado")}>Cancelar</Button>}</li>))}</ul>
    </div>
  );
}

function Members() {
  const tenant = useActiveTenant();
  const list = useServerFn(listHubMembers);
  const setProf = useServerFn(setHubMemberProfile);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["hub-members", tenant.id], queryFn: () => list({ data: { tenantId: tenant.id } }) });
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [sort, setSort] = useState<"nome" | "grupos" | "aniversario" | "sem-nome">("nome");
  const groups = useMemo(() => { const m = new Map<string, string>(); (q.data ?? []).forEach((x) => x.groups.forEach((g) => m.set(g.chat_key, g.name))); return [...m]; }, [q.data]);
  const rows = useMemo(() => {
    let r = (q.data ?? []).filter((m) => (!search || m.name.toLowerCase().includes(search.toLowerCase()) || m.phone.includes(search.replace(/\D/g, "") || "§")) && (!group || m.groups.some((g) => g.chat_key === group)));
    const bd = (m: HubMember) => (m.birthday ? m.birthday.slice(5) : "99");
    r = [...r].sort((a, b) => sort === "grupos" ? b.groups.length - a.groups.length : sort === "aniversario" ? bd(a).localeCompare(bd(b)) : sort === "sem-nome" ? Number(a.strong) - Number(b.strong) : a.name.localeCompare(b.name, "pt-BR"));
    return r;
  }, [q.data, search, group, sort]);
  async function saveBirthday(m: HubMember, v: string) {
    try { await setProf({ data: { tenantId: tenant.id, phone: m.phone, birthday: v || null } }); toast.success("Aniversário salvo — parabéns automático às 8h nos grupos dele"); qc.invalidateQueries({ queryKey: ["hub-members"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  if (q.isLoading) return <LoadingState />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input className="h-9 w-64" placeholder="Buscar nome ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <NativeSelect value={group} onChange={(e) => setGroup(e.target.value)}><option value="">Todos os grupos</option>{groups.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</NativeSelect>
        <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as never)}><option value="nome">Ordenar: nome</option><option value="grupos">Ordenar: nº de grupos</option><option value="aniversario">Ordenar: aniversário</option><option value="sem-nome">Ordenar: sem nome primeiro</option></NativeSelect>
        <span className="ml-auto self-center text-sm text-muted-foreground">{rows.length} membros</span>
      </div>
      {!rows.length ? <EmptyState title="Nenhum membro">Sincronize os grupos para listar participantes.</EmptyState> : (
        <Card className="p-0"><table className="w-full text-sm"><thead className="border-b text-left text-xs text-muted-foreground"><tr><th className="p-2">Membro</th><th className="p-2">Grupos</th><th className="p-2">Aniversário</th></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.phone} className="border-b last:border-0">
              <td className="p-2"><div className="flex items-center gap-2"><Avatar className="h-8 w-8">{m.avatar_url && <AvatarImage src={m.avatar_url} />}<AvatarFallback>{m.name.slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                <div><p className="font-medium">{m.name} {m.is_birthday_today && "🎂"} {!m.strong && <span className="text-[10px] text-muted-foreground">(sem nome do WhatsApp)</span>}</p><p className="text-xs text-muted-foreground">+{m.phone}</p></div></div></td>
              <td className="p-2"><div className="flex flex-wrap gap-1">{m.groups.map((g) => <Pill key={g.chat_key} tone={g.is_admin ? "ok" : "muted"}>{g.name}</Pill>)}</div></td>
              <td className="p-2"><Input type="date" className="h-8 w-40" defaultValue={m.birthday ?? ""} onBlur={(e) => e.target.value !== (m.birthday ?? "") && saveBirthday(m, e.target.value)} /></td>
            </tr>))}</tbody></table></Card>)}
    </div>
  );
}

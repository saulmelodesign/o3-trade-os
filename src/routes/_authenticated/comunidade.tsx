import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { groupInsights, importGroups, scheduleGroupPost, summarizeGroup } from "@/lib/revenue.functions";
import { listHubMembers, sendHubRich, setHubMemberProfile, type HubMember } from "@/lib/community-hub.functions";
import { getGroupCategory, setGroupCategory, GROUP_CATEGORIES } from "@/lib/group-playbook.functions";
import { EmptyState, LoadingState, PageTitle } from "@/components/revenue/states";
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
  return (
    <div className="flex h-screen flex-col p-4">
      <PageTitle title="Comunidade" subtitle="Grupos monitorados, humor, insights, playbook de suporte e membros." actions={<Button size="sm" variant="outline" onClick={() => act(imp({ data: { tenantId: tenant.id } }), (r) => `${r.found} grupos encontrados (ative o monitoramento dos que quiser)`)}>Buscar grupos</Button>} />
      <Tabs defaultValue="grupos" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="w-fit"><TabsTrigger value="grupos">Grupos</TabsTrigger><TabsTrigger value="membros">Membros</TabsTrigger></TabsList>
        <TabsContent value="grupos" className="min-h-0 flex-1"><Groups /></TabsContent>
        <TabsContent value="membros" className="min-h-0 flex-1 overflow-y-auto"><Members /></TabsContent>
      </Tabs>
    </div>
  );
}

function Groups() {
  const groups = useRows({ table: "community_groups", order: "name", asc: true });
  const { save } = useSave();
  const [sel, setSel] = useState<string | null>(null);
  const g = groups.data?.rows.find((x) => x.id === sel);
  return (
    <div className="grid h-full min-h-0 gap-3 lg:grid-cols-[240px_1fr]">
      <Card className="min-h-0 overflow-y-auto p-2">
        {!groups.data?.rows.length ? <EmptyState title="Nenhum grupo">Use “Buscar grupos”.</EmptyState> : groups.data.rows.map((x) => (
          <div key={x.id} className={`mb-1 flex items-center justify-between gap-2 rounded-lg p-2 text-sm hover:bg-muted ${sel === x.id ? "bg-muted" : ""}`}>
            <button className="flex-1 truncate text-left" onClick={() => setSel(x.id)}>{x.name}{x.tags?.length ? <span className="block text-xs text-muted-foreground">{x.tags.join(", ")}</span> : null}</button>
            <Switch checked={x.monitored} onCheckedChange={(v) => save("community_groups", { id: x.id, monitored: v }, v ? "Monitorando" : "Pausado (dados preservados)")} aria-label="Monitorar" />
          </div>))}
      </Card>
      {g ? <GroupView key={g.id} g={g} /> : <Card className="flex items-center justify-center text-sm text-muted-foreground">Selecione um grupo</Card>}
    </div>
  );
}

function GroupView({ g }: { g: Record<string, any> }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const qc = useQueryClient();
  const getCat = useServerFn(getGroupCategory);
  const setCat = useServerFn(setGroupCategory);
  const cat = useQuery({ queryKey: ["gcat", g.chat_key], queryFn: () => getCat({ data: { groupId: g.chat_key } }) });
  const category = cat.data?.category ?? null;
  return (
    <Card className="flex min-h-0 flex-col p-0">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="mr-auto"><p className="font-semibold">{g.name}</p><p className="font-mono text-[11px] text-muted-foreground">{g.chat_key}</p></div>
        <NativeSelect value={category ?? ""} onChange={async (e) => { await setCat({ data: { groupId: g.chat_key, category: (e.target.value || null) as never } }); qc.invalidateQueries({ queryKey: ["gcat", g.chat_key] }); toast.success("Categoria salva"); }}>
          <option value="">Sem categoria</option>{GROUP_CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
        </NativeSelect>
        <Input className="h-8 w-40" defaultValue={(g.tags ?? []).join(", ")} placeholder="tags" onBlur={(e) => save("community_groups", { id: g.id, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} />
        <Input className="h-8 w-36" defaultValue={g.owner_name ?? ""} placeholder="responsável" onBlur={(e) => save("community_groups", { id: g.id, owner_name: e.target.value })} />
      </div>
      <Tabs defaultValue="conversa" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-3 mt-2 w-fit">
          <TabsTrigger value="conversa">Conversa</TabsTrigger><TabsTrigger value="humor">Humor</TabsTrigger><TabsTrigger value="insights">Insights</TabsTrigger>
          {category === "suporte" && <TabsTrigger value="playbook">Playbook IA</TabsTrigger>}<TabsTrigger value="posts">Posts</TabsTrigger>
        </TabsList>
        <TabsContent value="conversa" className="flex min-h-0 flex-1 flex-col"><Conversation g={g} tenantId={tenant.id} /></TabsContent>
        <TabsContent value="humor" className="min-h-0 flex-1 overflow-y-auto p-3"><SupportMoodPanel groupId={g.chat_key} /></TabsContent>
        <TabsContent value="insights" className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3"><RevenueInsights g={g} /><GroupInsightsPanel groupId={g.chat_key} /></TabsContent>
        {category === "suporte" && <TabsContent value="playbook" className="min-h-0 flex-1 overflow-y-auto p-3"><GroupPlaybookPanel groupId={g.chat_key} /></TabsContent>}
        <TabsContent value="posts" className="min-h-0 flex-1 overflow-y-auto p-3"><Posts g={g} /></TabsContent>
      </Tabs>
    </Card>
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
      <div className="border-t p-3">
        <MessageComposer placeholder="Escrever para o grupo…" value={text} onValueChange={setText} onSubmit={submit} busy={busy} allowPoll allowButtons allowLink allowDocument />
      </div>
    </>
  );
}

function RevenueInsights({ g }: { g: Record<string, any> }) {
  const tenant = useActiveTenant();
  const [days, setDays] = useState(7);
  const fn = useServerFn(groupInsights);
  const sum = useServerFn(summarizeGroup);
  const act = useAction();
  const q = useQuery({ queryKey: ["ginsights", g.id, days], queryFn: () => fn({ data: { tenantId: tenant.id, groupId: g.id, days } }) });
  const d = q.data;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Card title="Resumo do período" actions={<NativeSelect value={days} onChange={(e) => setDays(+e.target.value)}><option value={1}>24h</option><option value={7}>7 dias</option><option value={30}>30 dias</option></NativeSelect>}>
        <div className="grid grid-cols-2 gap-2"><Stat label="Mensagens" value={d?.total ?? "—"} /><Stat label="Participantes ativos" value={d?.participants ?? "—"} /></div>
        <p className="mt-3 text-xs font-semibold">Mais ativos</p><ul className="text-sm">{(d?.top ?? []).map((t) => <li key={t.name} className="flex justify-between"><span>{t.name}</span><span>{t.count}</span></li>)}</ul>
        <p className="mt-3 text-xs font-semibold">Perguntas em aberto</p><ul className="space-y-1 text-sm">{(d?.openQuestions ?? []).map((o) => <li key={o.id}>{o.who}: {o.body}</li>)}</ul>
      </Card>
      <Card title="Resumo e temas (IA)" actions={<Button size="sm" variant="outline" onClick={() => act(sum({ data: { tenantId: tenant.id, groupId: g.id } }), (r) => (r.unchanged ? "Sem mensagens novas" : "Resumo atualizado"))}>Atualizar</Button>}>
        <p className="text-sm">{d?.summary ?? "Ainda sem resumo."}</p>
        <ul className="mt-2 space-y-1 text-sm">{((d?.insights as { themes?: { theme: string; sentiment: string }[] })?.themes ?? []).map((t) => <li key={t.theme}><Pill tone={t.sentiment === "negativo" ? "danger" : t.sentiment === "positivo" ? "ok" : "muted"}>{t.sentiment}</Pill> {t.theme}</li>)}</ul>
        <p className="mt-2 text-xs text-muted-foreground">Atualizado: {fmtDT(d?.summaryAt)} · sentimento é sinal incerto.</p>
      </Card>
    </div>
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

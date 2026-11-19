import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, LifeBuoy, Mail, Search, Tag } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { updateTicket } from "@/lib/revenue.functions";
import { listGroupCategories, setGroupCategory } from "@/lib/group-playbook.functions";
import { Badge, Initials, Page, PageHeading, Section, StatGrid } from "@/components/revenue/page";
import { EmptyState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, fmtDT } from "@/components/revenue/kit";
import { GroupConversation, InsightsRail } from "@/components/revenue/group-panels";
import { SupportMoodPanel } from "@/components/insights-panels";
import { GroupPlaybookPanel } from "@/components/group-playbook-panel";
import { TicketPanel, TicketFromGroup } from "@/components/revenue/ticket-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const META = { title: "Suporte — Azify Revenue", description: "Grupos de suporte, tickets, relatórios e playbook de problemas em um só lugar." };
export const Route = createFileRoute("/_authenticated/suporte")({
  head: () => ({ meta: [{ title: META.title }, { name: "description", content: META.description }, { property: "og:title", content: META.title }, { property: "og:description", content: META.description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Support,
});
const SLA_H: Record<string, number> = { urgente: 4, alta: 8, media: 24, baixa: 72 };
type Tab = "grupos" | "tickets" | "relatorios" | "playbook";
type G = Record<string, any>;

function useSupportGroups() {
  const all = useRows({ table: "community_groups", order: "name", asc: true });
  const catsFn = useServerFn(listGroupCategories);
  const cats = useQuery({ queryKey: ["gcats"], queryFn: () => catsFn(), staleTime: 60_000 });
  const rows = (all.data?.rows ?? []) as G[];
  return { all: rows, support: rows.filter((g) => cats.data?.[g.chat_key] === "suporte"), loading: all.isLoading || cats.isLoading };
}

function Support() {
  const [tab, setTab] = useState<Tab>("grupos");
  const [classify, setClassify] = useState(false);
  const groups = useSupportGroups();
  const tickets = useRows({ table: "tickets", select: "*,contact:contacts(id,name),links:ticket_links(kind,ref)", order: "created_at", limit: 300 });
  const list = (tickets.data?.rows ?? []) as G[];
  return (
    <Page>
      <PageHeading title="Suporte" subtitle="Grupos, tickets e aprendizados de atendimento no mesmo lugar."
        actions={<>
          <Button variant="outline" onClick={() => setClassify(!classify)}><Tag className="h-4 w-4" />Classificar grupo</Button>
          <Button variant="outline" asChild><Link to="/assistente" search={{} as never}><Bot className="h-4 w-4" />Automação da Gabi</Link></Button>
          <Button asChild><Link to="/email"><Mail className="h-4 w-4" />Comunicado urgente</Link></Button>
        </>} />
      {classify && <ClassifyCard all={groups.all} onDone={() => setClassify(false)} />}
      <nav className="mb-4 flex gap-6 border-b" aria-label="Áreas de suporte">
        {([["grupos", "Grupos"], ["tickets", "Tickets"], ["relatorios", "Relatórios"], ["playbook", "Playbook de problemas"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={`-mb-px border-b-2 pb-3 text-[13px] ${tab === k ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground"}`}>{l}</button>))}
      </nav>
      {tab === "grupos" && <Groups groups={groups.support} loading={groups.loading} tickets={list} onClassify={() => setClassify(true)} />}
      {tab === "tickets" && <Tickets list={list} />}
      {tab === "relatorios" && <Reports list={list} groups={groups.support.length} />}
      {tab === "playbook" && <Playbook groups={groups.support} />}
    </Page>
  );
}

function ClassifyCard({ all, onDone }: { all: G[]; onDone: () => void }) {
  const setCat = useServerFn(setGroupCategory);
  const qc = useQueryClient();
  const [id, setId] = useState("");
  return (
    <Card title="Classificar grupo como Suporte">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect value={id} onChange={(e) => setId(e.target.value)}><option value="">Escolha um grupo…</option>{all.map((g) => <option key={g.id} value={g.chat_key}>{g.name}</option>)}</NativeSelect>
        <Button size="sm" disabled={!id} onClick={async () => { const r = await setCat({ data: { groupId: id, category: "suporte" } }); if (!r.ok) return toast.error(r.error); qc.invalidateQueries({ queryKey: ["gcats"] }); toast.success("Grupo movido para Suporte"); onDone(); }}>Marcar como suporte</Button>
        <span className="text-xs text-muted-foreground">O grupo sai da Comunidade e passa a ter playbook automático.</span>
      </div>
    </Card>
  );
}

function Groups({ groups, loading, tickets, onClassify }: { groups: G[]; loading: boolean; tickets: G[]; onClassify: () => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const setCat = useServerFn(setGroupCategory);
  const qc = useQueryClient();
  const g = groups.find((x) => x.id === sel) ?? groups[0];
  const rows = groups.filter((x) => !term || x.name.toLowerCase().includes(term.toLowerCase()));
  const openFor = (gid: string) => tickets.filter((t) => (t.links ?? []).some((l: G) => l.kind === "whatsapp_group" && l.ref === gid) && t.status !== "resolvido").length;
  const openAll = tickets.filter((t) => t.status !== "resolvido").length;
  if (!loading && !groups.length) return <EmptyState title="Nenhum grupo de suporte"><p className="text-sm text-muted-foreground">Use “Classificar grupo” para trazer um grupo da Comunidade para cá.</p><Button size="sm" onClick={onClassify}>Classificar grupo</Button></EmptyState>;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[14px] border bg-card px-5 py-3 text-[12px] text-muted-foreground">
        <span className="flex items-center gap-2"><Badge tone="blue">Suporte</Badge>{groups.length} grupos</span>
        <span><strong className="text-foreground">{openAll}</strong> tickets em aberto</span>
        {g && <span><strong className="text-foreground">{openFor(g.id)}</strong> tickets deste grupo</span>}
        <span>Automação: Gabi aprende e sugere respostas para revisão</span>
      </div>
      <div className="grid min-h-[640px] overflow-hidden rounded-[14px] border bg-card lg:h-[calc(100vh-290px)] lg:grid-cols-[280px_minmax(0,1fr)_300px]">
        <aside className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-[14px] font-extrabold">Grupos de suporte</h2><Badge tone="blue">{groups.length}</Badge></div>
            <label className="flex h-9 items-center gap-2 rounded-lg border bg-muted/40 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar grupo..." aria-label="Buscar grupo" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
          </div>
          <div className="max-h-72 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
            {rows.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-3 border-t px-4 py-3.5 text-left hover:bg-muted/40 ${g?.id === x.id ? "border-l-[3px] border-l-primary bg-accent/50" : ""}`}>
                <Initials name={x.name} className="h-9 w-9" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold">{x.name}</span><span className="block truncate text-[10px] text-muted-foreground">{openFor(x.id)} tickets abertos{x.monitored ? "" : " · pausado"}</span></span>
              </button>))}
          </div>
        </aside>
        {g ? (
          <>
            <section className="flex min-h-[560px] min-w-0 flex-col border-b lg:min-h-0 lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-3 border-b px-5 py-4">
                <Initials name={g.name} className="h-9 w-9" />
                <div className="min-w-0 flex-1"><p className="truncate font-display text-[14px] font-extrabold">{g.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{g.chat_key} · Suporte</p></div>
                <Button variant="ghost" size="sm" onClick={async () => { await setCat({ data: { groupId: g.chat_key, category: null } }); qc.invalidateQueries({ queryKey: ["gcats"] }); toast.success("Grupo voltou para a Comunidade"); }}>Devolver à Comunidade</Button>
              </div>
              <GroupConversation key={g.id} g={g} tenantId={g.tenant_id} />
            </section>
            <InsightsRail key={`r-${g.id}`} g={g} support />
          </>
        ) : <div className="col-span-2 flex items-center justify-center p-10 text-sm text-muted-foreground">Selecione um grupo</div>}
      </div>
      {g && <div className="mt-4"><SupportMoodPanel groupId={g.chat_key} /></div>}
    </>
  );
}

function Tickets({ list }: { list: G[] }) {
  const tenant = useActiveTenant();
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const { save } = useSave();
  const upd = useServerFn(updateTicket);
  const act = useAction();
  const [f, setF] = useState({ contact_id: "", subject: "", priority: "media" });
  const [res, setRes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <Card title="Novo ticket">
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!f.contact_id || !f.subject) return; await save("tickets", { ...f, sla_due_at: new Date(Date.now() + SLA_H[f.priority] * 3600000).toISOString() }, "Ticket aberto"); setF({ contact_id: "", subject: "", priority: "media" }); }}>
          <NativeSelect value={f.contact_id} onChange={(e) => setF({ ...f, contact_id: e.target.value })}><option value="">Contato…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
          <Input className="w-72" placeholder="Assunto" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          <NativeSelect value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{Object.keys(SLA_H).map((p) => <option key={p} value={p}>{p} (SLA {SLA_H[p]}h)</option>)}</NativeSelect>
          <Button type="submit" size="sm">Abrir</Button>
        </form>
      </Card>
      <TicketFromGroup contacts={(contacts.data?.rows ?? []) as { id: string; name: string }[]} />
      {!list.length ? <EmptyState title="Nenhum ticket" /> : list.map((t) => (
        <article key={t.id} className="rounded-[14px] border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span><span className="font-semibold">{t.subject}</span> · {t.contact?.id ? <Link to="/crm/leads/$id" params={{ id: t.contact.id }} className="text-primary hover:underline">{t.contact?.name}</Link> : "sem contato"}</span>
            <span className="flex gap-1"><Pill tone={t.priority === "urgente" ? "danger" : "muted"}>{t.priority}</Pill><Pill tone={t.status === "resolvido" ? "ok" : "primary"}>{t.status}</Pill>{t.reopen_count > 0 && <Pill>reaberto {t.reopen_count}x</Pill>}</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Aberto {fmtDT(t.created_at)} · SLA {fmtDT(t.sla_due_at)} · 1ª resposta {fmtDT(t.first_response_at)} · resolvido {fmtDT(t.resolved_at)} {t.resolution && `· ${t.resolution}`}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {t.status !== "resolvido" ? <>
              <Button size="sm" variant="outline" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "responder" } }), "Em andamento")}>Registrar resposta</Button>
              <Button size="sm" variant="ghost" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "aguardar" } }), "Aguardando cliente")}>Aguardando cliente</Button>
              <Input className="h-8 w-56" placeholder="Resolução" value={res[t.id] ?? ""} onChange={(e) => setRes({ ...res, [t.id]: e.target.value })} />
              <Button size="sm" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "resolver", resolution: res[t.id] } }), "Resolvido")}>Resolver</Button>
            </> : <Button size="sm" variant="outline" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "reabrir" } }), "Reaberto")}>Reabrir</Button>}
            <Button size="sm" variant={open === t.id ? "default" : "outline"} onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? "Fechar" : "Abrir atendimento"}</Button>
            {t.status === "resolvido" && <NativeSelect value={t.csat ?? ""} onChange={(e) => save("tickets", { id: t.id, csat: +e.target.value || null }, "Satisfação registrada")}><option value="">Satisfação…</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</NativeSelect>}
          </div>
          {open === t.id && <div className="mt-3"><TicketPanel ticketId={t.id} /></div>}
        </article>))}
    </div>
  );
}

function Reports({ list, groups }: { list: G[]; groups: number }) {
  const avg = (arr: number[]) => (arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length / 3600000).toFixed(1) + "h" : "—");
  const frt = list.filter((t) => t.first_response_at).map((t) => +new Date(t.first_response_at) - +new Date(t.created_at));
  const rt = list.filter((t) => t.resolved_at).map((t) => +new Date(t.resolved_at) - +new Date(t.created_at));
  const top = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of list) { const k = String(t.subject ?? "").trim().toLowerCase(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [list]);
  const csat = list.filter((t) => t.csat).map((t) => +t.csat);
  return (
    <div className="space-y-4">
      <StatGrid items={[
        { label: "Tickets abertos", value: list.filter((t) => t.status !== "resolvido").length, icon: LifeBuoy },
        { label: "SLA vencido", value: list.filter((t) => t.status !== "resolvido" && t.sla_due_at && new Date(t.sla_due_at) < new Date()).length, icon: LifeBuoy },
        { label: "1ª resposta (média)", value: avg(frt), icon: LifeBuoy },
        { label: "Resolução (média)", value: avg(rt), icon: LifeBuoy },
      ]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Principais problemas">
          {!top.length ? <p className="text-sm text-muted-foreground">Sem relatos ainda.</p> : <ul className="divide-y text-sm">{top.map(([k, n]) => <li key={k} className="flex justify-between py-2"><span className="capitalize">{k}</span><strong>{n}</strong></li>)}</ul>}
        </Section>
        <Section title="Atendimento">
          <ul className="divide-y text-sm">
            <li className="flex justify-between py-2"><span>Grupos de suporte</span><strong>{groups}</strong></li>
            <li className="flex justify-between py-2"><span>Tickets resolvidos</span><strong>{list.filter((t) => t.status === "resolvido").length}</strong></li>
            <li className="flex justify-between py-2"><span>Reabertos</span><strong>{list.filter((t) => t.reopen_count > 0).length}</strong></li>
            <li className="flex justify-between py-2"><span>Satisfação média</span><strong>{csat.length ? (csat.reduce((a, b) => a + b, 0) / csat.length).toFixed(1) : "—"}</strong></li>
          </ul>
        </Section>
      </div>
    </div>
  );
}

function Playbook({ groups }: { groups: G[] }) {
  const [id, setId] = useState<string>("");
  const g = groups.find((x) => x.chat_key === id) ?? groups[0];
  if (!g) return <EmptyState title="Nenhum grupo de suporte"><p className="text-sm text-muted-foreground">O playbook é aprendido a partir dos grupos de suporte.</p></EmptyState>;
  return (
    <div className="space-y-3">
      <NativeSelect value={g.chat_key} onChange={(e) => setId(e.target.value)}>{groups.map((x) => <option key={x.id} value={x.chat_key}>{x.name}</option>)}</NativeSelect>
      <GroupPlaybookPanel key={g.chat_key} groupId={g.chat_key} />
    </div>
  );
}

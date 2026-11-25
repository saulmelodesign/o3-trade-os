import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, Mail, RefreshCw, Search, Tag } from "lucide-react";
import { getGeneralPlaybook } from "@/lib/support.functions";
import {supportGroupActivity} from '@/lib/native-group-support.functions';
import { SupportInsightsPanel } from "@/components/revenue/support-overview";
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

const META = { title: "Suporte — Azify Revenue", description: "Grupos de suporte, insights e playbook de problemas em um só lugar." };
export const Route = createFileRoute("/_authenticated/suporte")({
  head: () => ({ meta: [{ title: META.title }, { name: "description", content: META.description }, { property: "og:title", content: META.title }, { property: "og:description", content: META.description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Support,
});
const SLA_H: Record<string, number> = { urgente: 4, alta: 8, media: 24, baixa: 72 };
type Tab = "grupos" | "relatorios" | "playbook";
type G = Record<string, any>;

function useSupportGroups() {
  const tenant=useActiveTenant();
  const activity=useServerFn(supportGroupActivity);
  const all=useQuery({queryKey:['support-group-activity',tenant.id],queryFn:()=>activity({data:{tenantId:tenant.id}}),refetchInterval:30000,refetchOnWindowFocus:true});
  const catsFn = useServerFn(listGroupCategories);
  const cats = useQuery({ queryKey: ["gcats"], queryFn: () => catsFn(), staleTime: 60_000 });
  const rows = (all.data ?? []) as G[];
  return { all: rows, support: rows.filter((g) => cats.data?.[g.chat_key] === "suporte"), loading: all.isLoading || cats.isLoading,error:all.error??cats.error };
}

function Support() {
  const [tab, setTab] = useState<Tab>("grupos");
  const [classify, setClassify] = useState(false);
  const groups = useSupportGroups();
  return (
    <Page>
      <PageHeading title="Suporte" subtitle="Grupos, insights e aprendizados de atendimento no mesmo lugar."
        actions={<>
          <Button variant="outline" onClick={() => setClassify(!classify)}><Tag className="h-4 w-4" />Classificar grupo</Button>
          <Button variant="outline" asChild><Link to="/assistente" search={{} as never}><Bot className="h-4 w-4" />Automação da Gabi</Link></Button>
          <Button asChild><Link to="/email"><Mail className="h-4 w-4" />Comunicado urgente</Link></Button>
        </>} />
      {classify && <ClassifyCard all={groups.all} onDone={() => setClassify(false)} />}
      <nav className="mb-4 flex gap-6 border-b" aria-label="Áreas de suporte">
        {([["grupos", "Grupos"], ["relatorios", "Relatórios"], ["playbook", "Playbook de problemas"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined} className={`-mb-px border-b-2 pb-3 text-[13px] ${tab === k ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground"}`}>{l}</button>))}
      </nav>
      {groups.error&&<p role="alert" className="mb-3 text-sm text-destructive">Não foi possível carregar os grupos. Tente novamente.</p>}
      {tab === "grupos" && !groups.error&&<Groups groups={groups.support} loading={groups.loading} onClassify={() => setClassify(true)} />}
      {tab === "relatorios" && <SupportInsightsPanel />}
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

function Groups({ groups, loading, onClassify }: { groups: G[]; loading: boolean; onClassify: () => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const setCat = useServerFn(setGroupCategory);
  const qc = useQueryClient();
  const g = groups.find((x) => x.id === sel) ?? groups[0];
  const rows = groups.filter((x) => !term || x.name.toLowerCase().includes(term.toLowerCase()));
  if (!loading && !groups.length) return <EmptyState title="Nenhum grupo de suporte"><p className="text-sm text-muted-foreground">Use “Classificar grupo” para trazer um grupo da Comunidade para cá.</p><Button size="sm" onClick={onClassify}>Classificar grupo</Button></EmptyState>;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[14px] border bg-card px-5 py-3 text-[12px] text-muted-foreground">
        <span className="flex items-center gap-2"><Badge tone="blue">Suporte</Badge>{groups.length} grupos</span>
        <span>Automação: Gabi aprende e sugere respostas para revisão</span>
      </div>
      <div className="grid min-h-[768px] overflow-hidden rounded-[14px] border bg-card lg:h-[calc(120vh-348px)] lg:grid-cols-[280px_minmax(0,1fr)_300px]">
        <aside className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-[14px] font-extrabold">Grupos de suporte</h2><Badge tone="blue">{groups.length}</Badge></div>
            <label className="flex h-9 items-center gap-2 rounded-lg border bg-muted/40 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar grupo..." aria-label="Buscar grupo" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
          </div>
          <div className="max-h-72 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
            {rows.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-3 border-t px-4 py-3.5 text-left hover:bg-muted/40 ${g?.id === x.id ? "border-l-[3px] border-l-primary bg-accent/50" : ""}`}>
                <Initials name={x.name} className="h-9 w-9" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold">{x.name}</span><span className="block truncate text-[10px] text-muted-foreground">{x.last_received_at?fmtDT(x.last_received_at):'Sem mensagem recebida'}</span><span className="block text-[10px] text-muted-foreground">{x.monitored ? "Monitorando" : "Pausado"}</span></span>
              </button>))}
          </div>
        </aside>
        {g ? (
          <>
            <section className="flex min-h-[672px] min-w-0 flex-col border-b lg:min-h-0 lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-3 border-b px-5 py-4">
                <Initials name={g.name} className="h-9 w-9" />
                <div className="min-w-0 flex-1"><p className="truncate font-display text-[14px] font-extrabold">{g.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{g.chat_key} · Suporte</p></div>
                <Button variant="ghost" size="sm" onClick={async () => { await setCat({ data: { groupId: g.chat_key, category: null } }); qc.invalidateQueries({ queryKey: ["gcats"] }); toast.success("Grupo voltou para a Comunidade"); }}>Devolver à Comunidade</Button>
              </div>
              <GroupConversation key={g.id} g={g} tenantId={g.tenant_id} support />
            </section>
            <InsightsRail key={`r-${g.id}`} g={g} support />
          </>
        ) : <div className="col-span-2 flex items-center justify-center p-10 text-sm text-muted-foreground">Selecione um grupo</div>}
      </div>

    </>
  );
}

function Playbook({ groups }: { groups: G[] }) {
  const [id, setId] = useState<string>("geral");
  const g = groups.find((x) => x.chat_key === id);
  if (!groups.length) return <EmptyState title="Nenhum grupo de suporte"><p className="text-sm text-muted-foreground">O playbook é aprendido a partir dos grupos de suporte.</p></EmptyState>;
  return (
    <div className="space-y-3">
      <NativeSelect value={id} onChange={(e) => setId(e.target.value)}><option value="geral">Geral (todos os grupos)</option>{groups.map((x) => <option key={x.id} value={x.chat_key}>{x.name}</option>)}</NativeSelect>
      {g ? <GroupPlaybookPanel key={g.chat_key} groupId={g.chat_key} /> : <GeneralPlaybook />}
    </div>
  );
}

function GeneralPlaybook() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getGeneralPlaybook);
  const q = useQuery({ queryKey: ["general-playbook", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }), enabled: !!tenant.id });
  const items = q.data?.items ?? [];
  return (
    <Section title="Problemas comuns entre os grupos" subtitle={`Cruzando ${q.data?.groups ?? 0} grupos de suporte`}
      actions={<Button size="sm" variant="outline" onClick={() => q.refetch()} disabled={q.isFetching}><RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />Atualizar</Button>}>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : !items.length ? <p className="text-sm text-muted-foreground">Os grupos ainda não têm problemas aprendidos.</p> :
        <ul className="divide-y text-sm">{items.map((p) => <li key={p.text} className="py-3"><div className="flex items-center justify-between gap-3"><p className="font-semibold">{p.text}</p><Badge tone={p.groups > 1 ? "blue" : "muted"}>{p.groups} grupo(s)</Badge></div>{p.detail && <p className="mt-1 text-[12px] text-muted-foreground">{p.detail}</p>}</li>)}</ul>}
    </Section>
  );
}

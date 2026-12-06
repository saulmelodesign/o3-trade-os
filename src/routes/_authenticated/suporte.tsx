import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BarChart3, Bot, Megaphone, RefreshCw, Search, Tag, X } from "lucide-react";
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
import { SupportHealthStrip } from "@/components/revenue/support-health-strip";
import { moodIndex, moodTone } from "@/lib/gauge-core";
import { GroupPlaybookPanel } from "@/components/group-playbook-panel";
import { TicketPanel, TicketFromGroup } from "@/components/revenue/ticket-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sendUrgentNotice, urgentNoticeStatus } from "@/lib/support.functions";
import { uid } from "@/components/revenue/kit";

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
  const all=useQuery({queryKey:['support-group-activity',tenant.id],queryFn:()=>activity({data:{tenantId:tenant.id}}),refetchOnWindowFocus:true}); // atualização ao vivo vem do useLiveSync
  const catsFn = useServerFn(listGroupCategories);
  const cats = useQuery({ queryKey: ["gcats"], queryFn: () => catsFn(), staleTime: 60_000 });
  const rows = (all.data ?? []) as G[];
  return { all: rows, support: rows.filter((g) => cats.data?.[g.chat_key] === "suporte"), loading: all.isLoading || cats.isLoading,error:all.error??cats.error };
}

function Support() {
  const [tab, setTab] = useState<Tab>("grupos");
  const [classify, setClassify] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const groups = useSupportGroups();
  return (
    <Page>
      <PageHeading title="Suporte" subtitle="Grupos, insights e aprendizados de atendimento no mesmo lugar."
        actions={<>
          <Button variant="outline" onClick={() => setClassify(!classify)}><Tag className="h-4 w-4" />Classificar grupo</Button>
          <Button variant="outline" asChild><Link to="/assistente" search={{} as never}><Bot className="h-4 w-4" />Automação da Gabi</Link></Button>
          <Button onClick={() => setUrgent(true)}><Megaphone className="h-4 w-4" />Comunicado urgente</Button>
        </>} />
      {classify && <ClassifyCard all={groups.all} onDone={() => setClassify(false)} />}
      <UrgentNoticeDialog open={urgent} onOpenChange={setUrgent} groups={groups.support} />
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
  const [showInsights, setShowInsights] = useState(false);
  const [term, setTerm] = useState("");
  const setCat = useServerFn(setGroupCategory);
  const qc = useQueryClient();
  const g = groups.find((x) => x.id === sel) ?? groups[0];
  const rows = groups.filter((x) => !term || x.name.toLowerCase().includes(term.toLowerCase()));
  const convQ = useRows({ table: "conversations", select: "chat_key,last_message_at,unread", eq: { is_group: true }, order: "last_message_at", limit: 500 });
  // humor guardado (2x ao dia e a cada análise aberta); sem a coluna migrada a consulta falha e a lista segue sem cor
  const moodQ = useRows({ table: "community_groups", select: "id,mood_index,mood_at", order: "name", asc: true, limit: 500 });
  const moods = useMemo(() => new Map(((moodQ.data?.rows ?? []) as G[]).map((r) => [r.id as string, r.mood_index as number | null])), [moodQ.data]);
  const [byMood, setByMood] = useState(false);
  const sorted = byMood ? [...rows].sort((a, b) => (moods.get(a.id) ?? 101) - (moods.get(b.id) ?? 101)) : rows;
  const convs = useMemo(() => new Map(((convQ.data?.rows ?? []) as G[]).map((c) => [c.chat_key as string, c])), [convQ.data]);
  if (!loading && !groups.length) return <EmptyState title="Nenhum grupo de suporte"><p className="text-sm text-muted-foreground">Use “Classificar grupo” para trazer um grupo da Comunidade para cá.</p><Button size="sm" onClick={onClassify}>Classificar grupo</Button></EmptyState>;
  return (
    <>
      <div className="grid min-h-[620px] overflow-hidden rounded-[14px] border bg-card lg:h-[calc(100vh-230px)] lg:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_320px]">
        <aside className="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-display text-[14px] font-extrabold">Grupos de suporte</h2><Badge tone="blue">{groups.length}</Badge></div>
            <div className="mb-2 flex gap-1 text-[11px]" role="group" aria-label="Ordenar grupos">
              <button type="button" aria-pressed={!byMood} onClick={() => setByMood(false)} className={`rounded-md px-2 py-1 ${!byMood ? "bg-muted font-semibold" : "text-muted-foreground"}`}>Recentes</button>
              <button type="button" aria-pressed={byMood} onClick={() => setByMood(true)} className={`rounded-md px-2 py-1 ${byMood ? "bg-muted font-semibold" : "text-muted-foreground"}`}>Pior humor</button>
            </div>
            <label className="flex h-9 items-center gap-2 rounded-lg border bg-muted/40 px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar grupo..." aria-label="Buscar grupo" className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" /></label>
          </div>
          <div className="max-h-72 min-h-0 flex-1 overflow-y-auto lg:max-h-none">
            {sorted.map((x) => (
              <GroupItem key={x.id} x={x} active={g?.id === x.id} conv={convs.get(x.chat_key)} mood={moods.get(x.id) ?? null} onClick={() => setSel(x.id)} />))}
          </div>
        </aside>
        {g ? (
          <>
            <section className="flex min-h-[672px] min-w-0 flex-col border-b lg:min-h-0 lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-3 border-b px-5 py-4">
                <Initials name={g.name} className="h-9 w-9" />
                <div className="min-w-0 flex-1"><p className="truncate font-display text-[14px] font-extrabold">{g.name}</p><p className="truncate font-mono text-[10px] text-muted-foreground">{g.chat_key} · Suporte</p></div>
                <Button variant="outline" size="sm" className="2xl:hidden" aria-expanded={showInsights} onClick={() => setShowInsights(true)}><BarChart3 className="h-4 w-4" />Insights</Button>
                <Button variant="ghost" size="sm" onClick={async () => { await setCat({ data: { groupId: g.chat_key, category: null } }); qc.invalidateQueries({ queryKey: ["gcats"] }); toast.success("Grupo voltou para a Comunidade"); }}>Devolver à Comunidade</Button>
              </div>
              <SupportHealthStrip key={`h-${g.id}`} tenantId={g.tenant_id} groupId={g.id} />
              <GroupConversation key={g.id} g={g} tenantId={g.tenant_id} support />
            </section>
            {showInsights && <button type="button" aria-label="Fechar insights" className="fixed inset-0 z-40 bg-black/30 2xl:hidden" onClick={() => setShowInsights(false)} />}
            <div className={`${showInsights ? "fixed inset-y-0 right-0 z-50 flex w-[min(380px,90vw)] flex-col bg-card shadow-xl" : "hidden"} 2xl:static 2xl:flex 2xl:min-h-0 2xl:flex-col 2xl:border-l 2xl:shadow-none`}>
              <div className="flex justify-end border-b p-2 2xl:hidden"><Button variant="ghost" size="icon" aria-label="Fechar insights" onClick={() => setShowInsights(false)}><X className="h-4 w-4" /></Button></div>
              <InsightsRail key={`r-${g.id}`} g={g} support />
            </div>
          </>
        ) : <div className="col-span-2 flex items-center justify-center p-10 text-sm text-muted-foreground">Selecione um grupo</div>}
      </div>

    </>
  );
}

/** Item da lista: bolinha de humor (quando o grupo já foi analisado), pendência de resposta e não lidas. */
function GroupItem({ x, active, conv, mood, onClick }: { x: G; active: boolean; conv?: G; mood: number | null; onClick: () => void }) {
  const qc = useQueryClient();
  const ins = qc.getQueryData<{ sentiment?: { positive: number; neutral: number; negative: number } | null }>(["support-insights", x.tenant_id, x.id, 7]);
  const idx = moodIndex(ins?.sentiment) ?? mood;
  const tone = idx === null ? null : moodTone(idx);
  // última mensagem do grupo é do cliente → aguardando resposta da equipe
  const waiting = !!x.last_received_at && !!conv?.last_message_at && Math.abs(new Date(conv.last_message_at).getTime() - new Date(x.last_received_at).getTime()) < 2000;
  const mins = waiting ? Math.round((Date.now() - new Date(x.last_received_at).getTime()) / 60000) : 0;
  const ago = mins < 60 ? `${mins} min` : mins < 1440 ? `${Math.round(mins / 60)} h` : `${Math.round(mins / 1440)} d`;
  return (
    <button onClick={onClick} aria-current={active || undefined} className={`flex w-full items-center gap-3 border-t px-4 py-3 text-left hover:bg-muted/40 ${active ? "border-l-[3px] border-l-primary bg-accent/50" : ""}`}>
      <span className="relative shrink-0">
        <Initials name={x.name} className="h-9 w-9" />
        {tone && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card" style={{ background: tone.color }} title={`Humor ${tone.label.toLowerCase()} (${idx})`} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2"><span className="flex-1 truncate text-[12px] font-semibold">{x.name}</span>{(conv?.unread ?? 0) > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{conv!.unread}</span>}</span>
        <span className={`block truncate text-[11px] ${waiting && mins >= 30 ? "font-medium text-destructive" : "text-muted-foreground"}`}>
          {x.last_received_at ? `${fmtDT(x.last_received_at)}${waiting ? ` · sem resposta há ${ago}` : ""}` : "Sem mensagem recebida"}{!x.monitored && " · pausado"}
        </span>
      </span>
    </button>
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

/** Comunicado urgente: mensagem editável para todos os grupos de suporte (dá para desmarcar), com confirmação e progresso. */
function UrgentNoticeDialog({ open, onOpenChange, groups }: { open: boolean; onOpenChange: (v: boolean) => void; groups: G[] }) {
  const tenant = useActiveTenant();
  const send = useServerFn(sendUrgentNotice);
  const status = useServerFn(urgentNoticeStatus);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<string | null>(null);
  const sel = picked ?? new Set(groups.map((g) => g.chat_key as string));
  const progress = useQuery({ queryKey: ["urgent", batch], enabled: !!batch, queryFn: () => status({ data: { tenantId: tenant.id, batch: batch! } }), refetchInterval: (q) => (q.state.data && q.state.data.pending === 0 ? false : 4000) });
  const reset = () => { setText(""); setPicked(null); setConfirm(false); setBatch(null); };
  const close = (v: boolean) => { if (!v && busy) return; onOpenChange(v); if (!v && (!batch || progress.data?.pending === 0)) reset(); };
  const toggle = (k: string) => { const n = new Set(sel); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const p = progress.data;
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Comunicado urgente</DialogTitle>
          <DialogDescription>Mensagem enviada a cada grupo de suporte selecionado, pelo número central, com alguns segundos entre um grupo e outro.</DialogDescription>
        </DialogHeader>
        {batch ? (
          <div className="space-y-3 text-sm" role="status" aria-live="polite">
            {!p ? <p className="text-muted-foreground">Colocando na fila…</p> : <>
              <div className="h-2 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${p.total ? Math.round(((p.sent + p.failed) / p.total) * 100) : 0}%` }} /></div>
              <p>{p.sent} de {p.total} enviados{p.pending ? ` · ${p.pending} na fila` : ""}{p.failed ? ` · ${p.failed} com problema` : ""}</p>
              {p.errors.length > 0 && <p className="text-xs text-destructive">{p.errors.join(" · ")}</p>}
              {p.pending > 0 && <p className="text-xs text-muted-foreground">Pode fechar esta janela: o envio continua na fila.</p>}
            </>}
          </div>
        ) : !groups.length ? (
          <p className="text-sm text-muted-foreground">Nenhum grupo de suporte. Use “Classificar grupo” para trazer grupos da Comunidade.</p>
        ) : (
          <div className="space-y-4">
            <label className="grid gap-1.5 text-sm font-medium">Mensagem
              <Textarea rows={6} maxLength={4000} value={text} onChange={(e) => { setText(e.target.value); setConfirm(false); }} placeholder="Ex.: Estamos com instabilidade no Pix desde 14h. Nosso time já está atuando e avisaremos aqui assim que normalizar." autoFocus />
              <span className="text-right text-xs font-normal text-muted-foreground">{text.length}/4000</span>
            </label>
            <fieldset>
              <div className="mb-2 flex items-center justify-between"><legend className="text-sm font-medium">Grupos ({sel.size} de {groups.length})</legend>
                <button type="button" className="text-xs text-primary underline" onClick={() => { setPicked(sel.size === groups.length ? new Set() : null); setConfirm(false); }}>{sel.size === groups.length ? "Desmarcar todos" : "Marcar todos"}</button></div>
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2">
                {groups.map((g) => <li key={g.chat_key}><label className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50"><Checkbox checked={sel.has(g.chat_key)} onCheckedChange={() => { toggle(g.chat_key); setConfirm(false); }} />{g.name}</label></li>)}
              </ul>
            </fieldset>
            {confirm && <p className="rounded-lg bg-warning/15 p-3 text-sm">Confirma o envio para {sel.size} grupo(s)? Depois de enviado, o comunicado não pode ser apagado pelo app.</p>}
          </div>
        )}
        <DialogFooter>
          {batch ? <Button onClick={() => { onOpenChange(false); reset(); }}>Fechar</Button> : groups.length > 0 && <>
            <Button variant="ghost" onClick={() => close(false)} disabled={busy}>Cancelar</Button>
            <Button disabled={busy || !text.trim() || sel.size === 0} onClick={async () => {
              if (!confirm) return setConfirm(true);
              setBusy(true);
              const key = uid();
              try { const r = await send({ data: { tenantId: tenant.id, chatKeys: [...sel], text, batch: key } }); setBatch(key); if (r.skipped) toast.warning(`${r.skipped} grupo(s) ignorados: não são mais de suporte`); }
              catch (e) { toast.error((e as Error).message); }
              finally { setBusy(false); }
            }}><Megaphone className="h-4 w-4" />{busy ? "Enviando…" : confirm ? `Confirmar envio (${sel.size})` : `Enviar para ${sel.size} grupo(s)`}</Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows } from "@/hooks/use-rows";
import { closerSlots, getClosersConfig, saveClosersConfig } from "@/lib/closers.functions";
import { cancelInvite } from "@/lib/invites.functions";
import { cancelAppointment, getBooking, saveBookingRules } from "@/lib/revenue.functions";
import { EmptyState, LoadingState } from "@/components/revenue/states";
import { Page, PageHeading, StatGrid } from "@/components/revenue/page";
import { localDay, workWeek } from "@/lib/mvp-insights";
import { ArrowLeft, CalendarDays, Check, ChevronRight, Clock, ExternalLink, MessageCircle, Plus, Settings2, Users } from "lucide-react";
import { Card, NativeSelect, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CloserAvatar, MeetingScheduler } from "@/components/revenue/presale-panel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/agenda")({
  validateSearch: (s: Record<string, unknown>): { period?: string; contactId?: string; dealId?: string; novo?: string } => ({ novo: s.novo as string | undefined, period: s.period as string | undefined, contactId: s.contactId as string | undefined, dealId: s.dealId as string | undefined }),
  head: () => ({ meta: [{ title: "Agenda — Azify Revenue" }, { name: "description", content: "Agenda dos closers: reuniões, horários livres, convites e lembretes." }] }),
  component: Agenda,
});

type Appt = { id: string; title: string | null; starts_at: string; ends_at: string; status: string; owner_membership_id: string | null; conversation_id: string | null; contact_id: string | null; meeting_url: string | null; contact?: { name: string } | null };
type Person = { membershipId: string; name: string; avatar: string | null };
const STATUS: Record<string, { label: string; tone: "ok" | "danger" | "muted" | "primary" }> = {
  confirmado: { label: "Agendada", tone: "primary" }, reserva: { label: "A confirmar", tone: "muted" }, solicitado: { label: "Solicitada", tone: "muted" },
  realizado: { label: "Realizada", tone: "ok" }, no_show: { label: "Não compareceu", tone: "danger" }, cancelado: { label: "Cancelada", tone: "danger" }, remarcado: { label: "Remarcada", tone: "muted" }, falhou: { label: "Falhou", tone: "danger" },
};
const ACTIVE = ["reserva", "confirmado", "solicitado"];
// uma cor por closer (borda/fundo do bloco na semana)
const PALETTE = ["border-blue-500 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100", "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100", "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100", "border-violet-500 bg-violet-50 text-violet-900 dark:bg-violet-950 dark:text-violet-100", "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-100", "border-cyan-500 bg-cyan-50 text-cyan-900 dark:bg-cyan-950 dark:text-cyan-100"];

function Agenda() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const manage = tenant.role === "admin" || tenant.role === "gestor";
  const appts = useRows({ table: "appointments", select: "id,title,starts_at,ends_at,status,owner_membership_id,conversation_id,contact_id,meeting_url,contact:contacts(name)", order: "starts_at", limit: 300 });
  const slotsFn = useServerFn(closerSlots);
  const people = useQuery({ queryKey: ["closer-slots", tenant.id, "people"], queryFn: () => slotsFn({ data: { tenantId: tenant.id, date: new Date().toISOString().slice(0, 10) } }), staleTime: 300000 });
  const closers: Person[] = people.data?.closers ?? [];
  const tz = people.data?.timezone ?? "America/Sao_Paulo";
  const [filter, setFilter] = useState<string>("todos");
  const [newOpen, setNewOpen] = useState(!!search.contactId || !!search.novo);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [open, setOpen] = useState<Appt | null>(null);
  const all = (appts.data?.rows ?? []) as Appt[];
  const shown = filter === "todos" ? all : all.filter((a) => (a.owner_membership_id ?? "sem") === filter);
  const nowIso = new Date().toISOString();
  const future = shown.filter((a) => ACTIVE.includes(a.status) && a.starts_at >= nowIso);
  const color = (id: string | null) => { const i = closers.findIndex((c) => c.membershipId === id); return i < 0 ? "border-muted-foreground/40 bg-muted text-foreground" : PALETTE[i % PALETTE.length]; };
  const who = (id: string | null) => closers.find((c) => c.membershipId === id)?.name ?? null;
  return (
    <Page className="space-y-0">
      <PageHeading title="Agenda" actions={<>
        {manage && <Button variant="outline" onClick={() => setCfgOpen(true)}><Settings2 className="h-4 w-4" />Configurar</Button>}
        <Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />Nova reunião</Button></>} />
      <StatGrid items={[
        { label: "Agendadas", value: future.length, hint: "próximas reuniões", icon: CalendarDays },
        { label: "Presenças confirmadas", value: future.filter((a) => a.status === "confirmado").length, hint: "convite confirmado", icon: Check },
        { label: "Realizadas", value: shown.filter((a) => a.status === "realizado").length, hint: "registro da equipe", icon: Users },
        { label: "Não compareceram", value: shown.filter((a) => a.status === "no_show").length, hint: "registro da equipe", icon: Clock },
      ]} />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Filtrar por closer">
        {[{ membershipId: "todos", name: "Todos", avatar: null }, ...closers].map((c) => (
          <button key={c.membershipId} type="button" role="radio" aria-checked={filter === c.membershipId} onClick={() => setFilter(c.membershipId)}
            className={cn("flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs", c.membershipId === "todos" && "pl-3", filter === c.membershipId ? "border-primary bg-primary/5 font-semibold" : "text-muted-foreground hover:bg-muted/50")}>
            {c.membershipId !== "todos" && <CloserAvatar name={c.name} avatar={c.avatar} size={6} />}{c.membershipId === "todos" ? c.name : c.name.split(" ")[0]}
            {c.membershipId !== "todos" && <span className={cn("h-2 w-2 rounded-full border-2", color(c.membershipId))} aria-hidden />}
          </button>))}
        {all.some((a) => !a.owner_membership_id) && <button type="button" role="radio" aria-checked={filter === "sem"} onClick={() => setFilter("sem")} className={cn("rounded-full border px-3 py-1 text-xs", filter === "sem" ? "border-primary bg-primary/5 font-semibold" : "text-muted-foreground")}>Sem closer</button>}
      </div>
      {appts.isLoading ? <LoadingState /> : <Calendar appts={shown} tz={tz} color={color} who={who} onOpen={setOpen} />}

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>Nova reunião</DialogTitle><DialogDescription>Escolha o lead, o closer e um horário livre dele.</DialogDescription></DialogHeader>
          <NewMeeting initialContact={search.contactId} dealId={search.dealId} onDone={() => { setNewOpen(false); appts.refetch(); }} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          {open && <MeetingDetail appt={open} tz={tz} closer={who(open.owner_membership_id)} onDone={() => { setOpen(null); appts.refetch(); }} />}
        </DialogContent>
      </Dialog>
      {manage && <Dialog open={cfgOpen} onOpenChange={setCfgOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Configurar agenda</DialogTitle><DialogDescription>Regras gerais da empresa e quem recebe reuniões.</DialogDescription></DialogHeader>
          <div className="grid gap-4 md:grid-cols-2"><Rules /><Closers onSaved={() => people.refetch()} /></div>
        </DialogContent>
      </Dialog>}
    </Page>
  );
}

function NewMeeting({ initialContact, dealId, onDone }: { initialContact?: string; dealId?: string; onDone: () => void }) {
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 1000 });
  const [contactId, setContactId] = useState(initialContact ?? "");
  const [term, setTerm] = useState("");
  const options = useMemo(() => (contacts.data?.rows ?? []).filter((c) => !term || String(c.name ?? "").toLowerCase().includes(term.toLowerCase())).slice(0, 200), [contacts.data, term]);
  return (
    <div className="space-y-3">
      <div className="grid gap-1.5 text-sm">
        <span className="font-medium">Lead</span>
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar pelo nome…" aria-label="Buscar lead" className="h-8" />
        <NativeSelect value={contactId} onChange={(e) => setContactId(e.target.value)} aria-label="Lead"><option value="">Selecione o lead…</option>{options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
      </div>
      {contactId ? <MeetingScheduler key={contactId} contactId={contactId} dealId={dealId ?? null} onDone={onDone} /> : <p className="text-xs text-muted-foreground">Selecione o lead para ver os horários dos closers.</p>}
    </div>
  );
}

function MeetingDetail({ appt, tz, closer, onDone }: { appt: Appt; tz: string; closer: string | null; onDone: () => void }) {
  const tenant = useActiveTenant();
  const act = useAction();
  const setStatus = useServerFn(cancelAppointment), cancelInv = useServerFn(cancelInvite);
  const [move, setMove] = useState(false);
  const active = ACTIVE.includes(appt.status);
  const when = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(appt.starts_at));
  const mark = async (status: "realizado" | "no_show") => { if (await act(setStatus({ data: { tenantId: tenant.id, id: appt.id, status } }), status === "realizado" ? "Marcada como realizada" : "Ausência registrada")) onDone(); };
  const cancel = async () => {
    if (!confirm(appt.conversation_id ? "Cancelar a reunião e avisar o contato?" : "Cancelar a reunião?")) return;
    try {
      if (appt.conversation_id) await cancelInv({ data: { tenantId: tenant.id, conversationId: appt.conversation_id, appointmentId: appt.id } });
      else await setStatus({ data: { tenantId: tenant.id, id: appt.id, status: "cancelado" } });
      toast.success("Reunião cancelada"); onDone();
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <>
      <DialogHeader><DialogTitle>{appt.contact?.name ?? appt.title ?? "Reunião"}</DialogTitle><DialogDescription className="capitalize">{when}</DialogDescription></DialogHeader>
      <div className="space-y-1 text-sm">
        <p><span className="text-muted-foreground">Closer:</span> {closer ?? "sem closer"}</p>
        <p className="flex items-center gap-2"><span className="text-muted-foreground">Status:</span><Pill tone={STATUS[appt.status]?.tone ?? "muted"}>{STATUS[appt.status]?.label ?? appt.status}</Pill></p>
        {appt.meeting_url && <a href={appt.meeting_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary underline"><ExternalLink className="h-3.5 w-3.5" />Link da reunião</a>}
        {appt.conversation_id && <Link to="/conversas" search={{ c: appt.conversation_id }} className="flex items-center gap-1 text-primary underline"><MessageCircle className="h-3.5 w-3.5" />Abrir conversa</Link>}
      </div>
      {active && (move
        ? <div className="border-t pt-3"><p className="mb-2 text-sm font-medium">Remarcar</p><MeetingScheduler appointmentId={appt.id} conversationId={appt.conversation_id ?? undefined} defaultCloser={appt.owner_membership_id} onDone={onDone} /></div>
        : <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button size="sm" onClick={() => setMove(true)}>Remarcar</Button>
          <Button size="sm" variant="outline" onClick={() => mark("realizado")}>Realizada</Button>
          <Button size="sm" variant="outline" onClick={() => mark("no_show")}>Não compareceu</Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={cancel}>Cancelar</Button>
        </div>)}
      {active && <p className="text-[11px] text-muted-foreground">Comparecimento é marcado pela equipe, nunca inferido só porque o horário passou.</p>}
    </>
  );
}

function Calendar({ appts, tz, color, who, onOpen }: { appts: Appt[]; tz: string; color: (id: string | null) => string; who: (id: string | null) => string | null; onOpen: (a: Appt) => void }) {
  const [anchor, setAnchor] = useState(() => localDay(new Date(), tz));
  const [mode, setMode] = useState<"semana" | "lista">("semana");
  const days = workWeek(anchor);
  const today = localDay(new Date(), tz);
  const hourOf = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
  const time = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, timeStyle: "short" }).format(new Date(iso));
  const shift = (n: number) => { const d = new Date(`${anchor}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); setAnchor(d.toISOString().slice(0, 10)); };
  const weekAppts = appts.filter((a) => days.includes(localDay(new Date(a.starts_at), tz)) && !["cancelado", "remarcado"].includes(a.status));
  const hs = weekAppts.map((a) => hourOf(a.starts_at));
  const hours = Array.from({ length: Math.max(18, ...hs) - Math.min(8, ...hs) + 1 }, (_, i) => Math.min(8, ...hs) + i);
  const label = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { ...o, timeZone: "UTC" });
  const nowIso = new Date().toISOString();
  const listed = [...appts.filter((a) => a.starts_at >= nowIso)].sort((x, y) => x.starts_at.localeCompare(y.starts_at)).concat(appts.filter((a) => a.starts_at < nowIso).slice(0, 30));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        {mode === "semana" ? <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" aria-label="Semana anterior" onClick={() => shift(-7)}><ArrowLeft className="h-4 w-4" /></Button>
          <span className="text-[13px] font-bold">{label(days[0], { day: "numeric", month: "short" })} — {label(days[4], { day: "numeric", month: "short", year: "numeric" })}</span>
          <Button variant="outline" size="icon" aria-label="Próxima semana" onClick={() => shift(7)}><ChevronRight className="h-4 w-4" /></Button>
          {anchor !== today && <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>Hoje</Button>}
        </div> : <span className="text-[13px] font-bold">Próximas e recentes</span>}
        <div className="inline-flex rounded-lg border bg-muted/50 p-0.5 text-[11px]">
          {(["semana", "lista"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-md px-3 py-1.5 ${mode === m ? "bg-card font-semibold shadow-sm" : "text-muted-foreground"}`}>{m === "semana" ? "Semana" : "Lista"}</button>)}
        </div>
      </div>
      {mode === "lista" ? (
        <Card>{!listed.length ? <EmptyState title="Nenhuma reunião" /> : (
          <ul className="divide-y text-sm">{listed.map((a) => (
            <li key={a.id}><button type="button" onClick={() => onOpen(a)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-muted/40">
              <span className={cn("h-8 w-1 shrink-0 rounded-full border-l-4", color(a.owner_membership_id))} aria-hidden />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.contact?.name ?? a.title ?? "Reunião"}</span><span className="block text-xs text-muted-foreground">{who(a.owner_membership_id) ?? "sem closer"}</span></span>
              <span className="text-xs capitalize text-muted-foreground">{new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short", day: "2-digit", month: "short" }).format(new Date(a.starts_at))} {time(a.starts_at)}</span>
              <Pill tone={STATUS[a.status]?.tone ?? "muted"}>{STATUS[a.status]?.label ?? a.status}</Pill>
            </button></li>))}</ul>)}</Card>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-[56px_repeat(5,1fr)] border-b">
              <div className="p-3 text-[10px] text-muted-foreground">GMT-3</div>
              {days.map((d) => <div key={d} className="p-2 text-center"><p className="text-[10px] uppercase text-muted-foreground">{label(d, { weekday: "short" }).replace(".", "")}</p><p className={`mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded-full font-display text-[18px] font-bold ${d === today ? "bg-primary text-primary-foreground" : ""}`}>{Number(d.slice(8))}</p></div>)}
            </div>
            {hours.map((h) => (
              <div key={h} className="grid min-h-[64px] grid-cols-[56px_repeat(5,1fr)] border-b last:border-0">
                <div className="p-2 text-[10px] text-muted-foreground">{h}:00</div>
                {days.map((d) => (
                  <div key={d} className="space-y-1 border-l p-1">
                    {weekAppts.filter((a) => localDay(new Date(a.starts_at), tz) === d && hourOf(a.starts_at) === h).map((a) => (
                      <button key={a.id} type="button" onClick={() => onOpen(a)} className={cn("block w-full rounded-md border-l-[3px] px-2 py-1.5 text-left text-[10px] hover:opacity-90", color(a.owner_membership_id), a.status === "no_show" && "opacity-50 line-through", a.status === "realizado" && "opacity-70")}>
                        <p className="truncate font-semibold">{a.contact?.name ?? a.title ?? "Reunião"}</p>
                        <p className="truncate opacity-80">{time(a.starts_at)} · {who(a.owner_membership_id)?.split(" ")[0] ?? "sem closer"}</p>
                      </button>))}
                  </div>))}
              </div>))}
          </div>
        </div>
      )}
    </>
  );
}

function Rules() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getBooking);
  const save = useServerFn(saveBookingRules);
  const act = useAction();
  const q = useQuery({ queryKey: ["rules", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id, date: new Date().toISOString().slice(0, 10) } }) });
  const r = q.data?.rules as Record<string, any> | undefined;
  if (!r) return <Card title="Regras"><LoadingState /></Card>;
  return (
    <Card title="Regras de disponibilidade">
      <form className="grid grid-cols-2 gap-2 text-sm" onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        act(save({ data: { tenantId: tenant.id, rules: { duration: +f.duration, buffer: +f.buffer, minNoticeH: +f.minNoticeH, startHour: +f.startHour, endHour: +f.endHour, weekdays: f.weekdays.split(",").map(Number), reminders: f.reminders.split(",").map(Number) } } }), "Regras salvas");
      }}>
        {[["duration", "Duração (min)"], ["buffer", "Intervalo (min)"], ["minNoticeH", "Antecedência (h)"], ["startHour", "Início expediente"], ["endHour", "Fim expediente"]].map(([k, l]) => <label key={k}><span className="text-xs text-muted-foreground">{l}</span><Input name={k} type="number" defaultValue={r[k]} /></label>)}
        <label><span className="text-xs text-muted-foreground">Dias (0=dom)</span><Input name="weekdays" defaultValue={(r.weekdays ?? []).join(",")} /></label>
        <label className="col-span-2"><span className="text-xs text-muted-foreground">Lembretes (minutos antes)</span><Input name="reminders" defaultValue={(r.reminders ?? [1440, 120, 30]).join(",")} /></label>
        <Button type="submit" className="col-span-2" disabled={tenant.role !== "admin"}>Salvar regras</Button>
      </form>
    </Card>
  );
}

const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
type CloserRow = { membershipId: string; enabled: boolean; weekdays?: number[]; startHour?: number; endHour?: number };

/** Quem recebe reuniões agendadas pela conversa, com dias e horário próprios (vazio = regra geral da empresa). */
function Closers({ onSaved }: { onSaved?: () => void }) {
  const tenant = useActiveTenant();
  const get = useServerFn(getClosersConfig), save = useServerFn(saveClosersConfig);
  const act = useAction();
  const q = useQuery({ queryKey: ["closers-config", tenant.id], queryFn: () => get({ data: { tenantId: tenant.id } }) });
  const [rows, setRows] = useState<CloserRow[] | null>(null);
  const list = rows ?? (q.data?.closers as CloserRow[] | undefined) ?? [];
  if (!q.data) return <Card title="Closers"><LoadingState /></Card>;
  const base = q.data.rules as { weekdays: number[]; startHour: number; endHour: number };
  const row = (id: string): CloserRow => list.find((c) => c.membershipId === id) ?? { membershipId: id, enabled: false };
  const put = (c: CloserRow) => setRows([...list.filter((x) => x.membershipId !== c.membershipId), c]);
  return (
    <Card title="Closers" actions={<Button size="sm" disabled={!rows} onClick={async () => { const r = await act(save({ data: { tenantId: tenant.id, closers: list } }), "Closers salvos"); if (r) { setRows(null); q.refetch(); onSaved?.(); } }}>Salvar</Button>}>
      <p className="mb-2 text-xs text-muted-foreground">Quem aparece no agendamento (conversas e Agenda). Dias e horário vazios seguem a regra geral ({base.startHour}h–{base.endHour}h).</p>
      <ul className="space-y-2 text-sm">
        {q.data.team.map((m) => {
          const c = row(m.membershipId);
          const days = c.weekdays ?? base.weekdays;
          return (
            <li key={m.membershipId} className="rounded-lg border p-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={c.enabled} onChange={(e) => put({ ...c, enabled: e.target.checked })} />
                {m.avatar ? <img src={m.avatar} alt="" className="h-6 w-6 rounded-full object-cover" /> : <Users className="h-4 w-4 text-muted-foreground" aria-hidden />}
                <span className="flex-1 truncate font-medium">{m.name}</span><span className="text-[11px] text-muted-foreground">{m.role}</span>
              </label>
              {c.enabled && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  {DAYS.map((d, i) => <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => put({ ...c, weekdays: days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort() })} className={days.includes(i) ? "rounded-md bg-primary px-1.5 py-0.5 text-primary-foreground" : "rounded-md border px-1.5 py-0.5 text-muted-foreground"}>{d}</button>)}
                  <Input type="number" min={0} max={23} aria-label="Início" className="h-7 w-14 text-xs" placeholder={String(base.startHour)} value={c.startHour ?? ""} onChange={(e) => put({ ...c, startHour: e.target.value === "" ? undefined : +e.target.value })} />
                  <span>às</span>
                  <Input type="number" min={1} max={24} aria-label="Fim" className="h-7 w-14 text-xs" placeholder={String(base.endHour)} value={c.endHour ?? ""} onChange={(e) => put({ ...c, endHour: e.target.value === "" ? undefined : +e.target.value })} />
                </div>
              )}
            </li>);
        })}
      </ul>
    </Card>
  );
}

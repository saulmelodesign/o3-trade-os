import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows } from "@/hooks/use-rows";
import { getClosersConfig, saveClosersConfig } from "@/lib/closers.functions";
import { bookAppointment, cancelAppointment, getBooking, saveBookingRules } from "@/lib/revenue.functions";
import { EmptyState, LoadingState } from "@/components/revenue/states";
import { Page, PageHeading, StatGrid } from "@/components/revenue/page";
import { localDay, workWeek } from "@/lib/mvp-insights";
import { ArrowLeft, CalendarDays, Check, ChevronRight, Clock, ExternalLink, Plus, Users } from "lucide-react";
import { Card, NativeSelect, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/agenda")({
  validateSearch: (s: Record<string, unknown>): { period?: string; contactId?: string; dealId?: string } => ({ period: s.period as string | undefined, contactId: s.contactId as string | undefined, dealId: s.dealId as string | undefined }),
  head: () => ({ meta: [{ title: "Agenda — Azify Revenue" }, { name: "description", content: "Agenda interna com regras de disponibilidade, reservas e lembretes no WhatsApp." }] }),
  component: Agenda,
});

const STATUS_TONE: Record<string, "ok" | "danger" | "muted" | "primary"> = { confirmado: "ok", reserva: "primary", cancelado: "danger", falhou: "danger", remarcado: "muted", realizado: "ok", no_show: "danger" };

function Agenda() {
  const tenant = useActiveTenant();
  const search = Route.useSearch();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [date, setDate] = useState(tomorrow);
  const [contactId, setContactId] = useState(search.contactId ?? "");
  const [reschedule, setReschedule] = useState<Record<string, any> | null>(null);
  const bookingFn = useServerFn(getBooking);
  const book = useServerFn(bookAppointment);
  const cancel = useServerFn(cancelAppointment);
  const act = useAction();
  const slots = useQuery({ queryKey: ["slots", tenant.id, date], queryFn: () => bookingFn({ data: { tenantId: tenant.id, date } }) });
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const appts = useRows({ table: "appointments", select: "*,contact:contacts(name)", order: "starts_at", limit: 200 });
  const tz = slots.data?.rules.timezone ?? "America/Sao_Paulo";
  const fmt = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  const target = reschedule?.contact_id ?? contactId;
  const all = appts.data?.rows ?? [];
  const future = all.filter((a) => ["reserva", "confirmado"].includes(a.status) && a.starts_at >= new Date().toISOString());
  return (
    <Page className="space-y-0">
      <PageHeading title="Espaço para boas conversas." subtitle="Agendamentos e presença em um só lugar · Horário de Brasília."
        actions={<><Button variant="outline" asChild><a href="#agendar"><ExternalLink className="h-4 w-4" />Página de agendamento</a></Button><Button asChild><a href="#agendar"><Plus className="h-4 w-4" />Nova reunião</a></Button></>} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[14px] border bg-card p-5">
        <div className="flex items-center gap-4"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-primary"><CalendarDays className="h-5 w-5" /></span>
          <div><p className="text-[14px] font-bold">Agenda externa</p><p className="text-[11px] text-muted-foreground">Não conectada · a agenda interna e os convites .ics funcionam sem ela.</p></div></div>
        <Button variant="secondary" size="sm" asChild><a href="#agendar"><Clock className="h-4 w-4" />Sugerir horários</a></Button>
      </div>
      <StatGrid items={[
        { label: "Agendadas", value: future.length, hint: "próximas reuniões", icon: CalendarDays },
        { label: "Presenças confirmadas", value: future.filter((a) => a.status === "confirmado").length, hint: "confirmação do participante", icon: Check },
        { label: "Realizadas", value: all.filter((a) => a.status === "realizado").length, hint: "registro da equipe", icon: Users },
        { label: "A confirmar", value: future.filter((a) => a.status === "reserva").length, hint: "aguardando resposta", icon: Clock },
      ]} />
      <WeekGrid appts={all} tz={tz} />
      <h2 id="agendar" className="mb-3 mt-8 font-display text-[15px] font-extrabold">Agendar e regras</h2>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title={reschedule ? `Remarcar: ${reschedule.contact?.name}` : "Agendar reunião"} actions={reschedule && <Button size="sm" variant="ghost" onClick={() => setReschedule(null)}>Cancelar remarcação</Button>}>
          <div className="mb-3 flex flex-wrap gap-2">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" aria-label="Data" />
            {!reschedule && <NativeSelect value={contactId} onChange={(e) => setContactId(e.target.value)} aria-label="Lead"><option value="">Selecione o lead…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>}
          </div>
          {slots.isLoading ? <LoadingState /> : !slots.data?.slots.length ? <EmptyState title="Sem vagas nesta data">Escolha outro dia.</EmptyState> : (
            <div className="flex flex-wrap gap-2">{slots.data.slots.map((s) => (
              <Button key={s} variant="outline" size="sm" disabled={!target} onClick={async () => {
                const r = await act(book({ data: { tenantId: tenant.id, contactId: target, dealId: reschedule?.deal_id ?? search.dealId ?? null, startsAt: s, replacesId: reschedule?.id ?? null } }), (x) => `Reunião confirmada${x.whatsapp ? " — confirmação e lembretes na fila do WhatsApp" : " (lead sem WhatsApp: sem lembretes)"}`);
                if (r) setReschedule(null);
              }}>{new Intl.DateTimeFormat("pt-BR", { timeZone: tz, timeStyle: "short" }).format(new Date(s))}</Button>
            ))}</div>
          )}
        </Card>
        <Rules />
        {(tenant.role === "admin" || tenant.role === "gestor") && <Closers />}
      </div>
      <Card title="Reuniões">
        {!appts.data?.rows.length ? <EmptyState title="Nenhuma reunião" /> : (
          <table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1">Quando ({tz})</th><th>Lead</th><th>Status</th><th></th></tr></thead>
            <tbody>{appts.data.rows.map((a) => (
              <tr key={a.id} className="border-t"><td className="py-2">{fmt(a.starts_at)}</td><td>{a.contact?.name ?? "—"}</td><td><Pill tone={STATUS_TONE[a.status] ?? "muted"}>{a.status}</Pill></td>
                <td className="space-x-1 text-right">{a.status === "confirmado" && <>
                  <Button size="sm" variant="ghost" onClick={() => setReschedule(a)}>Remarcar</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(cancel({ data: { tenantId: tenant.id, id: a.id, status: "realizado" } }), "Marcada como realizada")}>Realizada</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(cancel({ data: { tenantId: tenant.id, id: a.id, status: "no_show" } }), "Ausência registrada")}>Não compareceu</Button>
                  <Button size="sm" variant="ghost" onClick={() => act(cancel({ data: { tenantId: tenant.id, id: a.id, status: "cancelado" } }), "Cancelada e lembretes removidos")}>Cancelar</Button></>}</td></tr>
            ))}</tbody></table>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Comparecimento é marcado pela equipe — nunca inferido só porque o horário passou.</p>
      </Card>
    </Page>
  );
}

function WeekGrid({ appts, tz }: { appts: Record<string, any>[]; tz: string }) {
  const [anchor, setAnchor] = useState(() => localDay(new Date(), tz));
  const [mode, setMode] = useState<"semana" | "lista">("semana");
  const days = workWeek(anchor);
  const today = localDay(new Date(), tz);
  const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17];
  const hourOf = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
  const time = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, timeStyle: "short" }).format(new Date(iso));
  const shift = (n: number) => { const d = new Date(`${anchor}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); setAnchor(d.toISOString().slice(0, 10)); };
  const weekAppts = appts.filter((a) => days.includes(localDay(new Date(a.starts_at), tz)) && a.status !== "cancelado");
  const label = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { ...o, timeZone: "UTC" });
  const tone = (st: string) => st === "confirmado" ? "border-success bg-success/10 text-success" : st === "realizado" ? "border-secondary-foreground bg-secondary text-secondary-foreground" : "border-primary bg-accent text-primary";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" aria-label="Semana anterior" onClick={() => shift(-7)}><ArrowLeft className="h-4 w-4" /></Button>
          <span className="text-[13px] font-bold">{label(days[0], { day: "numeric", month: "short" })} — {label(days[4], { day: "numeric", month: "short", year: "numeric" })}</span>
          <Button variant="outline" size="icon" aria-label="Próxima semana" onClick={() => shift(7)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="inline-flex rounded-lg border bg-muted/50 p-0.5 text-[11px]">
          {(["semana", "lista"] as const).map((m) => <button key={m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1.5 capitalize ${mode === m ? "bg-card font-semibold shadow-sm" : "text-muted-foreground"}`}>{m === "semana" ? "Semana" : "Lista"}</button>)}
        </div>
      </div>
      {mode === "lista" ? (
        <Card>{!weekAppts.length ? <EmptyState title="Nenhuma reunião nesta semana" /> : <ul className="divide-y text-sm">{weekAppts.map((a) => <li key={a.id} className="flex justify-between py-2"><span>{a.title ?? "Reunião"} · {a.contact?.name ?? "—"}</span><span className="text-muted-foreground">{label(localDay(new Date(a.starts_at), tz), { weekday: "short", day: "numeric" })} {time(a.starts_at)}</span></li>)}</ul>}</Card>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border bg-card">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-[64px_repeat(5,1fr)] border-b">
              <div className="p-4 text-[10px] text-muted-foreground">GMT-3</div>
              {days.map((d) => <div key={d} className="p-3 text-center"><p className="text-[10px] uppercase text-muted-foreground">{label(d, { weekday: "short" }).replace(".", "")}</p><p className={`mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded-full font-display text-[18px] font-bold ${d === today ? "bg-primary text-primary-foreground" : ""}`}>{Number(d.slice(8))}</p></div>)}
            </div>
            {hours.map((h) => (
              <div key={h} className="grid min-h-[78px] grid-cols-[64px_repeat(5,1fr)] border-b last:border-0">
                <div className="p-3 text-[10px] text-muted-foreground">{h}:00</div>
                {days.map((d) => (
                  <div key={d} className="space-y-1 border-l p-1.5">
                    {weekAppts.filter((a) => localDay(new Date(a.starts_at), tz) === d && hourOf(a.starts_at) === h).map((a) => (
                      <div key={a.id} className={`rounded-md border-l-2 px-2.5 py-2 text-[10px] ${tone(a.status)}`}><p className="font-semibold">{a.title ?? "Reunião"} · {a.contact?.name ?? "—"}</p><p className="mt-1 opacity-80">{time(a.starts_at)} · {a.status === "confirmado" ? "Confirmada" : a.status === "realizado" ? "Realizada" : "A confirmar"}</p></div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="mt-4 flex items-center gap-2 rounded-[12px] border bg-accent/40 px-4 py-3 text-[11px] text-muted-foreground"><CalendarDays className="h-4 w-4" />Escolher horário → preencher dados → reunião agendada → confirmar presença. O convite .ics vai pelo WhatsApp; nenhuma agenda externa é alterada.</p>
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
function Closers() {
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
    <Card title="Closers" actions={<Button size="sm" disabled={!rows} onClick={async () => { const r = await act(save({ data: { tenantId: tenant.id, closers: list } }), "Closers salvos"); if (r) { setRows(null); q.refetch(); } }}>Salvar</Button>}>
      <p className="mb-2 text-xs text-muted-foreground">Quem aparece em “Agendar com closer” nas conversas. Dias e horário vazios seguem a regra geral ({base.startHour}h–{base.endHour}h).</p>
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

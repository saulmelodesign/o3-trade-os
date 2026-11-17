import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows } from "@/hooks/use-rows";
import { bookAppointment, cancelAppointment, getBooking, saveBookingRules } from "@/lib/revenue.functions";
import { EmptyState, LoadingState, PageTitle } from "@/components/revenue/states";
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
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageTitle title="Agenda" subtitle={`Agenda interna (fuso ${tz}). Google Calendar entra como adaptador opcional quando conectado.`} />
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
    </div>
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

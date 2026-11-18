import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { cancelInvite, listConversationInvites, scheduleInvite } from "@/lib/invites.functions";
import { fmtSaoPaulo } from "@/lib/ics";
import { Card, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ST: Record<string, string> = { pendente: "na fila", aceito: "aceito pelo provedor", bloqueado: "bloqueado", pendencia: "pendente", falhou: "falhou", cancelado: "cancelado", suprimido: "bloqueado" };
const blank = { date: "", time: "", durationMin: 30, title: "Reunião com a Azify", location: "", meetingUrl: "" };

// Agendar / enviar convite pela conversa. Não consulta calendário externo.
export function InvitePanel({ conversationId }: { conversationId: string }) {
  const tenant = useActiveTenant();
  const list = useServerFn(listConversationInvites);
  const save = useServerFn(scheduleInvite);
  const cancel = useServerFn(cancelInvite);
  const q = useQuery({ queryKey: ["invites", tenant.id, conversationId], queryFn: () => list({ data: { tenantId: tenant.id, conversationId } }) });
  const [f, setF] = useState<typeof blank & { appointmentId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Agenda">
      {(q.data ?? []).slice(0, 3).map((a: any) => (
        <div key={a.id} className="mb-2 rounded-lg border p-2 text-xs">
          <p className="font-medium">{a.title} {a.status === "cancelado" && <Pill tone="danger">cancelado</Pill>}</p>
          <p className="text-muted-foreground">{fmtSaoPaulo(new Date(a.starts_at))} · v{a.version}</p>
          <ul className="mt-1 space-y-0.5">{a.deliveries.map((d: any) => <li key={d.recipient + d.channel}>{d.recipient} · {d.channel === "whatsapp" ? "WhatsApp" : "e-mail"}: {ST[d.status] ?? d.status}{d.reason ? ` — ${d.reason}` : ""}</li>)}</ul>
          {a.status !== "cancelado" && (
            <div className="mt-1 flex gap-2">
              {a.link && <a href={a.link} target="_blank" rel="noopener noreferrer" className="text-primary underline">Abrir convite</a>}
              <button type="button" className="underline" onClick={() => setF({ ...blank, title: a.title, appointmentId: a.id, location: a.location ?? "", meetingUrl: a.meeting_url ?? "" })}>Remarcar</button>
              <button type="button" className="text-destructive underline" onClick={async () => { if (!confirm("Cancelar e avisar os participantes?")) return; try { await cancel({ data: { tenantId: tenant.id, conversationId, appointmentId: a.id } }); q.refetch(); } catch (e) { toast.error((e as Error).message); } }}>Cancelar</button>
            </div>
          )}
        </div>
      ))}
      {!f ? <Button size="sm" className="w-full" onClick={() => setF({ ...blank })}>Agendar / enviar convite</Button> : (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          try {
            const r = await save({ data: { tenantId: tenant.id, conversationId, ...f, durationMin: Number(f.durationMin) } });
            toast.success(r.localConflict ? "Agendado. Atenção: há outro compromisso local nesse horário." : "Agendado e convite encaminhado");
            setF(null); q.refetch();
          } catch (err) { toast.error((err as Error).message); }
          setBusy(false);
        }}>
          <Input aria-label="Título" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <div className="flex gap-2"><Input type="date" aria-label="Data" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /><Input type="time" aria-label="Horário" required value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          <Input type="number" min={15} max={480} step={15} aria-label="Duração (min)" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) })} />
          <Input placeholder="Link da reunião (opcional)" value={f.meetingUrl} onChange={(e) => setF({ ...f, meetingUrl: e.target.value })} />
          <Input placeholder="Local (opcional)" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
          <p className="text-[11px] text-muted-foreground">Horário de Brasília. A agenda externa não é consultada.</p>
          <div className="flex gap-2"><Button size="sm" type="submit" disabled={busy}>{f.appointmentId ? "Remarcar e avisar" : "Agendar e enviar"}</Button><Button size="sm" type="button" variant="ghost" onClick={() => setF(null)}>Fechar</Button></div>
        </form>
      )}
    </Card>
  );
}

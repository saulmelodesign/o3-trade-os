import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Bot, CalendarCheck, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Circle, CircleDot, Loader2, Sparkles, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { bookWithCloser, closerSlots } from "@/lib/closers.functions";
import { cancelInvite, listConversationInvites } from "@/lib/invites.functions";
import { Input } from "@/components/ui/input";
import { handoffSummaryDraft, setHandling } from "@/lib/revenue.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Card } from "./kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Fact = { field: string; value: string; strength: "confirmado" | "parcial" | "desconhecido" };
const FIELDS: [string, string][] = [["perfil", "Perfil e fit"], ["problema", "Necessidade"], ["prazo", "Prazo"], ["decisao", "Decisor"]];

/** Checklist da qualificação feita pela assistente (perfil, necessidade, prazo, decisor), com o que o lead disse. */
export function QualificationChecklist({ qr }: { qr: Record<string, unknown> }) {
  const facts = (Array.isArray(qr.facts) ? qr.facts : []) as Fact[];
  const ok = FIELDS.filter(([k]) => facts.some((f) => f.field === k && f.strength === "confirmado")).length;
  return (
    <Card title={`Qualificação · ${ok}/4`} actions={qr.meeting_eligible ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Pronto para agendar</span> : undefined}>
      <ul className="space-y-2 text-sm">
        {FIELDS.map(([k, label]) => {
          const f = facts.find((x) => x.field === k);
          const Icon = f?.strength === "confirmado" ? CheckCircle2 : f?.strength === "parcial" ? CircleDot : Circle;
          return (
            <li key={k} className="flex items-start gap-2">
              <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", f?.strength === "confirmado" ? "text-emerald-600" : f?.strength === "parcial" ? "text-amber-500" : "text-muted-foreground/50")} aria-hidden />
              <span className="min-w-0"><span className="font-medium">{label}</span>{f?.value ? <span className="block text-xs text-muted-foreground">{f.value}{f.strength === "parcial" ? " (parcial)" : ""}</span> : <span className="block text-xs text-muted-foreground">aguardando</span>}</span>
            </li>);
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">Preenchido pela assistente a partir das mensagens do lead · score {String(qr.total ?? 0)}</p>
    </Card>
  );
}

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
const addDays = (s: string, n: number) => ymd(new Date(new Date(s + "T12:00:00Z").getTime() + n * 86400000));
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("");

export function CloserAvatar({ name, avatar, size = 9 }: { name: string; avatar?: string | null; size?: 6 | 9 }) {
  const cls = size === 6 ? "h-6 w-6 text-[10px]" : "h-9 w-9 text-xs";
  return avatar ? <img src={avatar} alt="" className={cn("shrink-0 rounded-full object-cover", cls)} /> : <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-muted font-semibold", cls)}>{initials(name)}</span>;
}

/**
 * O único agendador do app (conversa e página Agenda): closer → dia → horário livre dele.
 * Com conversa no WhatsApp pode enviar convite; com appointmentId remarca a mesma reunião.
 */
export function MeetingScheduler({ conversationId, contactId, dealId, appointmentId, defaultCloser, onDone }: {
  conversationId?: string; contactId?: string; dealId?: string | null; appointmentId?: string; defaultCloser?: string | null; onDone?: (label: string) => void;
}) {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const slotsFn = useServerFn(closerSlots), book = useServerFn(bookWithCloser);
  const [date, setDate] = useState(() => addDays(ymd(new Date()), 1));
  const [closer, setCloser] = useState<string | null>(defaultCloser ?? null);
  const [slot, setSlot] = useState<string | null>(null);
  const [notify, setNotify] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["closer-slots", tenant.id, date], queryFn: () => slotsFn({ data: { tenantId: tenant.id, date } }) });
  const list = useMemo(() => q.data?.closers ?? [], [q.data]);
  useEffect(() => { if ((!closer || !list.some((c) => c.membershipId === closer)) && list.length) setCloser(list[0].membershipId); }, [list, closer]);
  useEffect(() => setSlot(null), [date, closer]);
  const sel = list.find((c) => c.membershipId === closer);
  const tz = q.data?.timezone ?? "America/Sao_Paulo";
  const hhmm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const dayLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "short" }).format(new Date(date + "T12:00:00Z"));
  const today = ymd(new Date());
  const lead = !!(conversationId || contactId || appointmentId);
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando agenda…</p>;
  if (!list.length) return <p className="text-sm text-muted-foreground">Ninguém está recebendo reuniões. Defina os closers em <Link to="/agenda" className="text-primary underline">Agenda → Configurar</Link>.</p>;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex gap-2 overflow-x-auto pb-1" role="radiogroup" aria-label="Closer">
        {list.map((c) => (
          <button key={c.membershipId} type="button" role="radio" aria-checked={closer === c.membershipId} onClick={() => setCloser(c.membershipId)}
            className={cn("flex w-20 shrink-0 flex-col items-center gap-1 rounded-xl border p-2 text-center", closer === c.membershipId ? "border-primary bg-primary/5" : "hover:bg-muted/50")}>
            <CloserAvatar name={c.name} avatar={c.avatar} />
            <span className="w-full truncate text-[11px] font-medium">{c.name.split(" ")[0]}</span>
            <span className="text-[10px] text-muted-foreground">{c.slots.length} livres</span>
          </button>))}
      </div>
      <div className="flex items-center justify-between rounded-lg border px-2 py-1.5">
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Dia anterior" disabled={date <= today} onClick={() => setDate(addDays(date, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="flex items-center gap-1.5 text-xs font-medium capitalize"><CalendarDays className="h-3.5 w-3.5" />{dayLabel}</span>
        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Próximo dia" onClick={() => setDate(addDays(date, 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      {sel && (sel.slots.length ? <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Horário">
        {sel.slots.map((s) => <button key={s} type="button" role="radio" aria-checked={slot === s} onClick={() => setSlot(s)} className={cn("rounded-md border py-1.5 text-xs tabular-nums", slot === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>{hhmm(s)}</button>)}
      </div> : <p className="text-xs text-muted-foreground">Sem horários livres de {sel.name.split(" ")[0]} neste dia.</p>)}
      {link === null ? <button type="button" className="text-xs text-primary underline" onClick={() => setLink("")}>+ Link da reunião</button>
        : <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/…" aria-label="Link da reunião" className="h-8 text-xs" />}
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 h-4 w-4" />
        <span>Enviar convite automaticamente<span className="block text-muted-foreground">WhatsApp/e-mail com .ics e lembretes{conversationId ? "" : ", quando o lead tiver conversa no WhatsApp"}</span></span></label>
      <Button className="w-full" disabled={!slot || !sel || busy || !lead} onClick={async () => {
        if (!slot || !sel) return; setBusy(true);
        try {
          const r = await book({ data: { tenantId: tenant.id, conversationId, contactId, dealId, appointmentId, closerId: sel.membershipId, startsAt: slot, notify, meetingUrl: link?.trim() || undefined } });
          const label = `${dayLabel} · ${hhmm(slot)} · ${r.closer}`;
          toast.success(`${appointmentId ? "Reunião remarcada" : "Reunião agendada"}: ${label}${notify && !r.invited ? " (sem convite: lead sem conversa no WhatsApp)" : ""}`);
          qc.invalidateQueries({ predicate: (k) => ["closer-slots", "invites", "rows"].includes(String(k.queryKey[0])) });
          onDone?.(label);
        } catch (e) { toast.error((e as Error).message); qc.invalidateQueries({ queryKey: ["closer-slots"] }); }
        finally { setBusy(false); }
      }}>{busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CalendarCheck className="mr-1 h-4 w-4" />}{appointmentId ? "Confirmar remarcação" : "Confirmar agendamento"}</Button>
    </div>
  );
}

const DELIVERY: Record<string, string> = { pendente: "na fila", aceito: "enviado", bloqueado: "bloqueado", pendencia: "pendente", falhou: "falhou", cancelado: "cancelado", suprimido: "bloqueado" };
type Invite = { id: string; title: string; starts_at: string; status: string; owner_membership_id: string | null; link: string | null; deliveries: { recipient: string; channel: string; status: string; reason?: string | null }[] };

/** Card único de agenda na conversa: reuniões deste contato (convite, remarcar, cancelar) e o agendador por closer. */
export function ConversationAgenda({ conversationId }: { conversationId: string }) {
  const tenant = useActiveTenant();
  const list = useServerFn(listConversationInvites), cancel = useServerFn(cancelInvite);
  const q = useQuery({ queryKey: ["invites", tenant.id, conversationId], queryFn: () => list({ data: { tenantId: tenant.id, conversationId } }) });
  const [mode, setMode] = useState<"auto" | "novo" | Invite>("auto");
  const rows = (q.data ?? []) as Invite[];
  const now = Date.now();
  const upcoming = rows.filter((a) => ["reserva", "confirmado", "solicitado"].includes(a.status) && new Date(a.starts_at).getTime() > now - 3600000);
  const showScheduler = mode !== "auto" || !upcoming.length;
  const when = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return (
    <div id="agendar-closer" tabIndex={-1} className="scroll-mt-4 outline-none">
      <Card title="Agenda">
        {upcoming.map((a) => (
          <div key={a.id} className={cn("mb-2 rounded-lg border p-2 text-xs", typeof mode === "object" && mode.id === a.id && "border-primary")}>
            <p className="font-medium">{a.title}</p>
            <p className="capitalize text-muted-foreground">{when(a.starts_at)}</p>
            {!!a.deliveries.length && <p className="mt-0.5 text-muted-foreground">Convite: {a.deliveries.map((d) => `${d.channel === "whatsapp" ? "WhatsApp" : "e-mail"} ${DELIVERY[d.status] ?? d.status}`).join(" · ")}</p>}
            <div className="mt-1.5 flex gap-3">
              {a.link && <a href={a.link} target="_blank" rel="noopener noreferrer" className="text-primary underline">Abrir convite</a>}
              <button type="button" className="underline" onClick={() => setMode(a)}>Remarcar</button>
              <button type="button" className="text-destructive underline" onClick={async () => { if (!confirm("Cancelar a reunião e avisar o contato?")) return; try { await cancel({ data: { tenantId: tenant.id, conversationId, appointmentId: a.id } }); q.refetch(); toast.success("Reunião cancelada"); } catch (e) { toast.error((e as Error).message); } }}>Cancelar</button>
            </div>
          </div>))}
        {showScheduler ? (
          <div className={cn(upcoming.length > 0 && "border-t pt-3")}>
            {mode !== "auto" && <div className="mb-2 flex items-center justify-between text-xs font-medium"><span>{typeof mode === "object" ? "Remarcar reunião" : "Nova reunião"}</span><button type="button" className="text-muted-foreground underline" onClick={() => setMode("auto")}>Fechar</button></div>}
            <MeetingScheduler key={typeof mode === "object" ? mode.id : "novo"} conversationId={conversationId} appointmentId={typeof mode === "object" ? mode.id : undefined} defaultCloser={typeof mode === "object" ? mode.owner_membership_id : null} onDone={() => { setMode("auto"); q.refetch(); }} />
          </div>
        ) : <Button size="sm" variant="outline" className="w-full" onClick={() => setMode("novo")}>Agendar outra reunião</Button>}
      </Card>
    </div>
  );
}

/** Copiloto: lead pronto e sem reunião marcada → sugere agendar e leva ao bloco do closer. */
export function CopilotSuggestion() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
      <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1"><span className="font-semibold">Copiloto</span> · Lead qualificado e sem reunião marcada. Recomendo agendar com um closer.</p>
      <Button size="sm" onClick={() => { const el = document.getElementById("agendar-closer"); el?.scrollIntoView({ behavior: "smooth", block: "start" }); el?.focus(); }}>Agendar reunião</Button>
    </div>
  );
}

/**
 * Controle da conversa: com a assistente no comando, a caixa de mensagem fica travada até alguém assumir (com confirmação);
 * no comando humano, "Devolver para a assistente" leva um resumo revisável (fatos e acordos) que ela usa como contexto.
 */
export function useHandoff(convId: string) {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const handle = useServerFn(setHandling), draft = useServerFn(handoffSummaryDraft);
  const [take, setTake] = useState(false);
  const [give, setGive] = useState(false);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "rows" || q.queryKey[0] === "nav-counts" });
  const openGive = async () => {
    setGive(true); setSummary(""); setLoading(true);
    try { setSummary((await draft({ data: { tenantId: tenant.id, conversationId: convId } })).summary); } catch { /* resumo em branco: a pessoa escreve */ }
    finally { setLoading(false); }
  };
  const confirmTake = async () => {
    setBusy(true);
    try { await handle({ data: { tenantId: tenant.id, conversationId: convId, handling: "humano" } }); toast.success("Você assumiu a conversa. A assistente está pausada."); setTake(false); refresh(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const confirmGive = async () => {
    setBusy(true);
    try {
      const r = await handle({ data: { tenantId: tenant.id, conversationId: convId, handling: "ia", owner: null, summary } });
      toast.success(r.action === "responder" ? "Devolvido. A assistente já respondeu o contato." : r.action === "assistente_desligado" ? "Devolvido, mas a resposta automática está desligada em Automação da Gabi." : "Devolvido. A assistente responde na próxima mensagem do contato.");
      setGive(false); refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const dialogs = (
    <>
      <Dialog open={take} onOpenChange={(v) => !busy && setTake(v)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Assumir conversa?</DialogTitle><DialogDescription>A assistente fica pausada neste atendimento até você devolver. O campo de mensagem é liberado depois da confirmação.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="ghost" onClick={() => setTake(false)} disabled={busy}>Cancelar</Button><Button onClick={confirmTake} disabled={busy}><UserCheck className="mr-1 h-4 w-4" />Confirmar e assumir</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={give} onOpenChange={(v) => !busy && setGive(v)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Bot className="h-4 w-4 text-primary" />Devolver para a assistente</DialogTitle><DialogDescription>Revise os fatos e acordos antes de devolver. A assistente recebe este resumo para continuar a conversa sem repetir perguntas.</DialogDescription></DialogHeader>
          <label className="grid gap-1.5 text-sm font-medium">Resumo para a assistente
            <Textarea rows={5} value={summary} maxLength={1000} onChange={(e) => setSummary(e.target.value)} placeholder={loading ? "Escrevendo um resumo das últimas mensagens…" : "Ex.: quer começar este mês; ofereci reunião com a Juliana; aguardando resposta."} disabled={loading} />
          </label>
          <p className="text-xs text-muted-foreground">{summary.length}/1000 · fica registrado como nota interna na conversa (o cliente não vê).</p>
          <DialogFooter><Button variant="ghost" onClick={() => setGive(false)} disabled={busy}>Cancelar</Button><Button onClick={confirmGive} disabled={busy || loading}>{busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Bot className="mr-1 h-4 w-4" />}Confirmar devolução</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
  return { askTake: () => setTake(true), askGive: openGive, dialogs };
}

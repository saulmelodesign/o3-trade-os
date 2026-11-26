import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Hourglass, Lock, Plus, Send, Sparkles, StickyNote, UserCheck } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows } from "@/hooks/use-rows";
import { getLead } from "@/lib/crm.functions";
import { draftAssistantReply, ensureIntegration, kickConversation, sendConversationMessage, setHandling, setOptOut, simulateInbound, startConversation } from "@/lib/revenue.functions";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, fmtDT, uid } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { VirtualList } from "@/components/revenue/virtual";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { WARMUP_BUTTONS, WARMUP_SUGGESTIONS, cleanChatButtons, fillFirstName, visibleFormFields } from "@/lib/revenue-core";
import { isSellerRole } from "@/lib/seller-access";
import { MyWhatsapp } from "@/components/revenue/my-whatsapp";
import { ConversationAgenda, CopilotSuggestion, QualificationChecklist, useHandoff } from "@/components/revenue/presale-panel";
import { listConversationInvites } from "@/lib/invites.functions";

export const Route = createFileRoute("/_authenticated/conversas")({
  validateSearch: (s: Record<string, unknown>): { c?: string } => ({ c: typeof s.c === "string" ? s.c : undefined }),
  head: () => ({ meta: [{ title: "Conversas — Azify Revenue" }, { name: "description", content: "Caixa compartilhada de WhatsApp com filas, notas e assistente." }] }),
  component: Inbox,
});

const HANDOFF_MSG: Record<string, string> = { responder: "Assistente assumiu e já respondeu o contato", sem_pendencia: "Assistente assumiu. Nada pendente: responde na próxima mensagem do contato", assistente_desligado: "Assistente marcado, mas a resposta automática está desligada. Ative em Automação da Gabi" };
const HANDLING = { ia: { label: "Assistente", icon: Bot, tone: "primary" }, humano: { label: "Humano", icon: UserCheck, tone: "ok" }, espera: { label: "Aguardando humano", icon: Hourglass, tone: "warn" } } as const;
const STATUS_LABEL: Record<string, string> = { pendente: "enviando…", enviado: "aceito pelo provedor · entrega não confirmada", entregue: "entregue", lido: "lido", reproduzido: "ouvido", falhou: "falhou", incerto: "incerto", suprimido: "bloqueado", received: "", nota: "nota interna" };

function Inbox() {
  const tenant = useActiveTenant();
  const integFn = useServerFn(ensureIntegration);
  const integ = useQuery({ queryKey: ["integration", tenant.id], queryFn: () => integFn({ data: { tenantId: tenant.id } }) });
  const [queue, setQueue] = useState("todas");
  const [sel, setSel] = useState<string | null>(Route.useSearch().c ?? null);
  const convs = useRows({ table: "conversations", select: "*,contact:contacts(id,name,score,opted_out_at)", eq: { is_group: false }, order: "last_message_at", limit: 200 });
  const rows = (convs.data?.rows ?? []).filter((c) => queue === "todas" || c.queue === queue || c.handling === queue);
  const current = rows.find((c) => c.id === sel) ?? null;

  return (
    <div className="flex h-[calc(100vh-0px)] flex-col p-4">
      <PageTitle title="Conversas" subtitle={integ.data ? (integ.data.mode === "demo" ? "Modo demo — mensagens não saem para o WhatsApp" : `WhatsApp ${integ.data.status}${integ.data.paused ? " (fila pausada)" : ""}`) : undefined}
        actions={integ.data?.mode === "demo" && <SimulateButton />} />
      {integ.data?.paused && integ.data.mode === "real" && <div className="mb-3"><ErrorState message={`Canal desconectado: envios pausados até reconectar. ${integ.data.last_error ?? ""}`} /></div>}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[300px_1fr_300px]">
        <Card className="flex min-h-0 flex-col p-2">
          <NewConversation onOpen={(id) => { setSel(id); convs.refetch(); }} />
          <NativeSelect value={queue} onChange={(e) => setQueue(e.target.value)} aria-label="Fila" className="mb-2 w-full">
            <option value="todas">Todas as filas</option><option value="comercial">Comercial</option><option value="suporte">Suporte</option><option value="humano">Pedido de humano</option>
            <option value="ia">Com o assistente</option><option value="espera">Aguardando humano</option>
          </NativeSelect>
          {convs.isLoading ? <LoadingState /> : convs.error ? <ErrorState message={(convs.error as Error).message} /> : !rows.length ? <EmptyState title="Nenhuma conversa">As mensagens recebidas aparecem aqui.</EmptyState> : <VirtualList className="min-h-0 flex-1 overflow-y-auto" items={rows} estimate={84} getKey={(c) => c.id} render={(c) => {
              const h = HANDLING[c.handling as keyof typeof HANDLING];
              return (
                <button key={c.id} onClick={() => setSel(c.id)} className={cn("mb-1 w-full rounded-lg p-2 text-left text-sm hover:bg-muted", sel === c.id && "bg-muted")}>
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{c.contact?.name ?? c.title ?? c.chat_key}</span>{c.unread > 0 && <Pill tone="primary">{c.unread}</Pill>}</div>
                  <p className="truncate text-xs text-muted-foreground">{c.last_preview ?? "—"}</p>
                  <div className="mt-1 flex gap-1"><Pill tone={h.tone}>{h.label}</Pill>{c.is_group && <Pill>grupo</Pill>}</div>
                </button>
              );
            }} />}
        </Card>
        {current ? <Thread conv={current} central={!!integ.data?.is_central && (!current.integration_id || current.integration_id === integ.data.id)} /> : <Card className="flex items-center justify-center text-sm text-muted-foreground">Selecione uma conversa</Card>}
        {current ? <ContextPanel conv={current} /> : <Card><p className="text-sm text-muted-foreground">Contexto do contato e do negócio aparece aqui.</p></Card>}
      </div>
    </div>
  );
}

function NewConversation({ onOpen }: { onOpen: (id: string) => void }) {
  const tenant = useActiveTenant();
  const start = useServerFn(startConversation);
  const run = useAction();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: "", name: "", consent: false });
  if (!open) return <Button size="sm" variant="outline" className="mb-2 w-full" onClick={() => setOpen(true)}><Plus className="mr-1 h-4 w-4" />Nova conversa</Button>;
  return (
    <form className="mb-2 space-y-2 rounded-lg border p-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(start({ data: { tenantId: tenant.id, ...f } }), (x) => x.existing ? "Conversa já existia — aberta" : "Conversa criada"); if (r) { onOpen(r.id); setOpen(false); setF({ phone: "", name: "", consent: false }); } }}>
      <Input placeholder="DDD + número" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Telefone" required />
      <Input placeholder="Nome (opcional)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Nome" />
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} className="mt-0.5" />Esta pessoa autorizou receber mensagens</label>
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={!f.consent || !f.phone}>Abrir conversa</Button><Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button></div>
    </form>
  );
}

function SimulateButton() {
  const tenant = useActiveTenant();
  const sim = useServerFn(simulateInbound);
  const run = useAction();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: "5511999990001", name: "Lead de teste", text: "Olá, quero entender como funciona" });
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Simular mensagem recebida</Button>;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => { e.preventDefault(); await run(sim({ data: { tenantId: tenant.id, ...f } }), "Mensagem demo recebida"); }}>
      <Input className="w-36" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Telefone" />
      <Input className="w-32" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Nome" />
      <Input className="w-64" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} aria-label="Texto" />
      <Button size="sm" type="submit">Receber</Button>
    </form>
  );
}

function Thread({ conv, central }: { conv: Record<string, any>; central: boolean }) {
  const tenant = useActiveTenant();
  // as 300 mais recentes (desc no banco), exibidas em ordem cronológica
  const msgs = useRows({ table: "messages", eq: { conversation_id: conv.id }, order: "sent_at", limit: 300 });
  const rowsAsc = useMemo(() => [...(msgs.data?.rows ?? [])].reverse(), [msgs.data]);
  const send = useServerFn(sendConversationMessage);
  const draft = useServerFn(draftAssistantReply);
  const run = useAction();
  const [text, setText] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [buttons, setButtons] = useState<{ id: string; label: string }[] | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView(); }, [msgs.data?.rows.length, conv.id]);
  const kick = useServerFn(kickConversation);
  const kicked = useRef<string | null>(null);
  const handoff = useHandoff(conv.id);
  const sellerView = isSellerRole(tenant.role);
  const aiLocked = !conv.is_group && conv.handling === "ia";
  const lastQ = useRows({ table: "qualification_results", select: "meeting_eligible", eq: { conversation_id: conv.id }, order: "created_at", limit: 1 }, !conv.is_group && !sellerView);
  const listInv = useServerFn(listConversationInvites);
  const inv = useQuery({ queryKey: ["invites", tenant.id, conv.id], queryFn: () => listInv({ data: { tenantId: tenant.id, conversationId: conv.id } }), enabled: !conv.is_group });
  const hasFuture = (inv.data ?? []).some((a: { status: string; starts_at: string }) => ["reserva", "confirmado", "solicitado"].includes(a.status) && new Date(a.starts_at).getTime() > Date.now());
  const suggestMeeting = !!lastQ.data?.rows[0]?.meeting_eligible && inv.isSuccess && !hasFuture;
  // Ao abrir: se há envio preso (>1min) ou cliente sem resposta da assistente (>30s), destrava uma vez.
  useEffect(() => {
    const rows = msgs.data?.rows; if (!rows || kicked.current === conv.id) return;
    const now = Date.now();
    const stuck = rows.some((m) => m.status === "pendente" && now - new Date(m.created_at ?? m.sent_at).getTime() > 60000);
    const waiting = conv.handling === "ia" && conv.awaiting_reply && now - new Date(conv.last_message_at).getTime() > 30000;
    if (!stuck && !waiting) return;
    kicked.current = conv.id;
    kick({ data: { tenantId: tenant.id, conversationId: conv.id } }).then(() => msgs.refetch()).catch(() => {});
  }, [msgs.data?.rows, conv.id]);
  return (
    <Card className="flex min-h-0 flex-col p-0">
      <div className="flex items-center justify-between border-b p-3"><div><p className="font-semibold">{conv.contact?.name ?? conv.title}</p><p className="text-xs text-muted-foreground">{conv.is_group ? "Grupo" : `+${conv.chat_key}`} · fila {conv.queue} · {conv.owner_name ? `dono: ${conv.owner_name}` : "sem dono"}</p></div></div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {rowsAsc.map((m) => (
          <div key={m.id} className={cn("max-w-[75%] rounded-xl px-3 py-2 text-sm", m.internal_note ? "mx-auto border border-dashed bg-accent/40" : m.from_me ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")}>
            {!m.from_me && conv.is_group && <p className="text-xs font-semibold">{m.sender_name ?? m.sender_phone ?? m.sender_lid}</p>}
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
            {Array.isArray(m.buttons) && m.buttons.length > 0 && <div className="mt-2 grid gap-1">{(m.buttons as { id: string; label: string }[]).map((b) => <span key={b.id} className={cn("rounded-md px-2 py-1 text-center text-xs font-medium", m.from_me ? "bg-primary-foreground/15" : "border bg-card text-primary")}>{b.label}</span>)}</div>}
            <p className="mt-1 text-[10px] opacity-70">{fmtDT(m.sent_at)} {m.sent_by && `· ${m.sent_by}`} {STATUS_LABEL[m.status] ?? m.status} {m.edited_at && "· editada"}
              {m.from_me && m.status === "falhou" && <button type="button" className="ml-1 underline" onClick={async () => { await run(kick({ data: { tenantId: tenant.id, conversationId: conv.id, messageId: m.id } })); msgs.refetch(); }}>Reenviar</button>}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {handoff.dialogs}
      {suggestMeeting && <div className="border-t p-3 pb-0"><CopilotSuggestion /></div>}
      {!conv.is_group && (aiLocked
        ? <div className="flex flex-wrap items-center gap-2 border-t bg-primary/5 px-3 py-2 text-xs"><Bot className="h-4 w-4 text-primary" aria-hidden /><span className="flex-1 font-medium">A assistente está conduzindo esta conversa</span><Button type="button" size="sm" onClick={handoff.askTake}><UserCheck className="mr-1 h-4 w-4" />Assumir conversa</Button></div>
        : <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-3 py-2 text-xs"><UserCheck className="h-4 w-4 text-emerald-600" aria-hidden /><span className="flex-1 font-medium">Você está no controle · assistente pausada</span><Button type="button" size="sm" variant="outline" onClick={handoff.askGive}><Bot className="mr-1 h-4 w-4" />Devolver para a assistente</Button></div>)}
      <form className="space-y-2 border-t p-3" onSubmit={async (e) => {
        e.preventDefault(); if (!text.trim()) return; setBusy(true);
        const r = await run(send({ data: { tenantId: tenant.id, conversationId: conv.id, body: text, internal, actionKey: uid(), buttons: buttons?.length && !internal ? cleanChatButtons(buttons) : undefined } }));
        if (r) { setText(""); setButtons(null); if (r.status === "falhou" || r.status === "incerto" || r.status === "suprimido") setInfo(`Status do envio: ${STATUS_LABEL[r.status]}`); else if (r.status === "enviado") setInfo("Aceito pelo provedor. Aguarde o status entregue; confira o número do destinatário se ele não chegar."); else setInfo(null); }
        setBusy(false);
      }}>
        {info && <p className="text-xs text-muted-foreground" role="status">{info}</p>}
        {!conv.is_group && !internal && !aiLocked && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><Sparkles className="h-3.5 w-3.5" />Sugestões</span>
            {WARMUP_SUGGESTIONS.map((sg) => (
              <button key={sg.key} type="button" className="rounded-full border bg-muted/40 px-2.5 py-1 text-[11px] hover:bg-accent" onClick={() => { setText(fillFirstName(sg.text, conv.contact?.name)); setButtons(sg.buttons ? WARMUP_BUTTONS.map((b) => ({ ...b })) : null); }}>{sg.label}</button>))}
          </div>
        )}
        {aiLocked && !internal
          ? <button type="button" onClick={handoff.askTake} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed bg-muted/30 px-3 py-5 text-sm text-muted-foreground hover:bg-muted/50"><Lock className="h-4 w-4" aria-hidden />Assuma a conversa para escrever ao cliente. Notas internas continuam liberadas.</button>
          : <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={internal ? "Nota interna (não vai para o cliente)" : "Escreva a resposta…"} />}
        {buttons && !internal && (
          <fieldset className="space-y-2 rounded-lg border border-dashed p-2 text-[11px]">
            <legend className="px-1 text-muted-foreground">Botões que vão junto com a mensagem</legend>
            {buttons.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input value={b.label} maxLength={20} aria-label={`Texto do botão ${i + 1}`} placeholder={`Botão ${i + 1}`} className="h-8 text-xs" onChange={(e) => setButtons(buttons.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">{b.label.length}/20</span>
                <Button type="button" size="sm" variant="ghost" className="h-8 px-2" aria-label={`Remover botão ${i + 1}`} onClick={() => { const next = buttons.filter((_, j) => j !== i); setButtons(next.length ? next : null); }}>Remover</Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              {buttons.length < 3 && <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setButtons([...buttons, { id: `btn_${buttons.length + 1}`, label: "" }])}><Plus className="mr-1 h-3 w-3" />Adicionar botão</Button>}
              <button type="button" className="ml-auto text-muted-foreground underline" onClick={() => setButtons(null)}>remover botões</button>
            </div>
            {!central && <p className="text-muted-foreground">Esta conversa usa o WhatsApp de um vendedor: os botões chegam como opções numeradas (1, 2, 3). Botões clicáveis só no número central.</p>}
          </fieldset>
        )}
        {!buttons && !internal && !conv.is_group && !aiLocked && <button type="button" className="text-[11px] text-primary underline" onClick={() => setButtons([{ id: "btn_1", label: "" }])}>+ Adicionar botões à mensagem</button>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={busy || (aiLocked && !internal)}><Send className="mr-1 h-4 w-4" />{internal ? "Salvar nota" : "Enviar"}</Button>
          <Button type="button" size="sm" variant={internal ? "secondary" : "outline"} onClick={() => setInternal(!internal)}><StickyNote className="mr-1 h-4 w-4" />Nota interna</Button>
          {!conv.is_group && !aiLocked && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await run(draft({ data: { tenantId: tenant.id, conversationId: conv.id } }));
            if (r) { setText(r.reply); setInfo(`Rascunho do assistente · score ${r.score.total}${r.handoff ? ` · sugere transferir: ${r.handoffReason ?? ""}` : ""}${r.score.meetingEligible ? " · elegível para reunião" : ""}. Revise antes de enviar.`); }
            setBusy(false);
          }}><Bot className="mr-1 h-4 w-4" />Rascunho do assistente</Button>}
        </div>
      </form>
    </Card>
  );
}

function ContextPanel({ conv }: { conv: Record<string, any> }) {
  const tenant = useActiveTenant();
  const handle = useServerFn(setHandling);
  const opt = useServerFn(setOptOut);
  const run = useAction();
  const sellerRole = isSellerRole(tenant.role);
  const q = useRows({ table: "qualification_results", eq: { conversation_id: conv.id }, order: "created_at", limit: 1 }, !sellerRole);
  const deals = useRows({ table: "deals", select: "id,title,amount,stage:stages(name)", eq: conv.contact_id ? { primary_contact_id: conv.contact_id } : { id: "00000000-0000-0000-0000-000000000000" }, limit: 5 }, !!conv.contact_id && !sellerRole);
  const qr = q.data?.rows[0];
  const seller = isSellerRole(tenant.role);
  const handoff = useHandoff(conv.id);
  const pick = (k: keyof typeof HANDLING) => {
    if (k === conv.handling) return;
    if (!conv.is_group && k === "humano" && conv.handling === "ia") return handoff.askTake();
    if (!conv.is_group && k === "ia") return handoff.askGive();
    run(handle({ data: { tenantId: tenant.id, conversationId: conv.id, handling: k, owner: k === "humano" ? undefined : null } }), (r) => HANDOFF_MSG[r.action ?? ""] ?? "Atualizado");
  };
  return (
    <div className="min-h-0 space-y-3 overflow-y-auto">
      {seller && <MyWhatsapp />}
      <Card title="Atendimento">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(HANDLING) as (keyof typeof HANDLING)[]).map((k) => (
            <Button key={k} size="sm" variant={conv.handling === k ? "default" : "outline"} onClick={() => pick(k)}>{HANDLING[k].label}</Button>
          ))}
        </div>
        <label className="mt-3 block text-xs text-muted-foreground">Fila / transferir</label>
        <NativeSelect className="w-full" value={conv.queue} onChange={(e) => run(handle({ data: { tenantId: tenant.id, conversationId: conv.id, handling: conv.handling, queue: e.target.value } }), "Transferido")}>
          <option value="comercial">Comercial</option><option value="suporte">Suporte</option><option value="humano">Pedido de humano</option>
        </NativeSelect>
      </Card>
      {handoff.dialogs}
      {!conv.is_group && qr && <QualificationChecklist qr={qr} />}
      {!conv.is_group && <ConversationAgenda conversationId={conv.id} />}
      {seller ? <Card title="Contato"><p className="text-sm font-medium">{conv.contact?.name ?? conv.title}</p><p className="text-xs text-muted-foreground">+{conv.chat_key}</p></Card> : conv.contact && <ContactProfile contactId={conv.contact.id} fallbackName={conv.contact.name} optedOut={!!conv.contact.opted_out_at} onToggleOpt={() => run(opt({ data: { tenantId: tenant.id, contactId: conv.contact.id, optedOut: !conv.contact.opted_out_at } }), "Preferência salva")} />}
      {qr && conv.is_group && (
        <Card title="Qualificação (última)">
          <ul className="space-y-1 text-sm">
            <li className="flex justify-between"><span>Perfil</span><span>{qr.profile_pts}/40</span></li>
            <li className="flex justify-between"><span>Problema</span><span>{qr.problem_pts}/30</span></li>
            <li className="flex justify-between"><span>Prazo</span><span>{qr.timeline_pts}/20</span></li>
            <li className="flex justify-between"><span>Acesso à decisão</span><span>{qr.authority_pts}/10</span></li>
            <li className="flex justify-between font-semibold"><span>Total</span><span>{qr.total}</span></li>
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Hipótese DISC (revisável): {qr.disc} · {qr.meeting_eligible ? "elegível para oferecer reunião" : "ainda não elegível"}</p>
        </Card>
      )}
      {!!deals.data?.rows.length && (
        <Card title="Negócios">
          {deals.data.rows.map((d) => <Link key={d.id} to="/crm/oportunidades/$id" params={{ id: d.id }} className="block text-sm text-primary hover:underline">{d.title} · {d.stage?.name}</Link>)}
        </Card>
      )}
    </div>
  );
}

// Perfil do contato ao lado da conversa (como no MVP): dados, origem, conversões e campos, sem sair da tela.
function ContactProfile({ contactId, fallbackName, optedOut, onToggleOpt }: { contactId: string; fallbackName: string; optedOut: boolean; onToggleOpt: () => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(getLead);
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["lead", tenant.id, contactId], queryFn: () => fn({ data: { tenantId: tenant.id, id: contactId } }) });
  const c = q.data;
  const ids = (c?.identities ?? []) as { channel: string; normalized_value: string }[];
  const company = (c?.company ?? null) as { name: string } | null;
  const last = c?.conversions?.[0] as { data?: { form?: string; fields?: Record<string, unknown> }; source?: { page?: string } } | undefined;
  const name = c?.name ?? fallbackName;
  return (
    <Card>
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">{name.slice(0, 1).toUpperCase()}</div>
        <button type="button" onClick={() => setOpen(!open)} className="mt-2 font-semibold hover:text-primary" aria-expanded={open}>{name}</button>
        <p className="text-xs text-muted-foreground">{c?.role ?? "Contato comercial"}</p>
        {c?.source_last && <span className="mt-1"><Pill tone="primary">{c.source_last}</Pill></span>}
        {optedOut && <span className="mt-1"><Pill tone="danger">Descadastrado</Pill></span>}
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between text-sm"><span className="text-muted-foreground">Qualificação</span><span className="font-semibold">{c?.score ?? 0}<span className="text-xs text-muted-foreground">/100</span></span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, c?.score ?? 0)}%` }} /></div>
      </div>
      {q.error ? <p className="mt-3 text-xs text-destructive">Não foi possível carregar o contato.</p> : (
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Empresa</dt><dd className="truncate">{company?.name ?? "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">E-mail</dt><dd className="truncate">{ids.find((i) => i.channel === "email")?.normalized_value ?? "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Telefone</dt><dd>{ids.find((i) => i.channel !== "email")?.normalized_value ?? "—"}</dd></div>
          {c?.last_conversion_at && <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Última conversão</dt><dd>{fmtDT(c.last_conversion_at)}</dd></div>}
        </dl>
      )}
      {open && last && (
        <div className="mt-3 rounded-lg border p-2 text-xs">
          <p className="font-medium">{last.data?.form ?? "Formulário"}</p>
          {last.source?.page && <p className="truncate text-muted-foreground">{last.source.page}</p>}
          {visibleFormFields(last.data?.fields).map(([k, v]) => <p key={k}><span className="text-muted-foreground">{k}:</span> {v}</p>)}
        </div>
      )}
      <div className="mt-3 flex flex-col gap-2">
        <Button asChild size="sm" variant="outline"><Link to="/crm/leads/$id" params={{ id: contactId }}>Ver ficha completa</Link></Button>
        <Button size="sm" variant="ghost" onClick={onToggleOpt}>{optedOut ? "Reativar contato" : "Marcar descadastro"}</Button>
      </div>
    </Card>
  );
}

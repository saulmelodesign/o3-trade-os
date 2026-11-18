import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import { addTicketNote, createTicketFromGroup, linkTicket, replyTicket, ticketDetail } from "@/lib/support.functions";
import { DEST_LABEL, type Destination } from "@/lib/support-core";
import { Card, NativeSelect, Pill, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Atendimento do ticket: canais vinculados, resposta com destino obrigatório e anotações internas separadas. */
export function TicketPanel({ ticketId }: { ticketId: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(ticketDetail);
  const link = useServerFn(linkTicket);
  const note = useServerFn(addTicketNote);
  const reply = useServerFn(replyTicket);
  const run = useAction();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ticket", tenant.id, ticketId], queryFn: () => fn({ data: { tenantId: tenant.id, id: ticketId } }) });
  const [dest, setDest] = useState("");
  const [body, setBody] = useState("");
  const [noteText, setNoteText] = useState("");
  const [lk, setLk] = useState({ kind: "whatsapp_group", ref: "" });
  const reload = () => qc.invalidateQueries({ queryKey: ["ticket", tenant.id, ticketId] });
  if (!q.data) return <p className="py-2 text-xs text-muted-foreground">Carregando…</p>;
  const d = q.data;
  const opts = lk.kind === "whatsapp_group" ? d.options.groups.map((g) => ({ v: g.id, l: g.name })) : lk.kind === "conversation" ? d.options.conversations.map((c) => ({ v: c.id, l: c.label })) : d.options.emails.map((e) => ({ v: e, l: e }));
  return (
    <div className="mt-3 grid gap-3 rounded-xl border bg-background p-3 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-3">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Canais deste ticket</p>
          <div className="flex flex-wrap gap-1">{d.links.length ? d.links.map((l) => <Pill key={l.id} tone="primary">{DEST_LABEL[l.kind as Destination]}: {l.label}</Pill>) : <span className="text-xs text-muted-foreground">Nenhum canal vinculado.</span>}</div>
          <div className="mt-2 flex flex-wrap gap-1">
            <NativeSelect value={lk.kind} onChange={(e) => setLk({ kind: e.target.value, ref: "" })} aria-label="Tipo de canal"><option value="whatsapp_group">Grupo</option><option value="conversation">Conversa privada</option><option value="email">E-mail do contato</option></NativeSelect>
            <NativeSelect value={lk.ref} onChange={(e) => setLk({ ...lk, ref: e.target.value })} aria-label="Canal"><option value="">Escolha…</option>{opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</NativeSelect>
            <Button size="sm" variant="outline" disabled={!lk.ref} onClick={async () => { await run(link({ data: { tenantId: tenant.id, ticketId, ...lk } }), "Canal vinculado"); setLk({ ...lk, ref: "" }); reload(); }}>Vincular</Button>
          </div>
        </div>
        <div className="rounded-lg border bg-card p-3">
          <p className="mb-2 text-sm font-semibold">Responder ao cliente</p>
          <NativeSelect className="mb-2 w-full" value={dest} onChange={(e) => setDest(e.target.value)} aria-label="Destino"><option value="">Escolha o destino…</option>{d.links.map((l) => <option key={l.id} value={`${l.kind}|${l.ref}`}>{DEST_LABEL[l.kind as Destination]}: {l.label}</option>)}</NativeSelect>
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Mensagem para o destino escolhido" aria-label="Resposta" />
          <Button size="sm" className="mt-2" disabled={!dest || !body.trim()} onClick={async () => { const [destination, ref] = dest.split("|"); const r = await run(reply({ data: { tenantId: tenant.id, ticketId, destination, ref, body, key: crypto.randomUUID() } }), (x) => x.detail ? `Status: ${x.status} — ${x.detail}` : `Status: ${x.status}`); if (r) { setBody(""); reload(); qc.invalidateQueries({ queryKey: ["rows"] }); } }}>Enviar</Button>
        </div>
        <ul className="space-y-1 text-xs">{d.replies.map((r) => <li key={r.id} className="rounded border p-2"><span className="font-medium">{DEST_LABEL[r.destination as Destination]}</span> · {fmtDT(r.created_at)} · {r.status}{r.detail ? ` (${r.detail})` : ""}<p className="mt-1 whitespace-pre-line text-sm">{r.body}</p></li>)}</ul>
      </div>
      <div className="rounded-lg border border-dashed bg-muted/40 p-3">
        <p className="mb-2 flex items-center gap-1 text-sm font-semibold"><Lock className="h-3.5 w-3.5" /> Anotações internas</p>
        <p className="mb-2 text-xs text-muted-foreground">Só a equipe vê. Nunca são enviadas ao cliente ou ao grupo.</p>
        <Textarea rows={2} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Anotação interna" aria-label="Anotação interna" />
        <Button size="sm" variant="outline" className="mt-2" disabled={!noteText.trim()} onClick={async () => { await run(note({ data: { tenantId: tenant.id, ticketId, body: noteText } }), "Anotação salva"); setNoteText(""); reload(); }}>Salvar anotação</Button>
        <ul className="mt-3 space-y-2 text-sm">{d.notes.map((n) => <li key={n.id} className="whitespace-pre-line rounded bg-card p-2">{n.body}<span className="mt-1 block text-xs text-muted-foreground">{fmtDT(n.created_at)}</span></li>)}</ul>
      </div>
    </div>
  );
}

export function TicketFromGroup({ contacts }: { contacts: { id: string; name: string }[] }) {
  const tenant = useActiveTenant();
  const create = useServerFn(createTicketFromGroup);
  const run = useAction();
  const [f, setF] = useState({ groupId: "", contactId: "", subject: "", quote: "", priority: "media" });
  const groups = useQuery({ queryKey: ["support-groups", tenant.id], queryFn: async () => { const { supabase } = await import("@/integrations/supabase/client"); const { data } = await supabase.from("community_groups").select("id,name").eq("tenant_id", tenant.id).eq("monitored", true).order("name"); return data ?? []; } });
  return (
    <Card title="Ticket a partir de um grupo">
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(create({ data: { tenantId: tenant.id, ...f } }), "Ticket aberto e vinculado ao grupo"); if (r) setF({ groupId: "", contactId: "", subject: "", quote: "", priority: "media" }); }}>
        <NativeSelect value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })} aria-label="Grupo"><option value="">Grupo…</option>{(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</NativeSelect>
        <NativeSelect value={f.contactId} onChange={(e) => setF({ ...f, contactId: e.target.value })} aria-label="Contato"><option value="">Quem pediu (contato)…</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
        <Input placeholder="Assunto" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} aria-label="Assunto" />
        <NativeSelect value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} aria-label="Prioridade">{["baixa", "media", "alta", "urgente"].map((p) => <option key={p} value={p}>{p}</option>)}</NativeSelect>
        <Textarea className="sm:col-span-2" rows={2} placeholder="Cole a mensagem de origem do grupo (fica como anotação interna)" value={f.quote} onChange={(e) => setF({ ...f, quote: e.target.value })} aria-label="Mensagem de origem" />
        <Button size="sm" type="submit" disabled={!f.groupId || !f.contactId} className="sm:col-span-2 sm:w-fit">Abrir ticket</Button>
      </form>
    </Card>
  );
}

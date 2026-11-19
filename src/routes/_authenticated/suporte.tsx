import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { updateTicket } from "@/lib/revenue.functions";
import { EmptyState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TicketPanel, TicketFromGroup } from "@/components/revenue/ticket-panel";

export const Route = createFileRoute("/_authenticated/suporte")({
  head: () => ({ meta: [{ title: "Suporte — Azify Revenue" }, { name: "description", content: "Tickets ligados ao cadastro do contato, com SLA, primeira resposta e resolução." }] }),
  component: Support,
});
const SLA_H: Record<string, number> = { urgente: 4, alta: 8, media: 24, baixa: 72 };

function Support() {
  const tenant = useActiveTenant();
  const tickets = useRows({ table: "tickets", select: "*,contact:contacts(id,name)", order: "created_at", limit: 300 });
  const contacts = useRows({ table: "contacts", select: "id,name", order: "name", asc: true, limit: 500 });
  const { save } = useSave();
  const upd = useServerFn(updateTicket);
  const act = useAction();
  const [f, setF] = useState({ contact_id: "", subject: "", priority: "media" });
  const [res, setRes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const list = tickets.data?.rows ?? [];
  const avg = (arr: number[]) => (arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length / 3600000).toFixed(1) + "h" : "—");
  const frt = list.filter((t) => t.first_response_at).map((t) => +new Date(t.first_response_at) - +new Date(t.created_at));
  const rt = list.filter((t) => t.resolved_at).map((t) => +new Date(t.resolved_at) - +new Date(t.created_at));
  return (
    <div className="space-y-4 p-6 lg:px-8">
      <PageTitle title="Suporte com todo o contexto." subtitle="Ticket usa o lead existente. Status de mensagem não resolve ticket — resolução é explícita." />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Stat label="Abertos" value={list.filter((t) => t.status !== "resolvido").length} /><Stat label="SLA vencido" value={list.filter((t) => t.status !== "resolvido" && t.sla_due_at && new Date(t.sla_due_at) < new Date()).length} /><Stat label="1ª resposta (média)" value={avg(frt)} /><Stat label="Resolução (média)" value={avg(rt)} /></div>
      <Card title="Novo ticket">
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!f.contact_id || !f.subject) return; await save("tickets", { ...f, sla_due_at: new Date(Date.now() + SLA_H[f.priority] * 3600000).toISOString() }, "Ticket aberto"); setF({ contact_id: "", subject: "", priority: "media" }); }}>
          <NativeSelect value={f.contact_id} onChange={(e) => setF({ ...f, contact_id: e.target.value })}><option value="">Contato…</option>{(contacts.data?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect>
          <Input className="w-72" placeholder="Assunto" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          <NativeSelect value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{Object.keys(SLA_H).map((p) => <option key={p} value={p}>{p} (SLA {SLA_H[p]}h)</option>)}</NativeSelect>
          <Button type="submit" size="sm">Abrir</Button>
        </form>
      </Card>
      <TicketFromGroup contacts={(contacts.data?.rows ?? []) as { id: string; name: string }[]} />
      <Card title="Tickets">
        {!list.length ? <EmptyState title="Nenhum ticket" /> : <ul className="divide-y">{list.map((t) => (
          <li key={t.id} className="space-y-1 py-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><span><span className="font-medium">{t.subject}</span> · <Link to="/crm/leads/$id" params={{ id: t.contact?.id }} className="text-primary hover:underline">{t.contact?.name}</Link></span>
              <span className="flex gap-1"><Pill tone={t.priority === "urgente" ? "danger" : "muted"}>{t.priority}</Pill><Pill tone={t.status === "resolvido" ? "ok" : "primary"}>{t.status}</Pill>{t.reopen_count > 0 && <Pill>reaberto {t.reopen_count}x</Pill>}</span></div>
            <p className="text-xs text-muted-foreground">Aberto {fmtDT(t.created_at)} · SLA {fmtDT(t.sla_due_at)} · 1ª resposta {fmtDT(t.first_response_at)} · resolvido {fmtDT(t.resolved_at)} {t.resolution && `· ${t.resolution}`}</p>
            <div className="flex flex-wrap gap-2">
              {t.status !== "resolvido" ? <>
                <Button size="sm" variant="outline" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "responder" } }), "Em andamento")}>Registrar resposta</Button>
                <Button size="sm" variant="ghost" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "aguardar" } }), "Aguardando cliente")}>Aguardando cliente</Button>
                <Input className="h-8 w-56" placeholder="Resolução" value={res[t.id] ?? ""} onChange={(e) => setRes({ ...res, [t.id]: e.target.value })} />
                <Button size="sm" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "resolver", resolution: res[t.id] } }), "Resolvido")}>Resolver</Button>
              </> : <Button size="sm" variant="outline" onClick={() => act(upd({ data: { tenantId: tenant.id, id: t.id, action: "reabrir" } }), "Reaberto")}>Reabrir</Button>}
              <Button size="sm" variant={open === t.id ? "default" : "outline"} onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? "Fechar" : "Abrir atendimento"}</Button>
              {t.status === "resolvido" && <NativeSelect value={t.csat ?? ""} onChange={(e) => save("tickets", { id: t.id, csat: +e.target.value || null }, "Satisfação registrada")}><option value="">Satisfação…</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</NativeSelect>}
            </div>
            {open === t.id && <TicketPanel ticketId={t.id} />}
          </li>))}</ul>}
      </Card>
    </div>
  );
}

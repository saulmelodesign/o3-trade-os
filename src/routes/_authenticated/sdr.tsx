import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { buildAudience, setCampaignStatus } from "@/lib/revenue.functions";
import { renderTemplate, csvSafe } from "@/lib/revenue-core";
import { EmptyState, PageTitle } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/_authenticated/sdr")({
  head: () => ({ meta: [{ title: "SDR / disparos — Azify Revenue" }, { name: "description", content: "Campanhas nativas de WhatsApp para contatos ou grupos, com supressão e relatório." }] }),
  component: Campaigns,
});

function Campaigns() {
  const camps = useRows({ table: "campaigns", order: "created_at", limit: 100 });
  const { save } = useSave();
  const [sel, setSel] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState("contato");
  const current = camps.data?.rows.find((c) => c.id === sel);
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageTitle title="SDR / disparos" subtitle="Um alvo é um contato OU um grupo. Elegibilidade reavaliada no momento do envio. Sem IA por destinatário." />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card title="Campanhas">
          <form className="mb-3 space-y-2" onSubmit={async (e) => { e.preventDefault(); if (!name) return; const r = await save("campaigns", { name, target_type: type }, "Rascunho criado"); setSel(r.id); setName(""); }}>
            <Input placeholder="Nome da campanha" value={name} onChange={(e) => setName(e.target.value)} />
            <NativeSelect value={type} onChange={(e) => setType(e.target.value)} className="w-full"><option value="contato">Contatos (privado)</option><option value="grupo">Grupos</option></NativeSelect>
            <Button type="submit" size="sm" className="w-full">Criar rascunho</Button>
          </form>
          {(camps.data?.rows ?? []).map((c) => <button key={c.id} onClick={() => setSel(c.id)} className={`mb-1 w-full rounded-lg p-2 text-left text-sm hover:bg-muted ${sel === c.id ? "bg-muted" : ""}`}><span className="font-medium">{c.name}</span><span className="ml-2"><Pill>{c.status}</Pill></span></button>)}
        </Card>
        {current ? <CampaignDetail camp={current} /> : <EmptyState title="Selecione ou crie uma campanha" />}
      </div>
    </div>
  );
}

function CampaignDetail({ camp }: { camp: Record<string, any> }) {
  const tenant = useActiveTenant();
  const { save } = useSave();
  const act = useAction();
  const audience = useServerFn(buildAudience);
  const status = useServerFn(setCampaignStatus);
  const recips = useRows({ table: "campaign_recipients", eq: { campaign_id: camp.id }, order: "updated_at", limit: 500 });
  const contacts = useRows({ table: "contacts", select: "id,name,opted_out_at", order: "name", asc: true, limit: 500 }, camp.target_type === "contato");
  const groups = useRows({ table: "community_groups", order: "name", asc: true }, camp.target_type === "grupo");
  const [tpl, setTpl] = useState(camp.template);
  const [picked, setPicked] = useState<string[]>([]);
  const [when, setWhen] = useState("");
  const draft = camp.status === "rascunho";
  const list = recips.data?.rows ?? [];
  const count = (s: string) => list.filter((r) => r.status === s).length;
  const options = camp.target_type === "grupo" ? (groups.data?.rows ?? []).map((g) => ({ id: g.id, name: g.name })) : (contacts.data?.rows ?? []).filter((c) => !c.opted_out_at).map((c) => ({ id: c.id, name: c.name }));
  function exportCsv() {
    const csv = ["destinatario,status,motivo", ...list.map((r) => [r.label, r.status, r.reason].map(csvSafe).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `${camp.name}.csv`; a.click();
  }
  return (
    <div className="space-y-4">
      <Card title={camp.name} actions={<div className="flex flex-wrap gap-2">
        {draft && <><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="w-52" aria-label="Agendar para" />
          <Button size="sm" variant="outline" disabled={!when} onClick={() => act(status({ data: { tenantId: tenant.id, id: camp.id, action: "agendar", scheduledAt: new Date(when).toISOString() } }), "Agendada")}>Agendar</Button>
          <Button size="sm" onClick={() => act(status({ data: { tenantId: tenant.id, id: camp.id, action: "iniciar" } }), "Campanha em execução")}>Enviar agora</Button></>}
        {["em_execucao", "agendada"].includes(camp.status) && <Button size="sm" variant="outline" onClick={() => act(status({ data: { tenantId: tenant.id, id: camp.id, action: "pausar" } }), "Pausada")}>Pausar</Button>}
        {camp.status === "pausada" && <Button size="sm" onClick={() => act(status({ data: { tenantId: tenant.id, id: camp.id, action: "retomar" } }), "Retomada")}>Retomar</Button>}
        {!["concluida", "cancelada"].includes(camp.status) && <Button size="sm" variant="ghost" onClick={() => act(status({ data: { tenantId: tenant.id, id: camp.id, action: "cancelar" } }), "Cancelada")}>Cancelar</Button>}
      </div>}>
        <p className="mb-2 text-xs text-muted-foreground">Status: {camp.status} · alvo: {camp.target_type} · versão do conteúdo {camp.content_version} {camp.scheduled_at && `· ${fmtDT(camp.scheduled_at)}`}</p>
        <Textarea rows={4} value={tpl} disabled={!draft} onChange={(e) => setTpl(e.target.value)} placeholder="Mensagem aprovada. Variáveis: {{nome}}, {{grupo}}" />
        {draft && <div className="mt-2 flex items-center gap-3">
          <Button size="sm" variant="outline" onClick={() => save("campaigns", { id: camp.id, template: tpl, content_version: camp.content_version + (tpl !== camp.template ? 1 : 0) }, "Mensagem salva")}>Salvar mensagem</Button>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={!!camp.rules?.skipWithMeeting} onCheckedChange={(v) => save("campaigns", { id: camp.id, rules: { ...camp.rules, skipWithMeeting: !!v } })} />Pular quem já tem reunião</label>
        </div>}
        {list[0] && <p className="mt-2 rounded-lg bg-muted p-2 text-sm"><span className="text-xs text-muted-foreground">Prévia para {list[0].label}: </span>{renderTemplate(tpl, { nome: (list[0].label ?? "").split(" ")[0], grupo: list[0].label }).text}</p>}
      </Card>
      {draft && (
        <Card title={`Adicionar ${camp.target_type === "grupo" ? "grupos" : "contatos"}`} actions={<Button size="sm" disabled={!picked.length} onClick={async () => { await act(audience({ data: { tenantId: tenant.id, campaignId: camp.id, contactIds: camp.target_type === "contato" ? picked : [], groupIds: camp.target_type === "grupo" ? picked : [] } }), (r) => `${r.added} destinatários (somente com WhatsApp)`); setPicked([]); }}>Adicionar {picked.length}</Button>}>
          <div className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">{options.map((o) => <label key={o.id} className="flex items-center gap-2 text-sm"><Checkbox checked={picked.includes(o.id)} onCheckedChange={(v) => setPicked(v ? [...picked, o.id] : picked.filter((x) => x !== o.id))} />{o.name}</label>)}</div>
          {camp.target_type === "grupo" && <p className="mt-2 text-xs text-muted-foreground">Envio vai para o grupo, não para os membros no privado.</p>}
        </Card>
      )}
      <Card title="Relatório" actions={<Button size="sm" variant="ghost" onClick={exportCsv}>Exportar CSV</Button>}>
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-6">
          <Stat label="Público" value={list.length} /><Stat label="Pendentes" value={count("pendente")} /><Stat label="Enviados" value={count("enviado")} hint={`de ${list.length - count("suprimido")} elegíveis`} />
          <Stat label="Suprimidos" value={count("suprimido")} /><Stat label="Falhas" value={count("falhou")} /><Stat label="Incertos" value={count("incerto")} />
        </div>
        <ul className="max-h-72 divide-y overflow-y-auto text-sm">{list.map((r) => <li key={r.id} className="flex justify-between py-1"><span>{r.label ?? r.chat_key}</span><span className="text-xs"><Pill>{r.status}</Pill> {r.reason}</span></li>)}</ul>
      </Card>
    </div>
  );
}

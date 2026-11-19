import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CalendarDays, Check, ChevronRight, FileText, MessageCircle, Plus, Send, ShieldCheck, Workflow, X } from "lucide-react";
import { sdrQuickLead } from "@/lib/crm.functions";
import { Page, PageHeading, StatGrid, Section, Banner, Badge, Initials } from "@/components/revenue/page";
import { TemplateLibrary } from "@/components/revenue/template-library";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useServerFn } from "@tanstack/react-start";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { buildAudience, setCampaignStatus } from "@/lib/revenue.functions";
import { renderTemplate, csvSafe } from "@/lib/revenue-core";
import { EmptyState } from "@/components/revenue/states";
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
  const tenant = useActiveTenant();
  const camps = useRows({ table: "campaigns", order: "created_at", limit: 100 });
  const recs = useRows({ table: "campaign_recipients", select: "id,campaign_id,status", order: "updated_at", limit: 5000 });
  const { save } = useSave();
  const act = useAction();
  const audience = useServerFn(buildAudience);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<"campanhas" | "historico">("campanhas");
  const [tplOpen, setTplOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("contato");
  const [picked, setPicked] = useState<{ id: string; name: string; hint: string }[]>([]);
  const list = camps.data?.rows ?? [];
  const r = recs.data?.rows ?? [];
  const current = list.find((c) => c.id === sel);
  const sum = (cid: string) => { const x = r.filter((y) => y.campaign_id === cid); return { total: x.length, sent: x.filter((y) => y.status === "enviado").length, sup: x.filter((y) => y.status === "suprimido").length }; };
  async function createWithSelection() {
    const c = await save("campaigns", { name: `Campanha SDR · ${new Date().toLocaleDateString("pt-BR")}`, target_type: "contato" }, "Campanha criada com os selecionados") as { id?: string };
    if (!c?.id) return;
    await act(audience({ data: { tenantId: tenant.id, campaignId: c.id, contactIds: picked.map((p) => p.id), groupIds: [] } }), (x) => `${x.added} destinatários com WhatsApp`);
    setPicked([]); setSel(c.id); setTab("campanhas");
  }
  return (
    <Page>
      <PageHeading title="SDR / disparos em massa" subtitle="Segmente o público, personalize a mensagem e acompanhe cada contato."
        actions={<><Button variant="outline" onClick={() => setTplOpen(true)}><FileText className="h-4 w-4" />Modelos de mensagem</Button><Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />Nova campanha</Button></>} />
      <StatGrid items={[
        { label: "Campanhas", value: list.length, hint: "criadas nesta empresa", icon: Workflow },
        { label: "Agendadas", value: list.filter((c) => c.status === "agendada").length, hint: "execução programada", icon: CalendarDays },
        { label: "Enviados", value: r.filter((x) => x.status === "enviado").length, hint: "confirmados pelo WhatsApp", icon: Send },
        { label: "Suprimidos", value: r.filter((x) => x.status === "suprimido").length, hint: "preferências e condições", icon: ShieldCheck },
      ]} />
      <QuickAdd picked={picked} setPicked={setPicked} onCreate={createWithSelection} />
      <Banner icon={Send} title="Uma mensagem relevante começa com a lista certa." text="Revise a audiência, o contexto e as preferências antes de iniciar." action={<Badge tone="blue">WhatsApp · elegibilidade checada no envio</Badge>} />
      <div className="mb-4 flex gap-6 border-b">
        {(["campanhas", "historico"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 pb-3 text-[13px] ${tab === t ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground"}`}>{t === "campanhas" ? "Suas campanhas" : "Histórico de envios"}</button>)}
      </div>
      {tab === "historico" ? <OutboxHistory /> : current ? (
        <div className="space-y-4"><Button variant="ghost" size="sm" onClick={() => setSel(null)}><ArrowLeft className="h-4 w-4" />Voltar para campanhas</Button><CampaignDetail camp={current} /></div>
      ) : (
        <Section title="Suas campanhas" subtitle="Contatos e grupos em fluxos separados" actions={<span className="text-[12px] text-muted-foreground">{list.length} campanhas</span>} bodyClassName="p-0 pt-3">
          {!list.length ? <div className="p-5"><EmptyState title="Nenhuma campanha ainda">Use “Nova campanha” ou selecione leads acima.</EmptyState></div> : (
            <div className="overflow-x-auto"><table className="w-full text-[12px]">
              <thead className="border-y bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3">Campanha</th><th className="px-3 py-3">Público</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Progresso</th><th className="px-3 py-3">Envios</th><th /></tr></thead>
              <tbody>{list.map((c) => { const x = sum(c.id); const elig = Math.max(0, x.total - x.sup); return (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="px-5 py-3"><p className="font-semibold">{c.name}</p><p className="text-muted-foreground">{c.scheduled_at ? fmtDT(c.scheduled_at) : "Sem agendamento"}</p></td>
                  <td className="px-3 py-3">{x.total} {c.target_type === "grupo" ? "grupos" : "contatos"}</td>
                  <td className="px-3 py-3"><Badge tone={c.status === "concluida" ? "green" : c.status === "em_execucao" ? "blue" : c.status === "cancelada" ? "red" : "muted"}>{c.status}</Badge></td>
                  <td className="px-3 py-3"><div className="flex items-center gap-2"><div className="h-1 w-20 rounded-full bg-muted"><div className="h-1 rounded-full bg-primary" style={{ width: `${elig ? (x.sent / elig) * 100 : 0}%` }} /></div><span className="text-[10px] text-muted-foreground">{x.sent}/{elig}</span></div></td>
                  <td className="px-3 py-3"><span className="text-success">{x.sent}</span> · {x.sup} suprimidos</td>
                  <td className="px-3 py-3 text-right"><Button size="sm" variant="outline" onClick={() => setSel(c.id)}><ChevronRight className="h-4 w-4" />Abrir campanha</Button></td>
                </tr>); })}</tbody>
            </table></div>
          )}
        </Section>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Section title="Antes de cada envio">
          <ul className="space-y-3">
            {[[ShieldCheck, "Público elegível", "Respeitar preferência de contato e status do grupo."], [CalendarDays, "Contexto atualizado", "Reavaliar reunião agendada quando essa condição for escolhida."], [Check, "Sem duplicação", "Cada destinatário recebe uma execução por campanha."]].map(([I, t, d]) => { const Icon = I as typeof Check; return (
              <li key={t as string} className="flex gap-3 rounded-[10px] border p-4"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-primary"><Icon className="h-3.5 w-3.5" /></span><div><p className="text-[12px] font-semibold">{t as string}</p><p className="text-[10px] text-muted-foreground">{d as string}</p></div></li>); })}
          </ul>
        </Section>
        <Section title="Do disparo ao relacionamento">
          <p className="text-[13px] leading-relaxed text-muted-foreground">Cada envio entra na conversa do contato ou no histórico do grupo. Assim você valida a mensagem e acompanha a continuidade no mesmo lugar.</p>
          <p className="mt-4 rounded-[10px] border bg-accent/40 p-4 text-[11px] text-muted-foreground">Envios saem pela fila do WhatsApp, mesmo com a página fechada, e cada um é checado de novo na hora de sair.</p>
          <Button variant="secondary" size="sm" className="mt-4" asChild><Link to="/conversas"><MessageCircle className="h-4 w-4" />Abrir conversas</Link></Button>
        </Section>
      </div>
      <Dialog open={tplOpen} onOpenChange={setTplOpen}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Modelos de mensagem</DialogTitle></DialogHeader><TemplateLibrary scope="mensagem" title="Modelos de mensagem" /></DialogContent></Dialog>
      <Dialog open={newOpen} onOpenChange={setNewOpen}><DialogContent><DialogHeader><DialogTitle>Nova campanha</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (!name) return; const c = await save("campaigns", { name, target_type: type }, "Rascunho criado") as { id?: string }; setName(""); setNewOpen(false); if (c?.id) { setSel(c.id); setTab("campanhas"); } }}>
          <Input placeholder="Nome da campanha" value={name} onChange={(e) => setName(e.target.value)} />
          <NativeSelect value={type} onChange={(e) => setType(e.target.value)} className="w-full"><option value="contato">Contatos (privado)</option><option value="grupo">Grupos</option></NativeSelect>
          <Button type="submit" className="w-full">Criar rascunho</Button>
        </form></DialogContent></Dialog>
    </Page>
  );
}

function QuickAdd({ picked, setPicked, onCreate }: { picked: { id: string; name: string; hint: string }[]; setPicked: (v: { id: string; name: string; hint: string }[]) => void; onCreate: () => void }) {
  const tenant = useActiveTenant();
  const quick = useServerFn(sdrQuickLead);
  const qc = useQueryClient();
  const contacts = useRows({ table: "contacts", select: "id,name,company:companies(name)", order: "name", asc: true, limit: 1000 });
  const [v, setV] = useState({ recipient: "", name: "", company: "" });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const opts = (contacts.data?.rows ?? []).map((c) => ({ id: c.id as string, label: [c.name, (c.company as { name?: string } | null)?.name].filter(Boolean).join(" · ") }));
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const hit = opts.find((o) => o.label.toLowerCase() === v.recipient.trim().toLowerCase());
    setBusy(true);
    try {
      const r = await quick({ data: { tenantId: tenant.id, contactId: hit?.id ?? "", phone: hit ? "" : v.recipient, name: v.name, company: v.company, consent } });
      const label = hit?.label ?? (v.name || v.recipient);
      if (!picked.some((p) => p.id === r.id)) setPicked([...picked, { id: r.id, name: label.split(" · ")[0], hint: r.existing ? "Lead da base" : "Novo lead · autorização registrada" }]);
      toast.success(r.existing ? "Lead da base adicionado à seleção" : "Lead cadastrado e adicionado à seleção");
      setV({ recipient: "", name: "", company: "" }); setConsent(false); qc.invalidateQueries({ queryKey: ["rows"] });
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Section className="mb-6" title="Adicionar número ou lead" subtitle="Escolha alguém da base ou cadastre um novo número aqui." actions={<Badge tone="blue">Mesmo cadastro do CRM</Badge>}>
      <form onSubmit={add}>
        <div className="grid items-end gap-3 md:grid-cols-[2fr_1fr_1fr_auto]">
          <label className="text-[12px]"><span className="mb-1.5 block text-muted-foreground">Número de WhatsApp ou lead</span><Input list="sdr-lead-options" value={v.recipient} onChange={(e) => setV({ ...v, recipient: e.target.value })} placeholder="(11) 99999-9999 ou nome do lead" autoComplete="off" required /></label>
          <label className="text-[12px]"><span className="mb-1.5 block text-muted-foreground">Nome (opcional)</span><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
          <label className="text-[12px]"><span className="mb-1.5 block text-muted-foreground">Empresa (opcional)</span><Input value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} /></label>
          <Button type="submit" disabled={busy}><Plus className="h-4 w-4" />Adicionar</Button>
        </div>
        <datalist id="sdr-lead-options">{opts.map((o) => <option key={o.id} value={o.label} />)}</datalist>
        <label className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground"><Checkbox checked={consent} onCheckedChange={(x) => setConsent(!!x)} />Autorização de contato registrada para o novo número.</label>
        <p className="mt-2 text-[11px] text-muted-foreground">Cadastros existentes mantêm a preferência atual. Nenhuma mensagem é enviada ao adicionar.</p>
      </form>
      {picked.length > 0 && (
        <div className="mt-5 border-t pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[12px] font-semibold">{picked.length} selecionado(s)</p><Button size="sm" variant="secondary" onClick={onCreate}><Send className="h-4 w-4" />Criar campanha com selecionados</Button></div>
          <div className="flex flex-wrap gap-2.5">{picked.map((p) => (
            <div key={p.id} className="flex max-w-full items-center gap-2.5 rounded-[11px] border bg-accent/40 px-3 py-2.5">
              <Initials name={p.name} className="h-7 w-7 text-[10px]" />
              <div className="min-w-0"><p className="truncate text-[12px] font-semibold">{p.name}</p><p className="text-[10px] text-muted-foreground">{p.hint}</p></div>
              <button type="button" aria-label={`Remover ${p.name}`} onClick={() => setPicked(picked.filter((x) => x.id !== p.id))} className="flex h-6 w-6 items-center justify-center rounded-md border bg-card"><X className="h-3 w-3" /></button>
            </div>))}</div>
        </div>
      )}
    </Section>
  );
}

function OutboxHistory() {
  const [status, setStatus] = useState("");
  const q = useRows({ table: "outbox", order: "created_at", limit: 300, eq: status ? { status } : undefined });
  return (
    <Card actions={<NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">Todos</option>{["pendente", "enviando", "enviado", "suprimido", "falhou", "incerto", "cancelado"].map((s) => <option key={s}>{s}</option>)}</NativeSelect>} title={`${q.data?.total ?? 0} envios`}>
      {!q.data?.rows.length ? <EmptyState title="Nada na fila" /> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr><th>Criado</th><th>Tipo</th><th>Destino</th><th>Mensagem</th><th>Status</th><th>Detalhe</th></tr></thead>
          <tbody>{q.data.rows.map((o) => <tr key={o.id} className="border-t align-top"><td className="py-1">{fmtDT(o.created_at)}</td><td>{o.kind}</td><td>{String(o.target).replace(/\d(?=\d{4})/g, "•")}</td><td className="max-w-72 truncate">{(o.payload as { text?: string }).text}</td><td><Pill tone={o.status === "enviado" ? "ok" : ["falhou", "incerto"].includes(o.status) ? "danger" : "muted"}>{o.status}</Pill></td><td className="max-w-56 truncate text-xs">{o.error}</td></tr>)}</tbody></table></div>
      )}
    </Card>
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

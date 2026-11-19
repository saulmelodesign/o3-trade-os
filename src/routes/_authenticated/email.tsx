import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Mail, Monitor, Plus, Search, Settings, Smartphone, Workflow } from "lucide-react";
import { Badge, Banner, Page, PageHeading, Section, StatGrid } from "@/components/revenue/page";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import {
  cancelEmailCampaign, searchEmailLeads, confirmEmailCampaign, createEmailCampaign, emailOverview, installEmailPresets, processEmailsNow,
  reviewEmailCampaign, saveEmailSender, saveEmailTemplate,
} from "@/lib/email.functions";
import { EMAIL_VARS, renderSimpleEmail, renderVars, sanitizeEmailHtml, type SimpleEmail } from "@/lib/email-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/email")({
  head: () => ({
    meta: [
      { title: "E-mail — Azify Revenue" },
      { name: "description", content: "Modelos, campanhas e envios de e-mail com consentimento e descadastro." },
      { property: "og:title", content: "E-mail — Azify Revenue" },
      { property: "og:description", content: "Modelos, campanhas e envios de e-mail com consentimento e descadastro." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmailPage,
});

const STATUS_LABEL: Record<string, string> = { pendente: "na fila", enviando: "enviando", aceito: "aceito pelo Resend", entregue: "entregue", devolvido: "devolvido", reclamacao: "reclamação", falhou: "falhou", suprimido: "fora (sem permissão)", bloqueado: "bloqueado", cancelado: "cancelado", rascunho: "rascunho" };
const tone = (s: string) => (s === "entregue" || s === "aceito" ? "ok" : ["falhou", "devolvido", "reclamacao", "bloqueado"].includes(s) ? "danger" : "muted") as "ok" | "danger" | "muted";

function EmailPage() {
  const tenant = useActiveTenant();
  const fn = useServerFn(emailOverview);
  const q = useQuery({ queryKey: ["email", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const run = useAction();
  const now = useServerFn(processEmailsNow);
  const [tab, setTab] = useState("campanhas");
  const [showSender, setShowSender] = useState(false);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [search, setSearch] = useState("");
  if (q.isLoading) return <Page><LoadingState /></Page>;
  if (q.error || !q.data) return <Page><ErrorState message={(q.error as Error)?.message ?? "Erro"} /></Page>;
  const d = q.data;
  if (editing) {
    const t = d.templates.find((x) => x.id === editing) ?? null;
    return (
      <Page>
        <PageHeading title={t ? `Editar e-mail · ${t.name}` : "Criar e-mail"} subtitle="Edite à esquerda; a prévia ao lado mostra exatamente o que o contato recebe." actions={<Button variant="outline" size="sm" onClick={() => setEditing(null)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>} />
        <Editor key={`${editing}-${t?.current_version ?? 0}`} tpl={t} onSaved={(id) => setEditing(id)} />
      </Page>
    );
  }
  const marketing = d.templates.filter((t) => t.kind === "marketing");
  const ops = d.templates.filter((t) => t.kind !== "marketing");
  const camps = d.campaigns.filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <Page>
      <PageHeading title="E-mail" subtitle="Marketing e transacionais com contexto, no mesmo cadastro do lead."
        actions={<><Button size="sm" variant="outline" onClick={() => setShowSender(!showSender)}><Settings className="mr-1 h-4 w-4" />Configurar Resend</Button><Button size="sm" onClick={() => setEditing("new")}><Plus className="mr-1 h-4 w-4" />Novo e-mail</Button></>} />
      <Banner icon={Mail} title={d.sender.verified ? "Envios liberados" : "Modo teste"} text={d.sender.verified ? "Marketing só para quem aceitou; descadastro incluído em todo e-mail." : "Até verificar o domínio no Resend, só o destinatário de teste recebe. Os demais ficam bloqueados com o motivo."} action={<Button size="sm" variant="ghost" onClick={() => run(now({ data: { tenantId: tenant.id } }), (r) => `${r.processed} envios processados`)}>Processar fila</Button>} />
      {showSender && <SenderCard sender={d.sender} />}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList><TabsTrigger value="campanhas">Campanhas</TabsTrigger><TabsTrigger value="modelos">Modelos</TabsTrigger><TabsTrigger value="transacionais">Transacionais</TabsTrigger><TabsTrigger value="envios">Envios</TabsTrigger></TabsList>
        <TabsContent value="campanhas" className="space-y-4 pt-4">
          <div className="flex items-center gap-3"><div className="relative w-72"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" placeholder="Buscar campanha…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar campanhas" /></div><span className="text-xs text-muted-foreground">{camps.length} comunicações</span></div>
          <Campaigns campaigns={camps} templates={d.templates} />
        </TabsContent>
        <TabsContent value="modelos" className="pt-4"><TemplateGrid list={marketing} onOpen={setEditing} empty="Nenhum modelo salvo. Crie um e-mail e salve como modelo." /></TabsContent>
        <TabsContent value="transacionais" className="pt-4"><OpsTemplates list={ops} onOpen={setEditing} /></TabsContent>
        <TabsContent value="envios" className="pt-4">
          <StatGrid items={[{ label: "Descadastrados", value: d.suppressions.descadastro ?? 0, icon: Mail }, { label: "Devolvidos", value: d.suppressions.devolucao ?? 0, icon: Mail }, { label: "Reclamações", value: d.suppressions.reclamacao ?? 0, icon: Mail }, { label: "Últimos envios", value: d.recipients.length, icon: Mail }]} />
          <Section title="Últimos envios" className="mt-4">
            {!d.recipients.length ? <p className="text-sm text-muted-foreground">Nenhum envio ainda.</p> : (
              <ul className="divide-y text-sm">{d.recipients.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><span className="font-medium">{(r.contact as { name: string } | null)?.name ?? r.email}</span> <span className="text-xs text-muted-foreground">{r.email} · {r.kind === "marketing" ? "marketing" : "operação"}{r.purpose ? ` · ${r.purpose}` : ""}</span></span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">{fmtDT(r.created_at)} <Pill tone={tone(r.status)}>{STATUS_LABEL[r.status] ?? r.status}</Pill></span>
                  {r.reason && <p className="w-full text-xs text-muted-foreground">{r.reason}</p>}
                </li>))}</ul>
            )}
            <p className="mt-2 text-xs text-muted-foreground">“Aceito” = o Resend recebeu; “entregue” só aparece com a confirmação do Resend.</p>
          </Section>
        </TabsContent>
      </Tabs>
    </Page>
  );
}

function TemplateGrid({ list, onOpen, empty }: { list: Tpl[]; onOpen: (id: string) => void; empty: string }) {
  if (!list.length) return <Section><p className="text-sm text-muted-foreground">{empty}</p></Section>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((t) => {
      const v = t.versions.find((x) => x.version === t.current_version);
      return (
        <article key={t.id} className="rounded-[14px] border bg-card p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Mail className="h-4 w-4" /></span>
          <h3 className="mt-4 font-semibold">{t.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{v?.mode === "html" ? "HTML personalizado" : "Modelo simples com imagem de cabeçalho"} · v{t.current_version}</p>
          {v?.subject && <p className="mt-1 truncate text-xs text-muted-foreground">Assunto: {v.subject}</p>}
          <Button size="sm" variant="secondary" className="mt-5" onClick={() => onOpen(t.id)}>Usar modelo</Button>
        </article>);
    })}</div>
  );
}

function OpsTemplates({ list, onOpen }: { list: Tpl[]; onOpen: (id: string) => void }) {
  const tenant = useActiveTenant();
  const install = useServerFn(installEmailPresets);
  const run = useAction();
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => run(install({ data: { tenantId: tenant.id } }), (r) => r.installed ? `${r.installed} modelos instalados` : "Modelos já instalados")}>Instalar modelos de operação</Button></div>
      <div className="grid gap-4 sm:grid-cols-2">{list.map((t) => (
        <article key={t.id} className="rounded-[14px] border bg-card p-5">
          <div className="flex items-center justify-between"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Workflow className="h-4 w-4" /></span><Badge tone="purple">Transacional</Badge></div>
          <h3 className="mt-4 font-semibold">{t.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t.purpose ?? "Disparado por uma ação do contato"}</p>
          <Button size="sm" variant="secondary" className="mt-5" onClick={() => onOpen(t.id)}>Editar modelo</Button>
        </article>))}
        {!list.length && <Section><p className="text-sm text-muted-foreground">Instale os modelos de operação (confirmação de reunião, lembrete, inscrição, atendimento).</p></Section>}
      </div>
    </div>
  );
}

function SenderCard({ sender }: { sender: { from: string | null; verified: boolean; detail: string; configured: boolean; webhook: boolean } }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveEmailSender);
  const run = useAction();
  const [from, setFrom] = useState(sender.from ?? "");
  return (
    <Card title="Remetente" actions={<Pill tone={sender.verified ? "ok" : "danger"}>{sender.verified ? "domínio verificado" : "modo teste"}</Pill>}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Input className="max-w-sm" placeholder="Azify <contato@azify.com>" value={from} onChange={(e) => setFrom(e.target.value)} disabled={tenant.role !== "admin"} aria-label="Remetente" />
        {tenant.role === "admin" && <Button size="sm" variant="outline" onClick={() => run(save({ data: { tenantId: tenant.id, from } }), (r) => r.detail)}>Salvar e verificar</Button>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{sender.detail}. {sender.verified ? "Envios a clientes liberados." : "Até verificar o domínio no Resend, só o destinatário de teste recebe; os demais ficam “bloqueados” com o motivo."} {sender.configured ? "" : "Conexão Resend ausente. "}{sender.webhook ? "Status de entrega ativo." : "Status de entrega (webhook) ainda não configurado."}</p>
    </Card>
  );
}

type Tpl = { id: string; name: string; kind: string; purpose: string | null; current_version: number; versions: { version: number; mode: string; subject: string; preheader: string | null; blocks: unknown; html: string | null; created_at: string }[] };
function Editor({ tpl, onSaved }: { tpl: Tpl | null; onSaved: (id: string) => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveEmailTemplate);
  const qc = useQueryClient();
  const run = useAction();
  const v = tpl?.versions.find((x) => x.version === tpl.current_version);
  const [name, setName] = useState(tpl?.name ?? "");
  const [kind, setKind] = useState(tpl?.kind ?? "marketing");
  const [mode, setMode] = useState<"simple" | "html">((v?.mode as "simple" | "html") ?? "simple");
  const [subject, setSubject] = useState(v?.subject ?? "");
  const [preheader, setPreheader] = useState(v?.preheader ?? "");
  const [b, setB] = useState<SimpleEmail>((v?.blocks as SimpleEmail) ?? { title: "", text: "Olá, {{primeiro_nome}}.\n\n", footer: "Azify · Você recebe este e-mail porque aceitou nossas comunicações." });
  const [html, setHtml] = useState(v?.html ?? "");
  const [device, setDevice] = useState<"desk" | "mob">("desk");
  const preview = useMemo(() => renderVars(mode === "html" ? sanitizeEmailHtml(html) : renderSimpleEmail(b, preheader), { nome: "Ana Souza", primeiro_nome: "Ana", empresa: "Empresa Exemplo", link_descadastro: "#" }), [mode, html, b, preheader]);
  const set = (k: keyof SimpleEmail) => (e: { target: { value: string } }) => setB({ ...b, [k]: e.target.value });
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card title={tpl ? `Editar · v${tpl.current_version}` : "Novo modelo"}>
        <div className="grid gap-2 text-sm">
          <Input placeholder="Nome interno" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome interno" />
          <div className="flex gap-2">
            <NativeSelect value={kind} onChange={(e) => setKind(e.target.value)} disabled={!!tpl?.purpose} aria-label="Tipo"><option value="marketing">Marketing (exige aceite)</option><option value="transacional">Operação (sem promoção)</option></NativeSelect>
            <div className="flex rounded-lg border p-0.5 text-xs">
              <button type="button" className={`rounded-md px-3 py-1.5 ${mode === "simple" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setMode("simple")}>Editor simples</button>
              <button type="button" className="rounded-md px-3 py-1.5" onClick={() => { setHtml(renderSimpleEmail(b, preheader)); setMode("html"); }}>Gerar HTML</button>
              <button type="button" className={`rounded-md px-3 py-1.5 ${mode === "html" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setMode("html")}>Editar HTML</button>
            </div>
          </div>
          <Input placeholder="Assunto" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Assunto" />
          <Input placeholder="Pré-cabeçalho (texto de prévia)" value={preheader ?? ""} onChange={(e) => setPreheader(e.target.value)} aria-label="Pré-cabeçalho" />
          {mode === "simple" ? (
            <>
              <div className="flex gap-2"><Input placeholder="https://… imagem do topo" value={b.headerImage ?? ""} onChange={set("headerImage")} aria-label="Imagem do topo" /><Input placeholder="Descrição da imagem" value={b.headerAlt ?? ""} onChange={set("headerAlt")} aria-label="Descrição da imagem" /></div>
              <Input placeholder="Título" value={b.title ?? ""} onChange={set("title")} aria-label="Título" />
              <Textarea rows={7} placeholder="Texto" value={b.text ?? ""} onChange={set("text")} aria-label="Texto" />
              <div className="flex gap-2"><Input placeholder="Texto do botão" value={b.buttonLabel ?? ""} onChange={set("buttonLabel")} aria-label="Texto do botão" /><Input placeholder="https://… link do botão" value={b.buttonUrl ?? ""} onChange={set("buttonUrl")} aria-label="Link do botão" /></div>
              <Input placeholder="Rodapé" value={b.footer ?? ""} onChange={set("footer")} aria-label="Rodapé" />
            </>
          ) : <Textarea rows={14} className="font-mono text-xs" value={html} onChange={(e) => setHtml(e.target.value)} placeholder="<table>…</table>" aria-label="HTML" />}
          <p className="text-xs text-muted-foreground">Variáveis permitidas: {EMAIL_VARS.map((x) => `{{${x}}}`).join(", ")}. Scripts, formulários e iframes são removidos.</p>
          <Button size="sm" onClick={async () => { const r = await run(save({ data: { tenantId: tenant.id, id: tpl?.id, name, kind, mode, subject, preheader, blocks: b, html } }), (x) => `Salvo como versão ${x.version}`); if (r) { qc.invalidateQueries({ queryKey: ["email"] }); onSaved(r.id); } }}>Salvar nova versão</Button>
        </div>
      </Card>
      <Card className="xl:sticky xl:top-4" title="Prévia" actions={<div className="flex gap-1"><Button size="sm" variant={device === "desk" ? "default" : "ghost"} aria-label="Computador" onClick={() => setDevice("desk")}><Monitor className="h-4 w-4" /></Button><Button size="sm" variant={device === "mob" ? "default" : "ghost"} aria-label="Celular" onClick={() => setDevice("mob")}><Smartphone className="h-4 w-4" /></Button></div>}>
        <p className="mb-2 text-xs text-muted-foreground">Assunto: <span className="font-medium text-foreground">{renderVars(subject, { primeiro_nome: "Ana", nome: "Ana Souza", empresa: "Empresa Exemplo" }, false) || "—"}</span></p>
        <div className="flex justify-center rounded-lg bg-muted p-2">
          <iframe title="Prévia do e-mail" sandbox="" srcDoc={preview} className="h-[560px] rounded border bg-card" style={{ width: device === "desk" ? "100%" : 375 }} />
        </div>
      </Card>
    </div>
  );
}

type Lead = { id: string; name: string; company: string; email: string };
function LeadPicker({ picked, setPicked }: { picked: Lead[]; setPicked: (l: Lead[]) => void }) {
  const tenant = useActiveTenant();
  const search = useServerFn(searchEmailLeads);
  const [q, setQ] = useState("");
  const res = useQuery({ queryKey: ["email-leads", tenant.id, q], queryFn: () => search({ data: { tenantId: tenant.id, q } }), staleTime: 30_000 });
  const has = (id: string) => picked.some((p) => p.id === id);
  return (
    <div className="space-y-2">
      {picked.length > 0 && <div className="flex flex-wrap gap-1.5">{picked.map((p) => <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs text-primary">{p.name || p.email}<button type="button" aria-label={`Remover ${p.name || p.email}`} onClick={() => setPicked(picked.filter((x) => x.id !== p.id))} className="ml-0.5 opacity-70 hover:opacity-100">×</button></span>)}<span className="text-xs text-muted-foreground">{picked.length} selecionado(s)</span></div>}
      <Input placeholder="Buscar por nome ou e-mail…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar leads" className="max-w-sm" />
      <div className="max-h-56 max-w-xl overflow-y-auto rounded-lg border">
        {(res.data ?? []).length === 0 ? <p className="p-3 text-sm text-muted-foreground">{res.isLoading ? "Carregando…" : "Nenhum lead com e-mail encontrado."}</p> :
          (res.data ?? []).map((l) => <label key={l.id} className="flex cursor-pointer items-center gap-2 border-b px-3 py-2 text-sm last:border-0 hover:bg-muted/50">
            <input type="checkbox" checked={has(l.id)} onChange={() => setPicked(has(l.id) ? picked.filter((x) => x.id !== l.id) : picked.length >= 200 ? picked : [...picked, l])} />
            <span className="flex-1 truncate"><span className="font-medium">{l.name || "Sem nome"}</span> <span className="text-muted-foreground">· {l.email}{l.company ? ` · ${l.company}` : ""}</span></span>
          </label>)}
      </div>
    </div>
  );
}

type Camp = { id: string; name: string; status: string; scheduled_at: string | null; created_at: string; template_id: string | null; counts: Record<string, number> };
function Campaigns({ campaigns, templates }: { campaigns: Camp[]; templates: Tpl[] }) {
  const tenant = useActiveTenant();
  const create = useServerFn(createEmailCampaign);
  const review = useServerFn(reviewEmailCampaign);
  const confirm = useServerFn(confirmEmailCampaign);
  const cancel = useServerFn(cancelEmailCampaign);
  const run = useAction();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: "", templateId: "", lifecycle: "" });
  const [mode, setMode] = useState<"seg" | "pick">("seg");
  const [picked, setPicked] = useState<Lead[]>([]);
  const [rev, setRev] = useState<Record<string, { total: number; eligible: number; excluded: Record<string, number> }>>({});
  const [when, setWhen] = useState<Record<string, string>>({});
  const marketing = templates.filter((t) => t.kind === "marketing" && t.current_version);
  return (
    <div className="space-y-4">
      <Card title="Nova campanha">
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const audience = mode === "pick" ? { contactIds: picked.map((p) => p.id) } : { lifecycle: f.lifecycle }; const r = await run(create({ data: { tenantId: tenant.id, name: f.name, templateId: f.templateId, audience } }), "Rascunho criado"); if (r) { setF({ name: "", templateId: "", lifecycle: "" }); setPicked([]); qc.invalidateQueries({ queryKey: ["email"] }); } }}>
          <div className="flex flex-wrap gap-2">
            <Input className="w-56" placeholder="Nome da campanha" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required aria-label="Nome da campanha" />
            <NativeSelect value={f.templateId} onChange={(e) => setF({ ...f, templateId: e.target.value })} aria-label="Modelo"><option value="">Modelo de marketing…</option>{marketing.map((t) => <option key={t.id} value={t.id}>{t.name} (v{t.current_version})</option>)}</NativeSelect>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Destinatários</p>
            <div className="mb-2 inline-flex rounded-lg border p-0.5" role="tablist">
              {([["seg", "Segmento"], ["pick", "Escolher leads"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`rounded-md px-3 py-1 text-sm ${mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}
            </div>
            {mode === "seg" ? (
              <div className="flex flex-wrap gap-1.5">
                {[["", "Todos"], ["lead", "Leads"], ["mql", "MQL"], ["sql", "SQL"], ["cliente", "Clientes"]].map(([v, l]) => <button key={v} type="button" aria-pressed={f.lifecycle === v} onClick={() => setF({ ...f, lifecycle: v })} className={`rounded-full border px-3 py-1 text-sm ${f.lifecycle === v ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}
              </div>
            ) : <LeadPicker picked={picked} setPicked={setPicked} />}
            <p className="mt-1.5 text-xs text-muted-foreground">Quem não autorizou ou se descadastrou fica de fora automaticamente.</p>
          </div>
          <Button size="sm" type="submit" disabled={!f.templateId || (mode === "pick" && !picked.length)}>Criar rascunho</Button>
        </form>
      </Card>
      {campaigns.map((c) => {
        const r = rev[c.id];
        const done = Object.entries(c.counts);
        return (
          <Card key={c.id} title={c.name} actions={<Pill tone={c.status === "concluida" ? "ok" : c.status === "cancelada" ? "danger" : "primary"}>{c.status}</Pill>}>
            {c.status === "rascunho" ? (
              <div className="space-y-2 text-sm">
                <Button size="sm" variant="outline" onClick={async () => { const x = await run(review({ data: { tenantId: tenant.id, id: c.id } })); if (x) setRev({ ...rev, [c.id]: x }); }}>Revisar público</Button>
                {r && <div className="rounded-lg border p-3"><p><span className="font-semibold">{r.eligible}</span> de {r.total} podem receber.</p>{Object.entries(r.excluded).map(([k, n]) => <p key={k} className="text-xs text-muted-foreground">{n} fora: {k}</p>)}
                  <div className="mt-2 flex flex-wrap items-center gap-2"><Input type="datetime-local" className="w-56" value={when[c.id] ?? ""} onChange={(e) => setWhen({ ...when, [c.id]: e.target.value })} aria-label="Agendar para" /><Button size="sm" disabled={!r.eligible} onClick={async () => { if (!window.confirm(`Confirmar envio para ${r.eligible} pessoas?`)) return; await run(confirm({ data: { tenantId: tenant.id, id: c.id, scheduledAt: when[c.id] || null } }), (x) => `${x.queued} na fila · ${x.suppressed} fora`); qc.invalidateQueries({ queryKey: ["email"] }); }}>{when[c.id] ? "Agendar" : "Confirmar envio"}</Button></div></div>}
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <p className="text-xs text-muted-foreground">{c.scheduled_at ? `Envio a partir de ${fmtDT(c.scheduled_at)}` : ""}</p>
                <div className="flex flex-wrap gap-1">{done.map(([s, n]) => <Pill key={s} tone={tone(s)}>{STATUS_LABEL[s] ?? s}: {n}</Pill>)}</div>
                {(c.status === "agendada" || c.status === "enviando") && <Button size="sm" variant="ghost" onClick={async () => { await run(cancel({ data: { tenantId: tenant.id, id: c.id } }), "Campanha cancelada"); qc.invalidateQueries({ queryKey: ["email"] }); }}>Cancelar pendentes</Button>}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

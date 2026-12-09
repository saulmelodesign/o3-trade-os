import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Mail, Monitor, Plus, Save, Search, Settings, Smartphone, Sparkles, Workflow } from "lucide-react";
import { toast } from "sonner";
import { AudienceForm, CreateEmailWithAI, TestEmailButton } from "@/components/revenue/email-audience";
import { AbTestCard, SavedListsTab } from "@/components/revenue/email-lists";
import type { AbConfig } from "@/lib/engagement-core";
import { Badge, Banner, Page, PageHeading, Section, StatGrid } from "@/components/revenue/page";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import {
  campaignPreview, requestEmailOptin, cancelEmailCampaign, searchEmailLeads, confirmEmailCampaign, createEmailCampaign, emailOverview, installEmailPresets, processEmailsNow,
  emailDomainHealth, reviewEmailCampaign, saveEmailSender, testEmailSender, saveEmailTemplate, updateEmailCampaign, sendTemplateTest,
} from "@/lib/email.functions";
import { getBrand } from "@/lib/brand.functions";
import { DEFAULT_BRAND, EMAIL_LOGO_PATH, EMAIL_ORIGIN, EMAIL_VARS, pct, renderSimpleEmail, renderVars, sanitizeEmailHtml, normalizeAudience, type CampaignAudience, type CampaignMetrics, type SimpleEmail } from "@/lib/email-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { Card, NativeSelect, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/email")({
  head: () => ({
    meta: [
      { title: "E-mail — O3 Trade OS" },
      { name: "description", content: "Modelos, campanhas e envios de e-mail com consentimento e descadastro." },
      { property: "og:title", content: "E-mail — O3 Trade OS" },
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
  const [flow, setFlow] = useState<Flow | null>(null);
  const [search, setSearch] = useState("");
  if (q.isLoading) return <Page><LoadingState /></Page>;
  if (q.error || !q.data) return <Page><ErrorState message={(q.error as Error)?.message ?? "Erro"} /></Page>;
  const d = q.data;
  if (flow) return <EmailFlow key={flow.key} initial={flow} templates={d.templates} campaigns={d.campaigns as Camp[]} onExit={(toList) => { setFlow(null); if (toList) setTab("campanhas"); }} />;
  if (editing) return <TemplateEditPage key={editing} tpl={d.templates.find((x) => x.id === editing) ?? null} onSaved={setEditing} onBack={() => setEditing(null)} />;
  const marketing = d.templates.filter((t) => t.kind === "marketing");
  const ops = d.templates.filter((t) => t.kind !== "marketing");
  const camps = d.campaigns.filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <Page>
      <PageHeading title="E-mail" subtitle="Marketing e transacionais com contexto, no mesmo cadastro do lead."
        actions={<><Button size="sm" variant="outline" onClick={() => setShowSender(!showSender)}><Settings className="mr-1 h-4 w-4" />Configurar Resend</Button><Button size="sm" onClick={() => setFlow(newFlow("write", null))}><Plus className="mr-1 h-4 w-4" />Novo e-mail</Button></>} />
      <Banner icon={Mail} title={d.sender.verified ? "Envios liberados" : "Modo teste"} text={d.sender.verified ? "Marketing só para quem aceitou; descadastro incluído em todo e-mail." : "Até verificar o domínio no Resend, só o destinatário de teste recebe. Os demais ficam bloqueados com o motivo."} action={<Button size="sm" variant="ghost" onClick={() => run(now({ data: { tenantId: tenant.id } }), (r) => `${r.processed} envios processados`)}>Processar fila</Button>} />
      {showSender && <SenderCard sender={d.sender} />}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList><TabsTrigger value="campanhas">Campanhas</TabsTrigger><TabsTrigger value="modelos">Modelos</TabsTrigger><TabsTrigger value="listas">Listas</TabsTrigger><TabsTrigger value="transacionais">Transacionais</TabsTrigger><TabsTrigger value="envios">Envios</TabsTrigger></TabsList>
        <TabsContent value="listas" className="pt-4"><SavedListsTab /></TabsContent>
        <TabsContent value="campanhas" className="space-y-4 pt-4">
          <div className="flex items-center gap-3"><div className="relative w-72"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" placeholder="Buscar campanha…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar campanhas" /></div><span className="text-xs text-muted-foreground">{camps.length} comunicações</span></div>
          <Campaigns webhook={d.sender.webhook} campaigns={camps} onContinue={(c) => setFlow(newFlow("review", c.template_id, c.id))} onNew={() => setFlow(newFlow("write", null))} />
        </TabsContent>
        <TabsContent value="modelos" className="pt-4"><TemplateGrid list={marketing} onOpen={(id) => setFlow(newFlow("write", id))} onEdit={setEditing} empty="Nenhum modelo salvo. Crie um e-mail e salve como modelo." /></TabsContent>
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

function TemplateGrid({ list, onOpen, onEdit, empty }: { list: Tpl[]; onOpen: (id: string) => void; onEdit: (id: string) => void; empty: string }) {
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
          <div className="mt-5 flex gap-2"><Button size="sm" variant="secondary" onClick={() => onOpen(t.id)}>Usar modelo</Button><Button size="sm" variant="outline" onClick={() => onEdit(t.id)}>Editar modelo</Button></div>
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

export function SenderSettings(){
 const t=useActiveTenant(),fn=useServerFn(emailOverview);
 const q=useQuery({queryKey:['email-overview',t.id],queryFn:()=>fn({data:{tenantId:t.id}})});
 return q.data?<SenderCard sender={q.data.sender}/>:q.error?<p role="alert">Não foi possível consultar o remetente.</p>:<LoadingState/>;
}
function SenderCard({ sender }: { sender: { from: string | null; replyTo?: string | null; verified: boolean; state: string; detail: string; configured: boolean; webhook: boolean; webhookUrl: string } }) {
  const tenant = useActiveTenant();
  const save = useServerFn(saveEmailSender);
  const test = useServerFn(testEmailSender);
  const healthFn = useServerFn(emailDomainHealth);
  const run = useAction();
  const [from, setFrom] = useState(sender.from ?? "");
  const [replyTo, setReplyTo] = useState(sender.replyTo ?? "");
  const health = useQuery({ queryKey: ["email-dns", tenant.id, sender.from], queryFn: () => healthFn({ data: { tenantId: tenant.id } }), staleTime: 5 * 60_000 });
  const admin = tenant.role === "admin";
  const DOT = { ok: "bg-success", warn: "bg-warning", fail: "bg-destructive" } as const;
  return (
    <Card title="Remetente e entregabilidade" actions={<Pill tone={sender.verified ? "ok" : sender.state === "no_permission" ? "warn" : "danger"}>{sender.verified ? "envio liberado" : sender.state === "no_permission" ? "verificação não consultada" : "modo teste"}</Pill>}>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium">Remetente<Input placeholder="O3 Trade <contato@o3trade.com>" value={from} onChange={(e) => setFrom(e.target.value)} disabled={!admin} /></label>
        <label className="grid gap-1 text-xs font-medium">Responder para (caixa real)<Input type="email" placeholder="contato@o3trade.com" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} disabled={!admin} /></label>
      </div>
      {admin && <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => run(save({ data: { tenantId: tenant.id, from, replyTo } }), (r) => r.detail)}>Salvar</Button>
        <Button size="sm" variant="ghost" onClick={() => run(test({ data: { tenantId: tenant.id } }), (r) => r.detail)}>Testar remetente</Button>
      </div>}
      <p className="mt-2 text-xs text-muted-foreground">{sender.detail}. {sender.verified ? "Envios a clientes liberados." : "Até confirmar o remetente, só o destinatário de teste recebe; os demais ficam “bloqueados” com o motivo."} Use um “responder para” que alguém lê: endereços noreply sem resposta pioram a reputação.</p>
      <div className="mt-4 rounded-xl border bg-muted/30 p-3 text-xs">
        <p className="font-semibold">Eventos de entrega · {sender.webhook ? "segredo configurado" : "aguardando configuração"}</p>
        <p className="mt-1 text-muted-foreground">No Resend, cadastre um webhook para email.delivered, email.bounced, email.complained, email.opened e email.clicked. Copie o segredo de assinatura para RESEND_WEBHOOK_SECRET nas variáveis do servidor.</p>
        <p className="mt-2 break-all font-mono text-[11px]">{sender.webhookUrl}</p>
        <p className="mt-2 text-muted-foreground">Aberturas e cliques dependem também do rastreamento ativado no domínio no Resend. O webhook registra os eventos; o indicador pode permanecer zero quando o destinatário bloqueia imagens ou o rastreamento está desligado.</p>
      </div>
      <div className="mt-4 border-t pt-3">
        <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Autenticação do domínio {health.data?.domain && <span className="font-normal text-muted-foreground">· {health.data.domain}</span>}</h3>
          <Button size="sm" variant="ghost" onClick={() => health.refetch()} disabled={health.isFetching}>{health.isFetching ? "Verificando…" : "Verificar de novo"}</Button></div>
        {health.isLoading ? <p className="text-xs text-muted-foreground">Consultando DNS…</p> : !health.data?.checks.length ? <p className="text-xs text-muted-foreground">Configure o remetente para verificar o domínio.</p> : (
          <ul className="space-y-2">{health.data.checks.map((c) => (
            <li key={c.key} className="text-xs"><p className="flex items-center gap-2"><span aria-hidden className={`h-2 w-2 rounded-full ${DOT[c.state]}`} /><span className="font-medium">{c.label}</span><span className="sr-only">{c.state === "ok" ? "ok" : c.state === "warn" ? "atenção" : "falta"}</span><span className="text-muted-foreground">{c.detail}</span></p>
              {c.fix && <p className="ml-4 mt-0.5 font-mono text-[11px] text-foreground/80">{c.fix}</p>}</li>))}</ul>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">Confira a autenticação de envio, DKIM e DMARC no painel do Resend. O MX de recebimento do domínio é separado do envio. Dica: use subdomínios diferentes para transacionais e marketing; o rastreamento de cliques em transacionais pode afetar a entrega.</p>
      </div>
    </Card>
  );
}

type Tpl = { id: string; name: string; kind: string; purpose: string | null; current_version: number; versions: { version: number; mode: string; subject: string; preheader: string | null; blocks: unknown; html: string | null; created_at: string }[] };
type FlowHooks = { register: (save: () => Promise<string | null>) => void; onNext?: () => void };
function Editor({ tpl, onSaved, flow, forceMarketing }: { tpl: Tpl | null; onSaved: (id: string) => void; flow?: FlowHooks; forceMarketing?: boolean }) {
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
  const [b, setB] = useState<SimpleEmail>((v?.blocks as SimpleEmail) ?? { label: "Comunicado O3 Trade", title: "", text: "Olá, {{primeiro_nome}}!\n\n", footer: "Você recebe este e-mail porque autorizou comunicações da O3 Trade." });
  const [html, setHtml] = useState(v?.html ?? "");
  const [device, setDevice] = useState<"desk" | "mob">("desk");
  const [ai, setAi] = useState(false);
  // salva só quando algo mudou: navegar entre etapas não cria versões vazias
  const snap = JSON.stringify([name, kind, mode, subject, preheader, b, html]);
  const saved = useRef(tpl ? snap : "");
  // id salvo nesta tela: o teste e a troca de etapa não criam um segundo modelo
  const savedId = useRef<string | null>(tpl?.id ?? null);
  const doSave = async (): Promise<string | null> => {
    if (savedId.current && saved.current === snap) return savedId.current;
    if (!subject.trim()) { toast.error("Escreva o assunto antes de continuar"); return null; }
    const r = await run(save({ data: { tenantId: tenant.id, id: savedId.current ?? undefined, name: name || subject || "E-mail", kind: forceMarketing ? "marketing" : kind, mode, subject, preheader, blocks: b, html } }));
    if (!r) return null;
    saved.current = snap;
    savedId.current = r.id;
    await qc.invalidateQueries({ queryKey: ["email"] });
    return r.id;
  };
  flow?.register(doSave);
  const brandFn = useServerFn(getBrand);
  const brandQ = useQuery({ queryKey: ["brand", tenant.id], queryFn: () => brandFn({ data: { tenantId: tenant.id } }), staleTime: 60_000 });
  const brand = brandQ.data?.brand;
  // logo padrão vem do próprio app na prévia; logo enviado já é URL pública
  const preview = useMemo(() => renderVars(mode === "html" ? sanitizeEmailHtml(html) : renderSimpleEmail(b, preheader, { brand, logoUrl: !brand || brand.logoUrl === DEFAULT_BRAND.logoUrl ? EMAIL_LOGO_PATH : brand.logoUrl }), { nome: "Ana Souza", primeiro_nome: "Ana", empresa: "Empresa Exemplo", link_descadastro: "#" }), [mode, html, b, preheader, brand]);
  const set = (k: keyof SimpleEmail) => (e: { target: { value: string } }) => setB({ ...b, [k]: e.target.value });
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <CreateEmailWithAI open={ai} onOpenChange={setAi} onApply={(r) => { setMode("simple"); setSubject(r.subject); setPreheader(r.preheader); setB({ ...b, ...Object.fromEntries(Object.entries(r.blocks).filter(([, v]) => v)) }); if (!name) setName(r.subject); toast.success("Rascunho criado pela IA. Revise antes de enviar."); }} />
      <Card title={tpl ? `Editar · v${tpl.current_version}` : "Novo e-mail"} actions={<Button size="sm" variant="outline" onClick={() => setAi(true)}><Sparkles className="mr-1 h-4 w-4 text-primary" />Criar com IA</Button>}>
        <div className="grid gap-2 text-sm">
          <Input placeholder="Nome interno" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome interno" />
          <div className="flex gap-2">
            <NativeSelect value={kind} onChange={(e) => setKind(e.target.value)} disabled={!!tpl?.purpose || forceMarketing} aria-label="Tipo"><option value="marketing">Marketing (exige aceite)</option><option value="transacional">Operação (sem promoção)</option></NativeSelect>
            <div className="flex rounded-lg border p-0.5 text-xs">
              <button type="button" className={`rounded-md px-3 py-1.5 ${mode === "simple" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setMode("simple")}>Editor simples</button>
              <button type="button" className="rounded-md px-3 py-1.5" onClick={() => { setHtml(renderSimpleEmail(b, preheader, { brand })); setMode("html"); }}>Gerar HTML</button>
              <button type="button" className={`rounded-md px-3 py-1.5 ${mode === "html" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setMode("html")}>Editar HTML</button>
            </div>
          </div>
          <Input placeholder="Assunto" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Assunto" />
          <Input placeholder="Pré-cabeçalho (texto de prévia)" value={preheader ?? ""} onChange={(e) => setPreheader(e.target.value)} aria-label="Pré-cabeçalho" />
          {mode === "simple" ? (
            <>
              <div className="flex gap-2"><Input placeholder="https://… imagem do topo" value={b.headerImage ?? ""} onChange={set("headerImage")} aria-label="Imagem do topo" /><Input placeholder="Descrição da imagem" value={b.headerAlt ?? ""} onChange={set("headerAlt")} aria-label="Descrição da imagem" /></div>
              <div className="flex gap-2"><Input className="w-48" placeholder="Etiqueta (ex.: Comunicado O3 Trade)" value={b.label ?? ""} onChange={set("label")} aria-label="Etiqueta" /><Input placeholder="Título" value={b.title ?? ""} onChange={set("title")} aria-label="Título" /></div>
              <Textarea rows={7} placeholder="Texto" value={b.text ?? ""} onChange={set("text")} aria-label="Texto" />
              <div className="flex gap-2"><Input placeholder="Texto do botão" value={b.buttonLabel ?? ""} onChange={set("buttonLabel")} aria-label="Texto do botão" /><Input placeholder="https://… link do botão" value={b.buttonUrl ?? ""} onChange={set("buttonUrl")} aria-label="Link do botão" /></div>
              <Input placeholder="Texto de “Precisa de ajuda?” (opcional)" value={b.help ?? ""} onChange={set("help")} aria-label="Texto de ajuda" />
              <Input placeholder="Rodapé" value={b.footer ?? ""} onChange={set("footer")} aria-label="Rodapé" />
            </>
          ) : <Textarea rows={14} className="font-mono text-xs" value={html} onChange={(e) => setHtml(e.target.value)} placeholder="<table>…</table>" aria-label="HTML" />}
          <p className="text-xs text-muted-foreground">Variáveis permitidas: {EMAIL_VARS.map((x) => `{{${x}}}`).join(", ")}. Scripts, formulários e iframes são removidos.</p>
          <div className="flex flex-wrap gap-2">
            {flow?.onNext ? <Button size="sm" onClick={flow.onNext}>Continuar para revisão →</Button>
              : <Button size="sm" onClick={async () => { const id = await doSave(); if (id) onSaved(id); }}>Salvar nova versão</Button>}
          </div>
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

/** Envia a versão atual do modelo (salvando antes o que mudou) para os e-mails escolhidos. */
function useSendTest(getTemplateId: () => Promise<string | null>) {
  const tenant = useActiveTenant();
  const fn = useServerFn(sendTemplateTest);
  const run = useAction();
  return async (to: string[]) => {
    const id = await getTemplateId();
    if (!id) return;
    await run(fn({ data: { tenantId: tenant.id, templateId: id, to } }), (x) => x.failed.length ? `Teste: ${x.reason}` : `Teste enviado para ${x.sent.join(", ")}`);
  };
}

function TemplateEditPage({ tpl, onSaved, onBack }: { tpl: Tpl | null; onSaved: (id: string) => void; onBack: () => void }) {
  const save = useRef<() => Promise<string | null>>(async () => tpl?.id ?? null);
  const sendTest = useSendTest(() => save.current());
  return (
    <Page>
      <PageHeading title={tpl ? `Editar e-mail · ${tpl.name}` : "Criar e-mail"} actions={<><Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button><TestEmailButton onSend={sendTest} /></>} />
      <Editor key={`${tpl?.id ?? "new"}-${tpl?.current_version ?? 0}`} tpl={tpl} onSaved={onSaved} flow={{ register: (f) => { save.current = f; } }} />
    </Page>
  );
}

type Step = "write" | "review" | "send";
type Flow = { key: string; step: Step; tplId: string | null; campaignId?: string };
const newFlow = (step: Step, tplId: string | null, campaignId?: string): Flow => ({ key: `${Date.now()}`, step, tplId, campaignId });
const STEPS: [Step, string][] = [["write", "Escrever"], ["review", "Revisar"], ["send", "Enviar agora ou agendar"]];
function Steps({ step, onGo, busy }: { step: Step; onGo: (s: Step) => void; busy: boolean }) {
  const cur = STEPS.findIndex(([k]) => k === step);
  return (
    <nav aria-label="Etapas" className="mb-4">
      <ol className="flex flex-wrap items-center gap-2 text-sm">
        {STEPS.map(([k, l], i) => (
          <li key={k} className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={() => onGo(k)} aria-current={k === step ? "step" : undefined} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-muted disabled:opacity-60">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${i <= cur ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{i + 1}</span>
              <span className={k === step ? "font-semibold" : "text-muted-foreground"}>{l}</span>
            </button>
            {i < STEPS.length - 1 && <span className="text-muted-foreground" aria-hidden>→</span>}
          </li>))}
      </ol>
    </nav>
  );
}

/** Escrever → Revisar → Enviar com navegação livre; trocar de etapa salva o que mudou, e "Salvar rascunho" guarda tudo. */
function EmailFlow({ initial, templates, campaigns, onExit }: { initial: Flow; templates: Tpl[]; campaigns: Camp[]; onExit: (toList: boolean) => void }) {
  const tenant = useActiveTenant();
  const create = useServerFn(createEmailCampaign);
  const update = useServerFn(updateEmailCampaign);
  const run = useAction();
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>(initial.step);
  const [tplId, setTplId] = useState<string | null>(initial.tplId);
  const [campaignId, setCampaignId] = useState<string | undefined>(initial.campaignId);
  const camp = campaigns.find((c) => c.id === campaignId);
  const tpl = tplId ? templates.find((x) => x.id === tplId) ?? null : null;
  const [name, setName] = useState(camp?.name ?? tpl?.name ?? "");
  const [aud, setAud] = useState<CampaignAudience>(() => (camp ? normalizeAudience(camp.audience as CampaignAudience | null) : { mode: "lists", include: [], exclude: [], basis: "consent" }));
  const [picked, setPicked] = useState<Lead[]>(() => normalizeAudience(camp?.audience as CampaignAudience | null).contactIds.map((id) => ({ id, name: "Lead selecionado", company: "", email: "" })));
  const [busy, setBusy] = useState(false);
  const saveTpl = useRef<() => Promise<string | null>>(async () => tplId);
  const audience = { ...aud, contactIds: aud.mode === "pick" ? picked.map((p) => p.id) : [] };
  const audKey = JSON.stringify([name, audience]);
  const savedAud = useRef(camp ? audKey : "");
  const draftOnly = !camp || camp.status === "rascunho";

  /** Cria ou atualiza a campanha em rascunho com o modelo e os destinatários atuais. */
  const ensureCampaign = async (t: string): Promise<string | null> => {
    if (!draftOnly) return campaignId ?? null;
    if (campaignId && savedAud.current === audKey) return campaignId;
    const payload = { tenantId: tenant.id, name: name || tpl?.name || "Campanha", templateId: t, audience };
    const r = campaignId ? await run(update({ data: { ...payload, id: campaignId } })) : await run(create({ data: payload }));
    if (!r) return null;
    savedAud.current = audKey;
    setCampaignId(r.id);
    qc.invalidateQueries({ queryKey: ["email"] });
    return r.id;
  };
  const persist = async (): Promise<{ t: string; c: string | null } | null> => {
    const t = step === "write" ? await saveTpl.current() : tplId;
    if (!t) { if (step !== "write") toast.error("Escreva o e-mail primeiro"); return null; }
    if (t !== tplId) setTplId(t);
    const c = step === "write" && !campaignId ? null : await ensureCampaign(t);
    return { t, c };
  };
  const go = async (to: Step) => {
    if (to === step) return;
    setBusy(true);
    try {
      const r = await persist();
      if (!r) return;
      if (to === "send" && !(r.c ?? (await ensureCampaign(r.t)))) return;
      setStep(to);
    } finally { setBusy(false); }
  };
  const sendTest = useSendTest(async () => (step === "write" ? saveTpl.current() : tplId));
  const saveDraft = async () => {
    setBusy(true);
    try {
      const r = await persist();
      if (!r) return;
      if (!r.c) await ensureCampaign(r.t);
      toast.success("Rascunho salvo. Ele fica em Campanhas para continuar depois.");
    } finally { setBusy(false); }
  };
  return (
    <Page>
      <PageHeading title={step === "write" ? (tpl ? `E-mail · ${tpl.name}` : "Novo e-mail") : step === "review" ? "Revisar destinatários" : "Enviar agora ou agendar"}
        actions={<>
          <Button variant="outline" size="sm" onClick={() => onExit(false)} disabled={busy}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>
          <TestEmailButton onSend={sendTest} disabled={busy} />
          {draftOnly && <Button variant="outline" size="sm" onClick={saveDraft} disabled={busy}><Save className="mr-1 h-4 w-4" />{busy ? "Salvando…" : "Salvar rascunho"}</Button>}
        </>} />
      <Steps step={step} onGo={go} busy={busy} />
      {step === "write" && <Editor key={`flow-${tplId ?? "new"}`} tpl={tpl} forceMarketing onSaved={setTplId} flow={{ register: (f) => { saveTpl.current = f; }, onNext: () => go("review") }} />}
      {step === "review" && (
        <ReviewStep campaignId={campaignId} audKey={audKey} draftOnly={draftOnly} onEdit={() => go("write")} onNext={() => go("send")}
          ensure={() => (tplId ? ensureCampaign(tplId) : Promise.resolve(null))}
          form={<>
            <Input className="mb-5 max-w-sm" placeholder="Nome da campanha" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome da campanha" disabled={!draftOnly} />
            <AudienceForm value={aud} onChange={setAud} picker={<LeadPicker picked={picked} setPicked={setPicked} />} />
          </>} />)}
      {step === "send" && campaignId && <SendStep id={campaignId} opensTracked={campaigns.some((c) => (c.metrics?.opened ?? 0) > 0)} onBack={() => go("review")} onDone={() => onExit(true)} />}
    </Page>
  );
}

type Review = { total: number; eligible: number; excluded: Record<string, number> };
function useCampaignReview(id: string | undefined, version: string) {
  const tenant = useActiveTenant();
  const review = useServerFn(reviewEmailCampaign);
  const previewFn = useServerFn(campaignPreview);
  return useQuery({ queryKey: ["email-review", id, version], enabled: !!id, queryFn: async () => { const [r, p] = await Promise.all([review({ data: { tenantId: tenant.id, id: id! } }), previewFn({ data: { tenantId: tenant.id, id: id! } })]); return { r: r as Review, p }; } });
}

function ReviewStep({ campaignId, audKey, draftOnly, ensure, form, onEdit, onNext }: { campaignId?: string; audKey: string; draftOnly: boolean; ensure: () => Promise<string | null>; form: React.ReactNode; onEdit: () => void; onNext: () => void }) {
  const tenant = useActiveTenant();
  const optin = useServerFn(requestEmailOptin);
  const run = useAction();
  // contagem ao vivo: salva o rascunho um instante depois de cada mudança nos destinatários
  const [ver, setVer] = useState(audKey);
  useEffect(() => { if (!draftOnly) return; const t = setTimeout(() => { ensure().then((id) => id && setVer(audKey)); }, 700); return () => clearTimeout(t); }, [audKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rq = useCampaignReview(campaignId, ver);
  const html = (rq.data?.p.html ?? "").split(EMAIL_ORIGIN + EMAIL_LOGO_PATH).join(EMAIL_LOGO_PATH);
  const r = rq.data?.r;
  const noConsent = r?.excluded["sem aceite de marketing"] ?? 0;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card>{form}</Card>
        <Card title="Quem vai receber">
          {!campaignId || rq.isLoading ? <p className="text-sm text-muted-foreground">Calculando…</p> : r && (
            <div className="text-sm">
              <p><span className="text-lg font-semibold">{r.eligible}</span> de {r.total} pessoas vão receber.{ver !== audKey && <span className="ml-2 text-xs text-muted-foreground">atualizando…</span>}</p>
              {Object.entries(r.excluded).map(([k, n]) => <p key={k} className="text-xs text-muted-foreground">{n} fora: {k}</p>)}
              {noConsent > 0 && draftOnly && <Button size="sm" variant="outline" className="mt-2" onClick={() => run(optin({ data: { tenantId: tenant.id, campaignId } }), (x) => `${x.sent} pedidos de aceite enviados${Object.keys(x.skipped).length ? ` · ${Object.values(x.skipped).reduce((a, b) => a + b, 0)} pulados` : ""}`)}>Pedir aceite a essas {noConsent} pessoas</Button>}
            </div>)}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={onEdit}>Editar e-mail</Button>
            <Button size="sm" onClick={onNext}>Continuar para envio →</Button>
          </div>
        </Card>
      </div>
      <Card className="xl:sticky xl:top-4" title="Prévia final">
        {campaignId ? <iframe title="Prévia final do e-mail" sandbox="" srcDoc={html} className="h-[640px] w-full rounded border bg-card" /> : <p className="text-sm text-muted-foreground">A prévia aparece assim que o rascunho for salvo.</p>}
      </Card>
    </div>
  );
}

function SendStep({ id, onBack, onDone, opensTracked }: { id: string; onBack: () => void; onDone: () => void; opensTracked: boolean }) {
  const tenant = useActiveTenant();
  const confirm = useServerFn(confirmEmailCampaign);
  const now = useServerFn(processEmailsNow);
  const run = useAction();
  const qc = useQueryClient();
  const [when, setWhen] = useState<"agora" | "agendar">("agora");
  const [ab, setAb] = useState<AbConfig | null>(null);
  const [at, setAt] = useState("");
  const rq = useCampaignReview(id, "send");
  if (rq.isLoading || !rq.data) return <LoadingState />;
  const { r, p } = rq.data;
  if (p.status !== "rascunho") return <Banner icon={Mail} title="Campanha já confirmada" text={`Status: ${p.status}.`} />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card title="Enviar">
        <dl className="mb-4 grid gap-1.5 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Campanha</dt><dd className="font-medium">{p.name}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Assunto</dt><dd className="text-right font-medium">{p.subject}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Remetente</dt><dd>{p.from}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Destinatários</dt><dd><button type="button" className="font-medium text-primary underline" onClick={onBack}>{r.eligible} de {r.total}</button></dd></div>
        </dl>
        <div className="mb-4"><AbTestCard value={ab} onChange={setAb} subjectA={p.subject ?? ""} eligible={r.eligible} opensTracked={opensTracked} /></div>
        <div className="space-y-3 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            {([["agora", "Enviar agora", "Sai assim que você confirmar."], ["agendar", "Agendar", "Escolha dia e hora."]] as const).map(([k, l, h]) => (
              <button key={k} type="button" aria-pressed={when === k} onClick={() => setWhen(k)} className={`rounded-xl border p-3 text-left ${when === k ? "border-primary bg-primary/5" : ""}`}><span className="block font-semibold">{l}</span><span className="text-xs text-muted-foreground">{h}</span></button>))}
          </div>
          {when === "agendar" && <Input type="datetime-local" className="w-60" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Data e hora do envio" />}
          {!r.eligible && <p className="text-xs text-destructive">Ninguém elegível nesta seleção. Volte para Revisar e ajuste as listas ou a base legal.</p>}
          <Button disabled={!r.eligible || (when === "agendar" && !at) || (!!ab && !ab.subjectB.trim())} onClick={async () => {
            const msg = when === "agora" ? `Enviar agora para ${r.eligible} pessoas?` : `Agendar envio para ${r.eligible} pessoas em ${new Date(at).toLocaleString("pt-BR")}?`;
            if (!window.confirm(msg)) return;
            const x = await run(confirm({ data: { tenantId: tenant.id, id, scheduledAt: when === "agendar" ? new Date(at).toISOString() : null, ab: ab?.subjectB.trim() ? ab : null } }), (y) => when === "agora" ? `${y.queued} na fila — enviando` : `Agendado · ${y.queued} pessoas`);
            if (!x) return;
            if (when === "agora") await now({ data: { tenantId: tenant.id } }).catch(() => null);
            qc.invalidateQueries({ queryKey: ["email"] });
            onDone();
          }}>{when === "agora" ? `Enviar agora para ${r.eligible}` : "Agendar envio"}</Button>
        </div>
      </Card>
      <Card className="xl:sticky xl:top-4" title="Prévia final">
        <iframe title="Prévia final do e-mail" sandbox="" srcDoc={(p.html ?? "").split(EMAIL_ORIGIN + EMAIL_LOGO_PATH).join(EMAIL_LOGO_PATH)} className="h-[640px] w-full rounded border bg-card" />
      </Card>
    </div>
  );
}

/** Situação do teste A/B na lista de campanhas: em teste até a hora de decidir, depois o vencedor. */
function AbResult({ audience }: { audience: unknown }) {
  const ab = (audience as { ab?: { subjectB?: string; winner?: "A" | "B"; reason?: string; decideAt?: string; rateA?: number; rateB?: number } } | null)?.ab;
  if (!ab?.subjectB) return null;
  const pct = (x?: number) => `${Math.round((x ?? 0) * 1000) / 10}%`.replace(".", ",");
  return <p className="mt-1 text-[11px] text-muted-foreground">{ab.winner ? `A/B: venceu ${ab.winner} (${pct(ab.rateA)} × ${pct(ab.rateB)}) · ${ab.reason}` : `A/B em teste · decide ${ab.decideAt ? fmtDT(ab.decideAt) : "em breve"}`}</p>;
}

type Camp = { id: string; name: string; status: string; audience?: unknown; scheduled_at: string | null; confirmed_at?: string | null; created_at: string; template_id: string | null; counts: Record<string, number>; metrics: CampaignMetrics | null };
const CAMP_LABEL: Record<string, string> = { rascunho: "rascunho", agendada: "agendada", enviando: "enviando", concluida: "concluída", cancelada: "cancelada" };
function Rate({ n, of, warn }: { n: number; of: number; warn?: boolean }) {
  return <td className="px-3 py-2.5 text-right tabular-nums"><span className={warn && n > 0 ? "font-semibold text-destructive" : ""}>{n}</span><span className="ml-1 text-[11px] text-muted-foreground">{pct(n, of)}</span></td>;
}
function Campaigns({ campaigns, onContinue, onNew, webhook }: { webhook: boolean; campaigns: Camp[]; onContinue: (c: Camp) => void; onNew: () => void }) {
  const tenant = useActiveTenant();
  const cancel = useServerFn(cancelEmailCampaign);
  const run = useAction();
  const qc = useQueryClient();
  if (!campaigns.length) return <Section><p className="text-sm text-muted-foreground">Nenhuma campanha ainda.</p><Button size="sm" className="mt-3" onClick={onNew}><Plus className="mr-1 h-4 w-4" />Novo e-mail</Button></Section>;
  return (
    <Section>
      {!webhook && <p role="status" className="mb-3 rounded-lg bg-warning/15 p-3 text-xs">Abertura, cliques, bounces e spam chegam pelo webhook do Resend, que ainda não está configurado no servidor (RESEND_WEBHOOK_SECRET). Até lá essas colunas ficam zeradas.</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <caption className="sr-only">Campanhas de e-mail e resultados</caption>
          <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">E-mail</th>
              <th scope="col" className="px-3 py-2 font-medium">Envio</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Destinatários</th>
              <th scope="col" className="px-3 py-2 text-right font-medium" title="Pixel de abertura pode ser bloqueado: o número real tende a ser maior">Abertura</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Cliques</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Bounces</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Spam</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Descadastros</th>
              <th scope="col" className="px-3 py-2"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {campaigns.map((c) => {
              const m = c.metrics;
              const when = c.scheduled_at ?? c.confirmed_at ?? null;
              return (
                <tr key={c.id} className="align-middle hover:bg-muted/40">
                  <td className="px-3 py-2.5"><p className="font-medium">{c.name}</p><Pill tone={c.status === "concluida" ? "ok" : c.status === "cancelada" ? "danger" : c.status === "rascunho" ? "muted" : "primary"}>{CAMP_LABEL[c.status] ?? c.status}</Pill><AbResult audience={c.audience} /></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{c.status === "rascunho" ? "—" : when ? fmtDT(when) : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m ? m.recipients : 0}{m && m.skipped > 0 && <span className="block text-[11px] text-muted-foreground">{m.skipped} fora</span>}</td>
                  {m && m.sent > 0 ? <>
                    <Rate n={m.opened} of={m.sent} />
                    <Rate n={m.clicked} of={m.sent} />
                    <Rate n={m.bounced} of={m.sent} warn />
                    <Rate n={m.spam} of={m.sent} warn />
                    <Rate n={m.unsubscribed} of={m.sent} />
                  </> : <td colSpan={5} className="px-3 py-2.5 text-center text-xs text-muted-foreground">{c.status === "rascunho" ? "Ainda não enviado" : "Aguardando envio"}</td>}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {c.status === "rascunho" && <Button size="sm" onClick={() => onContinue(c)}>Continuar rascunho</Button>}
                    {(c.status === "agendada" || c.status === "enviando") && <Button size="sm" variant="ghost" onClick={async () => { await run(cancel({ data: { tenantId: tenant.id, id: c.id } }), "Campanha cancelada"); qc.invalidateQueries({ queryKey: ["email"] }); }}>Cancelar pendentes</Button>}
                  </td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Taxas calculadas sobre os e-mails aceitos pelo provedor. “Fora” = sem permissão de marketing, descadastrado ou bloqueado. Abertura depende do pixel e pode ficar abaixo do real.</p>
    </Section>
  );
}

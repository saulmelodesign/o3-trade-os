import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Monitor, Smartphone } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction } from "@/hooks/use-rows";
import {
  cancelEmailCampaign, confirmEmailCampaign, createEmailCampaign, emailOverview, installEmailPresets, processEmailsNow,
  reviewEmailCampaign, saveEmailSender, saveEmailTemplate,
} from "@/lib/email.functions";
import { EMAIL_VARS, renderSimpleEmail, renderVars, sanitizeEmailHtml, type SimpleEmail } from "@/lib/email-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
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
  return (
    <div className="space-y-4 p-6 lg:px-8">
      <PageTitle title="E-mail" subtitle="Modelos, campanhas e envios. Marketing só para quem aceitou; descadastro em todo e-mail." actions={<Button size="sm" variant="outline" onClick={() => run(now({ data: { tenantId: tenant.id } }), (r) => `${r.processed} envios processados`)}>Processar fila agora</Button>} />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <>
          <SenderCard sender={q.data.sender} />
          <Tabs defaultValue="modelos">
            <TabsList><TabsTrigger value="modelos">Modelos</TabsTrigger><TabsTrigger value="campanhas">Campanhas</TabsTrigger><TabsTrigger value="envios">Envios</TabsTrigger></TabsList>
            <TabsContent value="modelos" className="pt-4"><Templates templates={q.data.templates} /></TabsContent>
            <TabsContent value="campanhas" className="pt-4"><Campaigns campaigns={q.data.campaigns} templates={q.data.templates} /></TabsContent>
            <TabsContent value="envios" className="pt-4">
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Descadastrados" value={q.data.suppressions.descadastro ?? 0} />
                <Stat label="Devolvidos" value={q.data.suppressions.devolucao ?? 0} />
                <Stat label="Reclamações" value={q.data.suppressions.reclamacao ?? 0} />
                <Stat label="Últimos envios" value={q.data.recipients.length} />
              </div>
              <Card title="Últimos envios">
                {!q.data.recipients.length ? <p className="text-sm text-muted-foreground">Nenhum envio ainda.</p> : (
                  <ul className="divide-y text-sm">{q.data.recipients.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span><span className="font-medium">{(r.contact as { name: string } | null)?.name ?? r.email}</span> <span className="text-xs text-muted-foreground">{r.email} · {r.kind === "marketing" ? "marketing" : "operação"}{r.purpose ? ` · ${r.purpose}` : ""}</span></span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">{fmtDT(r.created_at)} <Pill tone={tone(r.status)}>{STATUS_LABEL[r.status] ?? r.status}</Pill></span>
                      {r.reason && <p className="w-full text-xs text-muted-foreground">{r.reason}</p>}
                    </li>))}</ul>
                )}
                <p className="mt-2 text-xs text-muted-foreground">“Aceito” = o Resend recebeu; “entregue” só aparece com a confirmação do Resend. Cliques são um sinal, não prova de leitura.</p>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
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
function Templates({ templates }: { templates: Tpl[] }) {
  const tenant = useActiveTenant();
  const install = useServerFn(installEmailPresets);
  const run = useAction();
  const [sel, setSel] = useState<string | "new" | null>(null);
  const t = templates.find((x) => x.id === sel);
  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Card title="Modelos" actions={<Button size="sm" onClick={() => setSel("new")}>Novo</Button>}>
        <ul className="space-y-1">{templates.map((x) => (
          <li key={x.id}><button onClick={() => setSel(x.id)} className={`w-full rounded-lg p-2 text-left text-sm hover:bg-muted ${sel === x.id ? "bg-muted" : ""}`}>{x.name} <Pill tone={x.kind === "marketing" ? "primary" : "muted"}>{x.kind === "marketing" ? "marketing" : "operação"}</Pill> <span className="text-xs text-muted-foreground">v{x.current_version}</span></button></li>
        ))}</ul>
        <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => run(install({ data: { tenantId: tenant.id } }), (r) => r.installed ? `${r.installed} modelos de operação instalados` : "Modelos de operação já instalados")}>Instalar modelos de operação</Button>
      </Card>
      {sel ? <Editor key={`${sel}-${t?.current_version ?? 0}`} tpl={t ?? null} onSaved={(id) => setSel(id)} /> : <Card><p className="text-sm text-muted-foreground">Escolha um modelo ou crie um novo.</p></Card>}
    </div>
  );
}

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
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title={tpl ? `Editar · v${tpl.current_version}` : "Novo modelo"}>
        <div className="grid gap-2 text-sm">
          <Input placeholder="Nome interno" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome interno" />
          <div className="flex gap-2">
            <NativeSelect value={kind} onChange={(e) => setKind(e.target.value)} disabled={!!tpl?.purpose} aria-label="Tipo"><option value="marketing">Marketing (exige aceite)</option><option value="transacional">Operação (sem promoção)</option></NativeSelect>
            <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as "simple" | "html")} aria-label="Formato"><option value="simple">Editor simples</option><option value="html">HTML</option></NativeSelect>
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
      <Card title="Prévia" actions={<div className="flex gap-1"><Button size="sm" variant={device === "desk" ? "default" : "ghost"} aria-label="Computador" onClick={() => setDevice("desk")}><Monitor className="h-4 w-4" /></Button><Button size="sm" variant={device === "mob" ? "default" : "ghost"} aria-label="Celular" onClick={() => setDevice("mob")}><Smartphone className="h-4 w-4" /></Button></div>}>
        <p className="mb-2 text-xs text-muted-foreground">Assunto: <span className="font-medium text-foreground">{renderVars(subject, { primeiro_nome: "Ana", nome: "Ana Souza", empresa: "Empresa Exemplo" }, false) || "—"}</span></p>
        <div className="flex justify-center rounded-lg bg-muted p-2">
          <iframe title="Prévia do e-mail" sandbox="" srcDoc={preview} className="h-[560px] rounded border bg-card" style={{ width: device === "desk" ? "100%" : 375 }} />
        </div>
      </Card>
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
  const [f, setF] = useState({ name: "", templateId: "", lifecycle: "", source: "" });
  const [rev, setRev] = useState<Record<string, { total: number; eligible: number; excluded: Record<string, number> }>>({});
  const [when, setWhen] = useState<Record<string, string>>({});
  const marketing = templates.filter((t) => t.kind === "marketing" && t.current_version);
  return (
    <div className="space-y-4">
      <Card title="Nova campanha">
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(create({ data: { tenantId: tenant.id, name: f.name, templateId: f.templateId, audience: { lifecycle: f.lifecycle, source: f.source } } }), "Rascunho criado"); if (r) { setF({ name: "", templateId: "", lifecycle: "", source: "" }); qc.invalidateQueries({ queryKey: ["email"] }); } }}>
          <Input className="w-56" placeholder="Nome da campanha" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required aria-label="Nome da campanha" />
          <NativeSelect value={f.templateId} onChange={(e) => setF({ ...f, templateId: e.target.value })} aria-label="Modelo"><option value="">Modelo de marketing…</option>{marketing.map((t) => <option key={t.id} value={t.id}>{t.name} (v{t.current_version})</option>)}</NativeSelect>
          <NativeSelect value={f.lifecycle} onChange={(e) => setF({ ...f, lifecycle: e.target.value })} aria-label="Etapa do lead"><option value="">Todos os leads</option><option value="lead">Leads</option><option value="mql">MQL</option><option value="sql">SQL</option><option value="cliente">Clientes</option></NativeSelect>
          <Input className="w-44" placeholder="Origem contém…" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} aria-label="Origem" />
          <Button size="sm" type="submit" disabled={!f.templateId}>Criar rascunho</Button>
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

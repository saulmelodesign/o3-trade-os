import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Clock3, Eye, FileText, Mail, Plus, Save, Search, ShieldCheck, Workflow } from "lucide-react";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Page, PageHeading, Section, Badge, Banner } from "@/components/revenue/page";
import { LoadingState, ErrorState } from "@/components/revenue/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AUTOMATION_MODELS, modelDraft, type AutomationDraft, type AutomationModel } from "@/lib/automations-core";
import { listAutomationDrafts, saveAutomationDraft } from "@/lib/automations.functions";

export const Route = createFileRoute("/_authenticated/automacoes")({
  head: () => ({ meta: [{ title: "Automações — Azify Revenue" }] }),
  component: AutomationsPage,
});

type View = "list" | "models" | "preview" | "editor";

function AutomationsPage() {
  const tenant = useActiveTenant();
  const qc = useQueryClient();
  const listFn = useServerFn(listAutomationDrafts);
  const saveFn = useServerFn(saveAutomationDraft);
  const q = useQuery({ queryKey: ["automation-drafts", tenant.id], queryFn: () => listFn({ data: { tenantId: tenant.id } }) });
  const [view, setView] = useState<View>("list");
  const [key, setKey] = useState("site");
  const [draft, setDraft] = useState<AutomationDraft | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const model = AUTOMATION_MODELS.find((m) => m.key === key) ?? AUTOMATION_MODELS[0];
  const allDrafts = q.data ?? [];
  const visibleModels = useMemo(() => AUTOMATION_MODELS.filter((m) => `${m.name} ${m.area} ${m.trigger}`.toLowerCase().includes(search.toLowerCase())), [search]);
  const openPreview = (m: AutomationModel) => { setKey(m.key); setView("preview"); };
  const useModel = (m: AutomationModel) => {
    setKey(m.key);
    const existing = allDrafts.find((d) => d.id === `modelo-${m.key}`);
    setDraft(existing ?? modelDraft(m));
    setView("editor");
  };
  const save = async (status: AutomationDraft["status"]) => {
    if (!draft) return;
    if (!draft.name.trim() || !draft.subject.trim() || !draft.body.trim()) { toast.error("Preencha nome, assunto e mensagem"); return; }
    setSaving(true);
    try {
      const saved = await saveFn({ data: { tenantId: tenant.id, draft: { ...draft, status } } });
      setDraft(saved);
      await qc.invalidateQueries({ queryKey: ["automation-drafts", tenant.id] });
      toast.success(status === "em_revisao" ? "Rascunho enviado para revisão" : "Rascunho salvo");
      setView("list");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar"); }
    finally { setSaving(false); }
  };

  if (q.isLoading) return <Page><LoadingState /></Page>;
  if (q.error) return <Page><ErrorState message={(q.error as Error).message} /></Page>;

  return <Page>
    {view === "list" && <>
      <PageHeading title="Automações" actions={<Button onClick={() => { setSearch(""); setView("models"); }}><Plus className="mr-2 h-4 w-4" />Criar fluxo</Button>} />
      <Banner icon={ShieldCheck} title="Fluxos em preparação" text="Revise modelos e salve rascunhos. Nenhum fluxo desta área envia mensagens automaticamente." />
      <div className="mb-4 flex flex-wrap items-center gap-3"><Button variant="outline" onClick={() => setView("models")}>Modelos</Button><span className="text-sm text-muted-foreground">{allDrafts.length} rascunhos salvos</span></div>
      <Section title="Fluxos de comunicação" bodyClassName="p-0">
        {!allDrafts.length ? <div className="p-6 text-sm text-muted-foreground">Nenhum fluxo salvo. Abra Modelos para visualizar e preparar o primeiro.</div> :
          <div className="divide-y">{allDrafts.map((d) => {
            const m = AUTOMATION_MODELS.find((x) => x.key === d.modelKey);
            return <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div><p className="font-semibold">{d.name}</p><p className="mt-1 text-xs text-muted-foreground">{m?.trigger} · {d.delay ? `${d.delay} ${d.unit}` : "imediato"}</p></div>
              <div className="flex items-center gap-2"><Badge tone={d.status === "em_revisao" ? "orange" : "muted"}>{d.status === "em_revisao" ? "Em revisão" : "Rascunho"}</Badge><Button variant="outline" size="sm" onClick={() => { setKey(d.modelKey); setDraft(d); setView("editor"); }}>Editar</Button></div>
            </div>;
          })}</div>}
      </Section>
    </>}

    {view === "models" && <>
      <PageHeading title="Modelos de automação" actions={<Button variant="outline" onClick={() => setView("list")}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>} />
      <div className="relative mb-5 max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar modelo" aria-label="Buscar modelo" /></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visibleModels.map((m) => <Section key={m.key} title={m.name} subtitle={m.area} className="flex flex-col" bodyClassName="flex h-full flex-col justify-between p-5">
        <div><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary"><Workflow className="h-5 w-5" /></div><p className="text-sm text-muted-foreground">{m.trigger}</p><p className="mt-2 text-xs text-muted-foreground">{m.delay ? `Espera ${m.delay} ${m.unit}` : "Envio imediato"} · {m.kind}</p>{!m.ready && <p className="mt-3 text-xs text-warning">Fonte de dados pendente</p>}</div>
        <div className="mt-6 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => openPreview(m)}><Eye className="mr-1 h-4 w-4" />Visualizar modelo</Button><Button size="sm" onClick={() => useModel(m)}>Usar modelo</Button></div>
      </Section>)}</div>
    </>}

    {view === "preview" && <>
      <PageHeading title={model.name} actions={<><Button variant="outline" onClick={() => setView("models")}><ArrowLeft className="mr-2 h-4 w-4" />Modelos</Button><Button onClick={() => useModel(model)}>Usar modelo</Button></>} />
      <Banner icon={Eye} title="Visualização do modelo" text="Esta é uma prévia. O modelo só vira um rascunho quando você seleciona Usar modelo." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <div className="space-y-4"><Section title="Como o fluxo funciona"><div className="space-y-3 text-sm">
          <FlowStep icon={Workflow} label="Entrada" text={model.trigger} detail={model.detail} />
          <FlowStep icon={Clock3} label="Espera" text={model.delay ? `${model.delay} ${model.unit}` : "Imediato"} />
          <FlowStep icon={Mail} label="Ação" text="Enviar e-mail" detail={model.subject} />
        </div></Section>
          <Section title="Condições antes do envio"><p className="text-sm leading-6">{model.guard}</p></Section>
          <Section title="Quando o fluxo é interrompido"><p className="text-sm leading-6">{model.exit}</p></Section>
          <p className="text-xs text-muted-foreground">Fonte: {model.source}{!model.ready && " · ainda não conectada"}</p>
        </div>
        <EmailPreview subject={model.subject} body={model.body} />
      </div>
    </>}

    {view === "editor" && draft && <>
      <PageHeading title="Editar automação" actions={<Button variant="outline" onClick={() => setView("list")}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>} />
      <Banner icon={FileText} title="Rascunho para aprovação" text="Salvar e enviar para revisão não ativa o fluxo nem envia e-mails." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.85fr)]">
        <div className="space-y-4">
          <Section title="Configuração do fluxo"><div className="space-y-4">
            <label className="block text-sm font-medium">Nome<Input className="mt-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <p className="text-sm"><span className="font-medium">Gatilho:</span> {model.trigger}</p>
            <label className="block max-w-xs text-sm font-medium">Espera ({model.unit})<Input className="mt-1" type="number" min={0} max={365} value={draft.delay} onChange={(e) => setDraft({ ...draft, delay: Number(e.target.value) })} /></label>
            {model.key === "pix" && <label className="block max-w-xs text-sm font-medium">Meta mensal de Pix aprovados<Input className="mt-1" type="number" min={1} value={draft.threshold ?? 1000} onChange={(e) => setDraft({ ...draft, threshold: Number(e.target.value) })} /></label>}
          </div></Section>
          <Section title="E-mail"><div className="space-y-4"><label className="block text-sm font-medium">Assunto<Input className="mt-1" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></label><label className="block text-sm font-medium">Mensagem<Textarea className="mt-1 min-h-56" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label><p className="text-xs text-muted-foreground">Variáveis: {"{{nome}}"}, {"{{empresa}}"}, {"{{limite_pix}}"}. O conteúdo será validado antes da ativação futura.</p></div></Section>
          <Section title="Proteções"><p className="text-sm leading-6">{model.guard}</p><p className="mt-2 text-xs text-muted-foreground">Saída: {model.exit}</p></Section>
          {!model.ready && <p className="text-sm text-warning">Este fluxo depende da integração dos eventos Pix e ainda não pode ir para revisão.</p>}
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={saving} onClick={() => save("rascunho")}><Save className="mr-2 h-4 w-4" />Salvar rascunho</Button><Button disabled={saving || !model.ready} onClick={() => save("em_revisao")}><Check className="mr-2 h-4 w-4" />Enviar para revisão</Button></div>
        </div>
        <EmailPreview subject={draft.subject} body={draft.body} />
      </div>
    </>}
  </Page>;
}

function FlowStep({ icon: Icon, label, text, detail }: { icon: typeof Workflow; label: string; text: string; detail?: string }) {
  return <div className="flex items-start gap-3 rounded-xl border bg-background p-4"><span className="rounded-lg bg-accent p-2 text-primary"><Icon className="h-4 w-4" /></span><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p><p className="font-semibold">{text}</p>{detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}</div></div>;
}

function EmailPreview({ subject, body }: { subject: string; body: string }) {
  const sample = (value: string) => value.replaceAll("{{nome}}", "Marina").replaceAll("{{empresa}}", "Empresa Exemplo").replaceAll("{{limite_pix}}", "1.000");
  return <Section title="Prévia do e-mail" subtitle="Dados ilustrativos, sem envio" className="self-start" bodyClassName="p-0"><div className="border-b bg-primary px-6 py-5 text-lg font-bold text-primary-foreground">azify</div><div className="space-y-4 p-6"><p className="text-xs text-muted-foreground">Assunto</p><p className="font-semibold">{sample(subject)}</p><div className="border-t pt-5 text-sm leading-6 whitespace-pre-wrap">{sample(body)}</div></div><div className="border-t bg-muted/50 px-6 py-3 text-xs text-muted-foreground">Prévia do modelo · Azify</div></Section>;
}

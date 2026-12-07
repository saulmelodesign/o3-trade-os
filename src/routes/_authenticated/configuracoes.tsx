import { AssistantSettings } from "./assistente";
import { AccountSettings } from "@/components/revenue/account-settings";
import { ProfileSettings } from "@/components/revenue/profile-settings";
import { PrivacySettingsSection } from "@/components/revenue/privacy-settings";
import { BrandSettingsSection } from "@/components/revenue/brand-settings";
import { QuarterGoalsSection } from "@/components/revenue/quarter-goals";
import { SellerConnectionsSection } from "@/components/revenue/seller-connections";
import { CentralWhatsappQrSection } from "@/components/revenue/central-whatsapp-qr";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getSettings, renameStage } from "@/lib/crm.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { ROLE_LABELS } from "@/lib/crm-core";
import { ErrorState, LoadingState, PageTitle } from "@/components/revenue/states";
import { Input } from "@/components/ui/input";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Pill, Stat, fmtDT } from "@/components/revenue/kit";
import { useAction, useSave } from "@/hooks/use-rows";
import { notifyPhonesFromSettings } from "@/lib/revenue-core";
import { createTeamUser, resetTeamPassword, updateTeamMember } from "@/lib/team.functions";
import { SenderSettings } from "./email";
import { checkConnection, ensureIntegration, opsOverview, rotateWebhookSecret, runWorkerNow, saveConversionNotify, setBudget } from "@/lib/revenue.functions";
import { NotificationsSettingsSection } from "@/components/revenue/notifications-settings";
import { PropertiesSettings } from "@/components/revenue/properties-settings";
import { HubspotImport } from "@/components/revenue/hubspot-import";
import { HubspotSync } from "@/components/revenue/hubspot-sync";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; entity?: "contact" | "company" | "deal" } => ({
    tab: typeof s.tab === "string" ? s.tab : undefined,
    entity: s.entity === "contact" || s.entity === "company" || s.entity === "deal" ? s.entity : undefined,
  }),
  head: () => ({ meta: [{ title: "Configurações — Azify Revenue" }, { name: "description", content: "Empresa, usuários e pipeline." }] }),
  component: Settings,
});

function Settings() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [section,setSection]=useState(search.tab==="campos"?"propriedades":search.tab??"geral");const [pipeline,setPipeline]=useState("");
  const tenant = useActiveTenant();
  const fn = useServerFn(getSettings);
  const rename = useServerFn(renameStage);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["settings", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  return (
    <div className="p-6 lg:px-8">
      <PageTitle title="Configurações" subtitle={`Integrações, equipe e regras da ${tenant.name}.`} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <SettingsMenu section={section} onSelect={(id)=>{setSection(id);navigate({search:(prev)=>({...prev,tab:id}),replace:true});}} />
      <div className="min-w-0 flex-1">
      {section==='assistente'&&<AssistantSettings/>}
      {section==='conta'&&<div className="grid gap-4 lg:grid-cols-2 lg:items-start"><ProfileSettings/><AccountSettings/></div>}
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          {section==='geral'&&<section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Empresa</h2>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Nome</dt><dd>{q.data.tenant?.name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Fuso horário</dt><dd>{q.data.tenant?.timezone}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Moeda</dt><dd>{q.data.tenant?.currency}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Tipo</dt><dd>{q.data.tenant?.is_demo ? "Demonstração (dados fictícios)" : "Produção"}</dd></div>
            </dl>
          </section>}
          {section==='equipe'&&<div className="lg:col-span-2"><TeamSection members={q.data.members} /></div>}
          {section==='whatsapp'&&<><WhatsAppSection/><CentralWhatsappQrSection/><SellerConnectionsSection/></>}
          {section==='geral'&&<SiteFormsSection/>}
          {section==='privacidade'&&<PrivacySettingsSection/>}
          {section==='marca'&&<BrandSettingsSection/>}
          {section==='email'&&<div className="lg:col-span-2"><SenderSettings/></div>}
          {section==='operacao'&&<OpsSection/>}
          {section==='propriedades'&&<PropertiesSettings initialEntity={search.entity} stages={q.data.stages.map(s=>({id:s.id,name:s.name,pipeline_id:s.pipeline_id}))}/>}
          {section==='importar'&&<><HubspotSync/><HubspotImport/></>}
          {section==='pipeline'&&<QuarterGoalsSection/>}
          {section==='notificacoes'&&<NotificationsSettingsSection/>}
          {section==='pipeline'&&<section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-1 text-sm font-semibold">Etapas do pipeline</h2>
            <p className="mb-3 text-xs text-muted-foreground">Nome e probabilidade de fechamento (%) usada no forecast ponderado.</p>
            <select aria-label="Pipeline para configurar" className="mb-4 h-10 rounded-lg border bg-card px-3" value={pipeline||q.data.pipelines[0]?.id||""} onChange={e=>setPipeline(e.target.value)}>{q.data.pipelines.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <ul className="grid gap-2 sm:grid-cols-2">
              {q.data.stages.filter(s=>s.pipeline_id===(pipeline||q.data.pipelines[0]?.id)).map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="w-6 text-xs text-muted-foreground">{s.position}</span>
                  <Input
                    defaultValue={s.name}
                    disabled={!canEdit}
                    aria-label={`Nome da etapa ${s.position}`}
                    onBlur={async (e) => {
                      if (e.target.value === s.name) return;
                      try { await rename({ data: { tenantId: tenant.id, id: s.id, name: e.target.value } }); toast.success("Etapa renomeada"); qc.invalidateQueries(); }
                      catch (err) { toast.error((err as Error).message); }
                    }}
                  />
                  <Input
                    type="number" min={0} max={100} className="w-20" defaultValue={s.probability ?? ""} disabled={!canEdit}
                    aria-label={`Probabilidade da etapa ${s.position} (%)`}
                    onBlur={async (e) => {
                      if (Number(e.target.value) === s.probability) return;
                      try { await rename({ data: { tenantId: tenant.id, id: s.id, name: s.name, probability: Number(e.target.value) } }); toast.success("Probabilidade salva"); qc.invalidateQueries(); }
                      catch (err) { toast.error((err as Error).message); }
                    }}
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                  {s.is_won && <span className="text-xs text-primary">ganho</span>}
                  {s.is_lost && <span className="text-xs text-destructive">perdido</span>}
                </li>
              ))}
            </ul>
          </section>}
        </div>
      )}
      </div>
      </div>
    </div>
  );
}

/** Menu lateral das configurações, em grupos (substitui as abas). */
const SETTINGS_GROUPS: { title: string; items: [string, string][] }[] = [
  { title: "Sua conta", items: [["conta", "Minha conta"]] },
  { title: "Empresa", items: [["geral", "Geral e site"], ["marca", "Marca"], ["equipe", "Usuários"], ["privacidade", "Privacidade e LGPD"], ["notificacoes", "Notificações"]] },
  { title: "Canais", items: [["whatsapp", "WhatsApp"], ["email", "E-mail"]] },
  { title: "Vendas e CRM", items: [["pipeline", "Pipeline e metas"], ["propriedades", "Propriedades"], ["importar", "HubSpot"]] },
  { title: "Inteligência", items: [["assistente", "Assistente inteligente"], ["operacao", "Operação e consumo"]] },
];
function SettingsMenu({ section, onSelect }: { section: string; onSelect: (id: string) => void }) {
  return (
    <nav aria-label="Seções de configurações" className="w-full shrink-0 rounded-2xl border bg-card p-3 lg:sticky lg:top-20 lg:w-60">
      {SETTINGS_GROUPS.map((g) => (
        <div key={g.title} className="mb-2 last:mb-0">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>
          <ul className="grid gap-0.5">
            {g.items.map(([id, label]) => (
              <li key={id}>
                <button type="button" onClick={() => onSelect(id)} aria-current={section === id ? "page" : undefined}
                  className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${section === id ? "bg-primary/10 font-semibold text-primary" : "text-foreground/80 hover:bg-muted"}`}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function WhatsAppSection() {
  const tenant = useActiveTenant();
  const fn = useServerFn(ensureIntegration);
  const check = useServerFn(checkConnection);
  const rotate = useServerFn(rotateWebhookSecret);
  const { save } = useSave();
  const act = useAction();
  const q = useQuery({ queryKey: ["integration", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const i = q.data;
  if (!i) return <Card title="WhatsApp (Z-API)"><LoadingState /></Card>;
  const url = i.webhook_secret ? `${window.location.origin}/api/public/revenue/webhook/${i.webhook_secret}` : null;
  const admin = tenant.role === "admin";
  return (
    <Card title="WhatsApp (Z-API)" actions={<Pill tone={i.mode === "demo" ? "muted" : i.status === "conectado" ? "ok" : "danger"}>{i.mode === "demo" ? "modo demo" : i.status}</Pill>}>
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">Modo demo não envia nada ao WhatsApp. Modo real usa as credenciais Z-API guardadas no servidor ({i.credentialsConfigured ? "configuradas" : "ausentes"}).</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={i.mode === "demo" ? "default" : "outline"} disabled={!admin} onClick={() => save("integrations", { id: i.id, mode: "demo", status: "demo", paused: false }, "Modo demo")}>Demo</Button>
          <Button size="sm" variant={i.mode === "real" ? "default" : "outline"} disabled={!admin || !i.credentialsConfigured} onClick={async () => { await save("integrations", { id: i.id, mode: "real" }, "Modo real"); await act(check({ data: { tenantId: tenant.id, id: i.id } }), (r) => (r.connected ? "Instância conectada" : `Desconectada: ${r.detail ?? ""}`)); }}>Real</Button>
          {i.mode === "real" && <Button size="sm" variant="ghost" onClick={() => act(check({ data: { tenantId: tenant.id, id: i.id } }), (r) => (r.connected ? "Conectada — fila retomada" : `Desconectada: ${r.detail ?? ""}`))}>Testar conexão</Button>}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={i.human_on_device} disabled={!admin} onChange={(e) => save("integrations", { id: i.id, human_on_device: e.target.checked })} />Mensagem enviada pelo aparelho = atendimento humano</label>
        {url && <div><p className="text-xs text-muted-foreground">URL de webhook (cole nos campos da Z-API). A Z-API não assina callbacks; este endereço secreto é a proteção — não compartilhe.</p>
          <code className="block break-all rounded bg-muted p-2 text-xs">{url}</code>
          <Button size="sm" variant="ghost" onClick={() => act(rotate({ data: { tenantId: tenant.id, id: i.id } }), "Novo endereço gerado — atualize na Z-API")}>Gerar novo endereço</Button></div>}
        {i.last_error && <p className="text-xs text-destructive">{i.last_error}</p>}
      </div>
    </Card>
  );
}

function OpsSection() {
  const tenant = useActiveTenant();
  const fn = useServerFn(opsOverview);
  const budget = useServerFn(setBudget);
  const worker = useServerFn(runWorkerNow);
  const act = useAction();
  const q = useQuery({ queryKey: ["ops", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const o = q.data;
  return (
    <Card title="Operação e consumo" actions={<Button size="sm" variant="outline" onClick={() => act(worker({ data: { tenantId: tenant.id } }), (r) => `${r.jobs} tarefas e ${r.outbox} envios processados`)}>Processar fila agora</Button>}>
      {!o ? <LoadingState /> : <div className="space-y-3 text-sm">
        {o.level >= 70 && <p className="rounded-lg bg-destructive/10 p-2 text-destructive">Consumo de IA em {o.level}% do teto{o.level === 100 ? " — análises e automações pausadas" : ""}.</p>}
        <div className="grid grid-cols-2 gap-2"><Stat label="IA no mês (US$ est.)" value={`${o.spent.toFixed(2)} / ${o.budget}`} /><Stat label="Fila mais antiga" value={o.oldestPending ? fmtDT(o.oldestPending) : "vazia"} /><Stat label="Falhas / incertos" value={`${o.failed} / ${o.uncertain}`} hint={`de ${o.totalOutbox} envios`} /><Stat label="Tarefas com falha" value={o.jobsFailed} /></div>
        <p className="text-xs text-muted-foreground">Último playbook: {o.lastPlaybook ? `${fmtDT(o.lastPlaybook.created_at)} (${o.lastPlaybook.messages_analyzed} msgs)` : "nunca"} · <Link to="/assistente" search={{ tab: "playbook" }} className="text-primary hover:underline">Playbook automático</Link> · <Link to="/mensagens" className="text-primary hover:underline">Fila de mensagens</Link></p>
        {tenant.role === "admin" && <label className="flex items-center gap-2">Teto mensal de IA (US$) <Input type="number" className="w-28" defaultValue={o.budget} onBlur={(e) => act(budget({ data: { tenantId: tenant.id, budget: +e.target.value } }), "Teto atualizado")} /></label>}
        <p className="text-xs text-muted-foreground">Rotina automática no servidor a cada minuto (funciona com o navegador fechado). Envios de e-mail dependem do remetente confirmado no Resend.</p>
      </div>}
    </Card>
  );
}

function publicOrigin() {
  const o = window.location.origin;
  const m = o.match(/id-preview--([0-9a-f-]{36})\.lovable\.app/) ?? o.match(/([0-9a-f-]{36})\.lovableproject\.com/);
  return m ? `https://project--${m[1]}-dev.lovable.app` : o.includes("localhost") ? "https://project--12b3cc87-37fe-4181-928b-c80463c534cd-dev.lovable.app" : o;
}

function SiteFormsSection() {
  const tenant = useActiveTenant();
  const q = useQuery({
    queryKey: ["site-forms", tenant.id],
    queryFn: async () => {
      const [{ data: t }, { count }] = await Promise.all([
        supabase.from("tenants").select("site_form_key,settings").eq("id", tenant.id).maybeSingle(),
        supabase.from("form_submissions").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("origin", "site"),
      ]);
      return { key: t?.site_form_key ?? null, count: count ?? 0, notify: notifyPhonesFromSettings(t?.settings) };
    },
  });
  const snippet = q.data?.key ? `<script src="${publicOrigin()}/api/public/revenue/track.js" data-key="${q.data.key}" async></script>` : null;
  return (
    <Card title="Formulários do site">
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">Cole este código no site (antes de &lt;/body&gt;). Todo formulário enviado vira lead aqui, com origem e UTMs da visita. Campos de senha, cartão e CPF são ignorados.</p>
        {q.isLoading ? <LoadingState /> : snippet ? (
          <>
            <code className="block break-all rounded bg-muted p-2 text-xs">{snippet}</code>
            <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(snippet); toast.success("Código copiado"); }}>Copiar código</Button>
            <p className="text-xs text-muted-foreground">Conversões recebidas do site: {q.data?.count ?? 0}. Para ignorar um formulário, adicione o atributo data-azify-ignore.</p>
          </>
        ) : <p className="text-xs text-destructive">Chave indisponível.</p>}
        {q.data && <NotifyField key={q.data.notify.join(",")} initial={q.data.notify} />}
      </div>
    </Card>
  );
}

function NotifyField({ initial }: { initial: string[] }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(saveConversionNotify);
  const run = useAction();
  const [list, setList] = useState<string[]>(initial.length ? initial : [""]);
  return (
    <form className="mt-3 space-y-2 border-t pt-3" onSubmit={async (e) => { e.preventDefault(); await run(fn({ data: { tenantId: tenant.id, phones: list } }), (r) => r.phones.length ? `Avisos ativados para ${r.phones.length} destino(s)` : "Avisos desativados"); }}>
      <p className="text-sm font-medium">Avisar no WhatsApp a cada nova conversão</p>
      {list.map((v, i) => (
        <div key={i} className="flex gap-2">
          <Input aria-label={`Número ${i + 1}`} placeholder="Ex.: 11 99999-9999 ou 1203...-group" value={v} onChange={(e) => setList(list.map((x, j) => j === i ? e.target.value : x))} />
          <Button size="sm" type="button" variant="ghost" aria-label="Remover número" onClick={() => setList(list.length > 1 ? list.filter((_, j) => j !== i) : [""])}>Remover</Button>
        </div>
      ))}
      <div className="flex gap-2">
        {list.length < 5 && <Button size="sm" type="button" variant="outline" onClick={() => setList([...list, ""])}>Adicionar número ou grupo</Button>}
        <Button size="sm" type="submit">Salvar</Button>
      </div>
      <p className="text-xs text-muted-foreground">Até 5 destinos: números ou grupos (ID do grupo, ex.: 120363419034872636-group). Cada um recebe nome, formulário, página, origem e os campos preenchidos. Deixe vazio para desligar.</p>
    </form>
  );
}

type TeamMember = { id: string; user_id: string; role: string; status: string; profile: { display_name: string | null; email: string | null } | null };
function TeamSection({ members }: { members: TeamMember[] }) {
  const tenant = useActiveTenant();
  const create = useServerFn(createTeamUser);
  const update = useServerFn(updateTeamMember);
  const reset = useServerFn(resetTeamPassword);

  const run = useAction();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const admin = tenant.role === "admin";
  const roles = ["admin", "gestor", "vendedor", "atendente"];
  return (
    <Card title="Usuários" actions={admin ? <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>{open ? "Fechar" : "Novo usuário"}</Button> : undefined}>
      {open && (
        <form className="mb-3 grid gap-2 rounded-xl border p-3" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
          const r = await run(create({ data: { tenantId: tenant.id, ...f } }), (x) => x.created ? "Usuário criado" : "Pessoa já tinha conta e foi adicionada à empresa");
          if (r) { if(r.warning)toast.warning(r.warning);else toast.success("E-mail de acesso aceito pelo provedor"); form.reset(); setOpen(false); qc.invalidateQueries({ queryKey: ["settings"] }); }
        }}>
          <Input name="name" placeholder="Nome" aria-label="Nome" />
          <Input name="email" type="email" required placeholder="E-mail" aria-label="E-mail" />
          <select name="role" defaultValue="atendente" aria-label="Papel" className="h-9 rounded-lg border bg-background px-2 text-sm">{roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? r}</option>)}</select>
          <Button size="sm" type="submit">Criar</Button>
          <p className="text-[11px] text-muted-foreground">A senha provisória é enviada somente ao e-mail do novo usuário. Contas existentes mantêm a senha atual.</p>
        </form>
      )}
      <ul className="space-y-2 text-sm">
        {members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className={m.status === "active" ? "" : "text-muted-foreground line-through"}><strong className="block">{m.profile?.display_name || "Nome não informado"}</strong><span className="block text-xs text-muted-foreground">{m.profile?.email || "E-mail não informado"}</span></span>
            {admin ? (
              <span className="flex items-center gap-2">
                <select aria-label="Papel" value={m.role} className="h-8 rounded-lg border bg-background px-2 text-xs" onChange={async (e) => { await run(update({ data: { tenantId: tenant.id, membershipId: m.id, role: e.target.value } }), "Papel atualizado"); qc.invalidateQueries({ queryKey: ["settings"] }); }}>
                  {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? r}</option>)}
                </select>
                <Button size="sm" variant="ghost" onClick={async () => { if(m.status==="active"&&!window.confirm("Excluir o acesso deste usuário à empresa? O histórico será preservado e o acesso poderá ser restaurado."))return; await run(update({ data: { tenantId: tenant.id, membershipId: m.id, status: m.status === "active" ? "disabled" : "active" } }), m.status === "active" ? "Acesso suspenso" : "Acesso reativado"); qc.invalidateQueries({ queryKey: ["settings"] }); }}>{m.status === "active" ? "Excluir usuário" : "Restaurar acesso"}</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (!window.confirm("Enviar um e-mail para este usuário definir a senha?")) return; await run(reset({data:{tenantId:tenant.id,membershipId:m.id}}),"E-mail de acesso aceito pelo provedor"); }} disabled={m.status!=="active"}>Enviar acesso</Button>
              </span>
            ) : <span className="text-muted-foreground">{ROLE_LABELS[m.role as keyof typeof ROLE_LABELS]}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

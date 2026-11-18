import { SellerConnectionsSection } from "@/components/revenue/seller-connections";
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
import { EmailSection } from "@/components/revenue/EmailSection";
import { checkConnection, ensureIntegration, opsOverview, rotateWebhookSecret, runWorkerNow, saveConversionNotify, setBudget } from "@/lib/revenue.functions";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Azify Revenue" }, { name: "description", content: "Empresa, usuários e pipeline." }] }),
  component: Settings,
});

function Settings() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getSettings);
  const rename = useServerFn(renameStage);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["settings", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageTitle title="Configurações" subtitle={tenant.name} />
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState message={(q.error as Error).message} /> : q.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Empresa</h2>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Nome</dt><dd>{q.data.tenant?.name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Fuso horário</dt><dd>{q.data.tenant?.timezone}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Moeda</dt><dd>{q.data.tenant?.currency}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Tipo</dt><dd>{q.data.tenant?.is_demo ? "Demonstração (dados fictícios)" : "Produção"}</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Usuários</h2>
            <ul className="space-y-2 text-sm">
              {q.data.members.map((m) => (
                <li key={m.id} className="flex justify-between"><span>{m.profile?.display_name || m.profile?.email || m.user_id.slice(0, 8)}</span><span className="text-muted-foreground">{ROLE_LABELS[m.role]}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Convites por e-mail entram na fase 2 (e-mail desativado no piloto).</p>
          </section>
          <WhatsAppSection />
          <SellerConnectionsSection />
          <SiteFormsSection />
          <EmailSection />
          <OpsSection />
          <section className="rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold">Etapas do pipeline</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {q.data.stages.map((s) => (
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
                  {s.is_won && <span className="text-xs text-primary">ganho</span>}
                  {s.is_lost && <span className="text-xs text-destructive">perdido</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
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
        <p className="text-xs text-muted-foreground">Rotina automática no servidor a cada minuto (funciona com o navegador fechado). E-mail fica desativado nesta fase.</p>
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
    <form className="mt-3 space-y-2 border-t pt-3" onSubmit={async (e) => { e.preventDefault(); await run(fn({ data: { tenantId: tenant.id, phones: list } }), (r) => r.phones.length ? `Avisos ativados para ${r.phones.length} número(s)` : "Avisos desativados"); }}>
      <p className="text-sm font-medium">Avisar no WhatsApp a cada nova conversão</p>
      {list.map((v, i) => (
        <div key={i} className="flex gap-2">
          <Input aria-label={`Número ${i + 1}`} placeholder="Ex.: 11 99999-9999" value={v} onChange={(e) => setList(list.map((x, j) => j === i ? e.target.value : x))} />
          <Button size="sm" type="button" variant="ghost" aria-label="Remover número" onClick={() => setList(list.length > 1 ? list.filter((_, j) => j !== i) : [""])}>Remover</Button>
        </div>
      ))}
      <div className="flex gap-2">
        {list.length < 5 && <Button size="sm" type="button" variant="outline" onClick={() => setList([...list, ""])}>Adicionar número</Button>}
        <Button size="sm" type="submit">Salvar</Button>
      </div>
      <p className="text-xs text-muted-foreground">Até 5 números. Cada um recebe nome, formulário, página, origem e os campos preenchidos. Deixe vazio para desligar.</p>
    </form>
  );
}

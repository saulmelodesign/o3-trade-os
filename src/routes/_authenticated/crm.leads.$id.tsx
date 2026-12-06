import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, CheckSquare, ChevronLeft, Mail, MessageCircle, StickyNote, User } from "lucide-react";
import { createDeal, findMergeCandidates, getLead, getLeadWhatsappAvatar, mergeLeads, updateLead } from "@/lib/crm.functions";
import { saveNativeProperty } from "@/lib/crm-properties.functions";
import { LIFECYCLE } from "@/lib/crm-properties-core";
import { metaAttribution, visibleFormFields } from "@/lib/revenue-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { formatBRL } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { AddressForm } from "@/components/revenue/address-form";
import { TasksBox } from "@/components/revenue/notes-tasks";
import { LeadEngagementCard } from "@/components/revenue/lead-engagement";
import { ProcessLinks } from "@/components/revenue/process-links";
import { TaskDialog, useOwners } from "@/components/revenue/task-editor";
import { ActivityTimeline, AssociationCard, AssociationItem, Card, PropertyCards, RecordHeader, RecordShell, type NativeValue } from "@/components/revenue/record-page";
import { EmailSheet, MeetingDialog, NoteComposer } from "@/components/revenue/record-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/leads/$id")({
  head: () => ({ meta: [{ title: "Contato — Azify Revenue" }, { name: "description", content: "Registro do contato." }] }),
  component: LeadPage,
});

type Ident = { id: string; channel: string; normalized_value: string };
const fmtPhone = (v: string) => (v.startsWith("55") ? `+${v}` : v);

function LeadPage() {
  const { id } = Route.useParams();
  const tenant = useActiveTenant();
  const fn = useServerFn(getLead);
  const loadAvatar = useServerFn(getLeadWhatsappAvatar);
  const saveNative = useServerFn(saveNativeProperty);
  const qc = useQueryClient();
  const owners = useOwners();
  const q = useQuery({ queryKey: ["lead", tenant.id, id], queryFn: () => fn({ data: { tenantId: tenant.id, id } }), retry: 3, retryDelay: (n) => 400 * (n + 1) });
  const hasWhatsappPhone = !!q.data?.identities?.some((i) => (i.channel === "whatsapp" || i.channel === "phone") && i.normalized_value);
  const avatar = useQuery({ queryKey: ["lead-whatsapp-avatar", tenant.id, id], queryFn: () => loadAvatar({ data: { tenantId: tenant.id, id } }), enabled: hasWhatsappPhone, staleTime: 24 * 60 * 60 * 1000, retry: false });
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [tab, setTab] = useState<"overview" | "activities">("overview");
  const [actTab, setActTab] = useState("all");
  const [note, setNote] = useState(false);
  const [email, setEmail] = useState(false);
  const [task, setTask] = useState(false);
  const [meeting, setMeeting] = useState(false);
  const [newDeal, setNewDeal] = useState(false);
  const [merge, setMerge] = useState(false);
  const [assocCompany, setAssocCompany] = useState(false);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="space-y-2 p-6"><ErrorState message={(q.error as Error).message} /><Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div>;
  const c = q.data;
  if (!c) return <div className="p-6"><ErrorState message="Contato não encontrado nesta empresa." /></div>;
  const company = c.company as { id: string; name: string; domain: string | null; segment: string | null } | null;
  const ids = (c.identities ?? []) as Ident[];
  const mail = ids.find((i) => i.channel === "email")?.normalized_value ?? "";
  const phone = ids.find((i) => i.channel === "phone")?.normalized_value ?? "";
  const whats = ids.find((i) => i.channel === "whatsapp")?.normalized_value ?? "";
  const extra = c as unknown as { hubspot_id?: string | null; opted_out_at?: string | null };
  const ownerOpts = (owners.data ?? []).map((o) => ({ value: o.id, label: o.name }));
  const native: Record<string, NativeValue> = {
    name: { value: c.name },
    email: { value: mail },
    phone: { value: phone, display: phone ? fmtPhone(phone) : "--" },
    whatsapp: { value: whats, display: whats ? fmtPhone(whats) : "--" },
    role: { value: c.role ?? "" },
    lifecycle: { value: c.lifecycle ?? "", display: LIFECYCLE.find((l) => l.key === c.lifecycle)?.label ?? c.lifecycle ?? "--", options: LIFECYCLE.map((l) => ({ value: l.key, label: l.label })) },
    owner_id: { value: c.owner_id ?? "", display: ownerOpts.find((o) => o.value === c.owner_id)?.label ?? "Nenhum proprietário", options: ownerOpts },
    score: { value: String(c.score ?? 0) },
    opted_out: { value: extra.opted_out_at ? "true" : "false", display: extra.opted_out_at ? "Sim" : "Não" },
    source_first: { value: c.source_first ?? "" },
    hubspot_id: { value: extra.hubspot_id ?? "" },
    created_at: { value: c.created_at, display: new Date(c.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) },
  };
  async function onSaveNative(key: string, value: string) {
    await saveNative({ data: { tenantId: tenant.id, entity: "contact", recordId: id, key, value } });
    toast.success("Propriedade atualizada");
    await qc.invalidateQueries({ queryKey: ["lead", tenant.id, id] });
  }
  const deals = c.deals.flatMap((dc) => { const d = dc.deal as { id: string; title: string; amount: number; mrr_amount: number | null; status: string; expected_close_at: string | null; stage: { name: string } | null } | null; return d ? [{ ...d, primary: dc.is_primary }] : []; });
  const openActivities = (t: string) => { setTab("activities"); setActTab(t); };
  return (
    <>
      <RecordShell
        left={<>
          <RecordHeader
            back={<Link to="/crm/leads" search={{ q: "", period: "all", page: 0 }} className="inline-flex items-center gap-1 font-medium hover:text-primary"><ChevronLeft className="h-4 w-4" />Contatos</Link>}
            title={c.name}
            subtitle={mail || (phone ? fmtPhone(phone) : null)}
            copy={mail || phone || null}
            icon={avatar.data && !avatarFailed ? <img src={avatar.data} alt={`Foto de ${c.name} no WhatsApp`} className="h-10 w-10 rounded-full object-cover" onError={() => setAvatarFailed(true)} /> : <User className="h-5 w-5" />}
            extra={company && <Link to="/crm/empresa/$id" params={{ id: company.id }} className="mt-0.5 block text-xs text-muted-foreground hover:text-primary">{c.role ? `${c.role} · ` : ""}{company.name}</Link>}
            actions={[{ label: "Unificar com outro contato", onClick: () => setMerge(true) }, { label: "Criar negócio", onClick: () => setNewDeal(true) }]}
            quick={[
              { key: "note", label: "Obs.", icon: StickyNote, onClick: () => { setNote(true); openActivities("note"); } },
              { key: "email", label: "E-mail", icon: Mail, onClick: () => setEmail(true), disabled: !mail },
              { key: "wa", label: "WhatsApp", icon: MessageCircle, onClick: () => { window.location.href = c.conversationId ? `/conversas?c=${c.conversationId}` : "/conversas"; } },
              { key: "task", label: "Tarefa", icon: CheckSquare, onClick: () => setTask(true) },
              { key: "meet", label: "Reunião", icon: CalendarDays, onClick: () => setMeeting(true) },
            ]}
          />
          <PropertyCards entity="contact" recordId={c.id} native={native} onSaveNative={onSaveNative} />
        </>}
        center={<>
          <div className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card text-sm shadow-sm">
            {([["overview", "Visão geral"], ["activities", "Atividades"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={cn("py-3", tab === k ? "bg-background font-semibold shadow-[inset_0_-2px_0_hsl(var(--primary))]" : "bg-muted/50 text-muted-foreground hover:text-foreground")}>{l}</button>)}
          </div>
          {tab === "overview" ? (
            <div className="space-y-4">
              <ProcessLinks contactId={c.id} />
              <Card title="Destaques dos dados">
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Data de criação</dt><dd className="mt-1 text-sm">{new Date(c.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Fase do ciclo de vida</dt><dd className="mt-1 text-sm">{native.lifecycle.display}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Última conversão</dt><dd className="mt-1 text-sm">{c.last_conversion_at ? new Date(c.last_conversion_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "--"}</dd></div>
                </dl>
                <MetaOrigin conversions={c.conversions as { created_at: string; source: unknown }[]} />
              </Card>
              <LeadEngagementCard contactId={c.id} />
              <Card title="Tarefas"><TasksBox tasks={c.tasks} context={{ contact: { id: c.id, name: c.name }, deals: deals.map((d) => ({ id: d.id, name: d.title })) }} /></Card>
              {c.conversions.length > 0 && <Card title="Conversões em formulários" count={c.conversions.length}><Conversions list={c.conversions} /></Card>}
              <Card title="Atividades recentes"><ActivityTimeline entity="contact" recordId={c.id} tab="all" onTab={() => setTab("activities")} /></Card>
            </div>
          ) : (
            <section className="rounded-lg border bg-card p-4 shadow-sm">
              <ActivityTimeline entity="contact" recordId={c.id} tab={actTab} onTab={setActTab} composer={note ? <NoteComposer target={{ contactId: c.id }} onDone={() => setNote(false)} /> : <button type="button" onClick={() => setNote(true)} className="mb-4 w-full rounded-lg border border-dashed p-3 text-left text-sm text-muted-foreground hover:border-primary">Criar observação…</button>} />
            </section>
          )}
        </>}
        right={<>
          <AssociationCard title="Empresas" count={company ? 1 : 0} onAdd={() => setAssocCompany(true)} addLabel={company ? "Trocar" : "Adicionar"} empty="Nenhuma empresa associada.">
            {company && <AssociationItem to="/crm/empresa/$id" id={company.id} title={company.name} lines={[company.domain, company.segment]} />}
          </AssociationCard>
          <AssociationCard title="Negócios" count={deals.length} onAdd={() => setNewDeal(true)} empty="Nenhum negócio associado.">
            {deals.map((d) => <AssociationItem key={d.id} to="/crm/oportunidades/$id" id={d.id} title={d.title} lines={[`Valor: ${d.mrr_amount != null ? formatBRL(d.mrr_amount) : formatBRL(d.amount)}`, `Data de fechamento: ${d.expected_close_at ? new Date(d.expected_close_at + "T12:00").toLocaleDateString("pt-BR") : "--"}`, `Etapa: ${d.stage?.name ?? "--"}`]} />)}
          </AssociationCard>
          {c.abm.length > 0 && <AssociationCard title="Conta ABM" count={c.abm.length} empty="">{c.abm.map((a) => <p key={a.id} className="rounded-lg border p-3 text-sm">Onda {a.wave} · {a.cluster} · {a.phase}</p>)}</AssociationCard>}
          <Card title="Endereço de entrega (ABM)" defaultOpen={false}><AddressForm key={c.address?.version ?? 0} contactId={c.id} address={c.address} /></Card>
        </>}
      />
      <EmailSheet contactId={c.id} open={email} onOpenChange={setEmail} />
      <TaskDialog open={task} onOpenChange={setTask} context={{ contact: { id: c.id, name: c.name }, deals: deals.map((d) => ({ id: d.id, name: d.title })) }} />
      <MeetingDialog contactId={c.id} open={meeting} onOpenChange={setMeeting} />
      <NewDealDialog contactId={c.id} open={newDeal} onOpenChange={setNewDeal} />
      <CompanyDialog open={assocCompany} onOpenChange={setAssocCompany} lead={{ id: c.id, name: c.name, role: c.role ?? "", email: mail, phone, ownerId: c.owner_id, company: company?.name ?? "" }} />
      <Dialog open={merge} onOpenChange={setMerge}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Unificar com outro contato</DialogTitle></DialogHeader><MergeLead id={c.id} name={c.name} onDone={() => setMerge(false)} /></DialogContent></Dialog>
    </>
  );
}

function Conversions({ list }: { list: { id: string; created_at: string; origin: string | null; data: unknown; source: unknown }[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {list.map((cv) => {
        const dd = (cv.data ?? {}) as { form?: string | null; fields?: Record<string, unknown> };
        const raw = dd.fields ?? Object.fromEntries(Object.entries((cv.data ?? {}) as Record<string, unknown>).filter(([k]) => k !== "form" && k !== "lead"));
        const fields = visibleFormFields(raw as Record<string, unknown>);
        const src = (cv.source ?? {}) as { page?: string | null; utm?: Record<string, string>; referrer?: string | null };
        const utm = src.utm ? Object.entries(src.utm).map(([k, v]) => `${k.replace("utm_", "")}: ${v}`).join(" · ") : "";
        return (
          <li key={cv.id} className="rounded-lg border p-3">
            <div className="flex justify-between gap-2"><span className="font-medium">{dd.form ?? (cv.origin === "site" ? "Formulário do site" : "Página interna")}</span><span className="text-xs text-muted-foreground">{new Date(cv.created_at).toLocaleString("pt-BR")}</span></div>
            {src.page && <p className="truncate text-xs text-muted-foreground">{src.page}</p>}
            {metaAttribution(src.utm, src.referrer) && <span className="mr-1 inline-block rounded bg-[#1877f2]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#1459c7]">Meta Ads</span>}
            {utm && <p className="text-xs text-muted-foreground">{utm}</p>}
            {fields.length > 0 && <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">{fields.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>}
          </li>
        );
      })}
    </ul>
  );
}

function CompanyDialog({ open, onOpenChange, lead }: { open: boolean; onOpenChange: (v: boolean) => void; lead: { id: string; name: string; role: string; email: string; phone: string; ownerId: string | null; company: string } }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(updateLead);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Associar empresa</DialogTitle></DialogHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault();
          const companyName = String(new FormData(e.currentTarget).get("company") ?? "").trim();
          setBusy(true);
          try { await fn({ data: { tenantId: tenant.id, id: lead.id, name: lead.name, role: lead.role, email: lead.email, phone: lead.phone, companyName } }); toast.success(companyName ? "Empresa associada" : "Empresa removida"); await qc.invalidateQueries(); onOpenChange(false); }
          catch (err) { toast.error((err as Error).message); }
          finally { setBusy(false); }
        }}>
          <label className="grid gap-1 text-sm">Nome da empresa<Input name="company" defaultValue={lead.company} placeholder="Busca pelo nome; cria se não existir" autoFocus /></label>
          <p className="text-xs text-muted-foreground">Deixe vazio para remover a associação.</p>
          <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewDealDialog({ contactId, open, onOpenChange }: { contactId: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(createDeal);
  const navigate = Route.useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Criar negócio</DialogTitle></DialogHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          setBusy(true);
          try { const r = await fn({ data: { tenantId: tenant.id, contactId, ...f } }); navigate({ to: "/crm/oportunidades/$id", params: { id: r.id } }); }
          catch (err) { toast.error((err as Error).message); }
          finally { setBusy(false); }
        }}>
          <label className="grid gap-1 text-sm">Nome do negócio *<Input name="title" required /></label>
          <div className="grid grid-cols-2 gap-3"><label className="grid gap-1 text-sm">Setup (R$)<Input name="setup" type="number" min={0} step="0.01" /></label><label className="grid gap-1 text-sm">Valor mensal (R$)<Input name="mrr" type="number" min={0} step="0.01" /></label></div>
          <Button type="submit" disabled={busy}>{busy ? "Criando…" : "Criar negócio"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MergeLead({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const tenant = useActiveTenant();
  const find = useServerFn(findMergeCandidates);
  const merge = useServerFn(mergeLeads);
  const qc = useQueryClient();
  const open = true;
  const setOpen = (v: boolean) => { if (!v) onDone(); };
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["merge-candidates", tenant.id, id, term], enabled: open, queryFn: () => find({ data: { tenantId: tenant.id, id, q: term } }) });
  return (
    <section className="w-full">
      <p className="mb-2 text-xs text-muted-foreground">Conversas, conversões, oportunidades, notas e contatos do outro lead passam para <strong>{name}</strong>, e o duplicado é removido.</p>
      <Input placeholder="Buscar por nome, telefone ou e-mail" value={term} onChange={(e) => setTerm(e.target.value)} />
      <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">
        {q.isLoading ? <li className="text-muted-foreground">Buscando…</li> : !(q.data ?? []).length ? <li className="text-muted-foreground">Nenhum lead parecido encontrado.</li> : q.data!.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg border p-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.name}{r.strong && <span className="ml-2 rounded bg-accent px-1.5 text-[10px]">mesmo contato</span>}</p>
              <p className="truncate text-xs text-muted-foreground">{(r.identities ?? []).map((i) => i.normalized_value).join(" · ") || "sem contato"} · {r.source_first ?? "—"}</p>
            </div>
            <Button size="sm" disabled={!!busy} onClick={async () => {
              if (!confirm(`Unificar "${r.name}" em "${name}"? Isso não pode ser desfeito.`)) return;
              setBusy(r.id);
              try { await merge({ data: { tenantId: tenant.id, keepId: id, dropId: r.id } }); toast.success("Leads unificados"); setOpen(false); qc.invalidateQueries(); }
              catch (e) { toast.error((e as Error).message); }
              setBusy(null);
            }}>{busy === r.id ? "Unificando…" : "Unificar"}</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Origem Meta (Facebook/Instagram): primeira e última conversão atribuídas, com campanha, conjunto e anúncio das UTMs. */
function MetaOrigin({ conversions }: { conversions: { created_at: string; source: unknown }[] }) {
  const hits = conversions
    .map((cv) => { const s = (cv.source ?? {}) as { utm?: Record<string, unknown>; referrer?: string | null }; return { at: cv.created_at, m: metaAttribution(s.utm, s.referrer) }; })
    .filter((x): x is { at: string; m: NonNullable<ReturnType<typeof metaAttribution>> } => !!x.m)
    .sort((a, b) => a.at.localeCompare(b.at));
  if (!hits.length) return null;
  const last = hits[hits.length - 1];
  const rows: [string, string | null][] = [["Campanha", last.m.campaign], ["Conjunto", last.m.adset], ["Anúncio", last.m.ad], ["Posicionamento", last.m.placement], ["ID da campanha", last.m.campaignId]];
  return (
    <div className="mt-3 rounded-lg border border-[#1877f2]/30 bg-[#1877f2]/5 p-3 text-xs">
      <p className="mb-1.5 flex flex-wrap items-center gap-1.5 font-semibold text-[#1459c7]">Meta · {last.m.platform} <span className="rounded bg-background px-1.5 py-0.5 font-medium text-foreground">{last.m.paid ? "anúncio pago" : "orgânico"}</span>{hits.length > 1 && <span className="font-normal text-muted-foreground">{hits.length} conversões vindas da Meta</span>}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}
        <dt className="text-muted-foreground">Última conversão</dt><dd>{new Date(last.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd>
        {hits.length > 1 && <><dt className="text-muted-foreground">Primeira</dt><dd>{hits[0].m.campaign ?? hits[0].m.platform} · {new Date(hits[0].at).toLocaleDateString("pt-BR")}</dd></>}
      </dl>
      {!last.m.campaign && last.m.clickId && <p className="mt-1.5 text-muted-foreground">Veio de anúncio da Meta, mas o link não tem UTMs. Configure os parâmetros de URL no Gerenciador de Anúncios para ver campanha, conjunto e anúncio.</p>}
    </div>
  );
}

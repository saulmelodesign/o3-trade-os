import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Building2, Mail, Phone, Plus } from "lucide-react";
import { createDeal, findMergeCandidates, getLead, mergeLeads, updateLead } from "@/lib/crm.functions";
import { crmOwners } from "@/lib/company.functions";
import { metaAttribution, visibleFormFields } from "@/lib/revenue-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { formatBRL } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { AddressForm } from "@/components/revenue/address-form";
import { NotesBox, TasksBox } from "@/components/revenue/notes-tasks";
import { LeadEmailPanel } from "@/components/revenue/lead-email-panel";
import { LeadEngagementCard } from "@/components/revenue/lead-engagement";
import { RecordSelectFields } from "@/components/revenue/crm-select-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/crm/leads/$id")({
  head: () => ({ meta: [{ title: "Lead — Azify Revenue" }, { name: "description", content: "Cadastro do lead." }] }),
  component: LeadPage,
});

function LeadPage() {
  const { id } = Route.useParams();
  const tenant = useActiveTenant();
  const fn = useServerFn(getLead);
  const q = useQuery({ queryKey: ["lead", tenant.id, id], queryFn: () => fn({ data: { tenantId: tenant.id, id } }), retry: 3, retryDelay: (n) => 400 * (n + 1) });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="space-y-2 p-6"><ErrorState message={(q.error as Error).message} /><Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div>;
  const c = q.data;
  if (!c) return <div className="p-6"><ErrorState message="Lead não encontrado nesta empresa." /></div>;
  const company = c.company as { id: string; name: string; segment: string | null } | null;
  const ids = (c.identities ?? []) as { id: string; channel: string; normalized_value: string }[];

  return (
    <div className="p-6 lg:px-8">
      <Link to="/crm/leads" search={{ q: "", period: "all", page: 0 }} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Leads</Link>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Building2 className="h-3.5 w-3.5" /> {company?<Link to="/crm/empresa/$id" params={{id:company.id}} className="text-primary hover:underline">{company.name}</Link>:"Sem empresa"}</p>
            <h1 className="mt-1 text-xl font-semibold">{c.name}</h1>
            <p className="text-sm text-muted-foreground">{c.role ?? "Cargo não informado"} · Score {c.score}</p>
            <ul className="mt-4 space-y-1 text-sm">
              {ids.map((i) => (
                <li key={i.id} className="flex items-center gap-2">{i.channel === "email" ? <Mail className="h-4 w-4 text-muted-foreground" /> : <Phone className="h-4 w-4 text-muted-foreground" />} {i.normalized_value}</li>
              ))}
              {ids.length === 0 && <li className="text-muted-foreground">Sem telefone ou e-mail</li>}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Origem: {c.source_first ?? "—"}{c.source_last && c.source_last !== c.source_first ? ` · Última: ${c.source_last}` : ""}</p>
            <MetaOrigin conversions={c.conversions as { created_at: string; source: unknown }[]} />
            {c.last_conversion_at && <p className="text-xs text-muted-foreground">Última conversão: {new Date(c.last_conversion_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>}
          </section>
          <div className="flex flex-wrap gap-2">
            <EditLead ownerId={c.owner_id} id={c.id} name={c.name} role={c.role ?? ""} companyName={company?.name ?? ""} email={ids.find((i) => i.channel === "email")?.normalized_value ?? ""} phone={ids.find((i) => i.channel !== "email")?.normalized_value ?? ""} />
            <MergeLead id={c.id} name={c.name} />
          </div>
          <section className="rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-3 text-sm font-semibold">Campos personalizados</h2><RecordSelectFields entity="contact" recordId={c.id} /></section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Oportunidades</h2><NewDeal contactId={c.id} /></div>
            {c.deals.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma oportunidade.</p> : (
              <ul className="space-y-2">
                {c.deals.map((dc) => {
                  const d = dc.deal as { id: string; title: string; amount: number; stage: { name: string } | null } | null;
                  if (!d) return null;
                  return (
                    <li key={d.id}>
                      <Link to="/crm/oportunidades/$id" params={{ id: d.id }} className="flex justify-between rounded-lg border p-3 text-sm hover:border-primary">
                        <span className="font-medium">{d.title}</span><span className="text-muted-foreground">{d.stage?.name} · {formatBRL(d.amount)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {c.abm.length > 0 && (
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="mb-2 text-sm font-semibold">Conta ABM vinculada</h2>
              {c.abm.map((a) => <p key={a.id} className="text-sm">Onda {a.wave} · {a.cluster} · {a.phase}</p>)}
              <p className="mt-1 text-xs text-muted-foreground">Usa o endereço de entrega deste lead.</p>
            </section>
          )}
        </div>
        <div className="space-y-4">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold">Endereço de entrega</h2>
            <AddressForm key={c.address?.version ?? 0} contactId={c.id} address={c.address} />
          </section>
          {c.conversions.length > 0 && (
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold">Conversões em formulários</h2>
              <ul className="space-y-2 text-sm">
                {c.conversions.map((cv) => {
                  const dd = (cv.data ?? {}) as { form?: string | null; nome?: string; fields?: Record<string, unknown> };
                  const raw = dd.fields ?? Object.fromEntries(Object.entries(cv.data ?? {}).filter(([k]) => k !== "form" && k !== "lead"));
                  const fields = visibleFormFields(raw as Record<string, unknown>);
                  const src = (cv.source ?? {}) as { page?: string | null; utm?: Record<string, string>; ref?: string | null };
                  const utm = src.utm ? Object.entries(src.utm).map(([k, v]) => `${k.replace("utm_", "")}: ${v}`).join(" · ") : "";
                  return (
                    <li key={cv.id} className="rounded-lg border p-3">
                      <div className="flex justify-between gap-2"><span className="font-medium">{dd.form ?? (cv.origin === "site" ? "Formulário do site" : "Página interna")}</span><span className="text-xs text-muted-foreground">{new Date(cv.created_at).toLocaleString("pt-BR")}</span></div>
                      {src.page && <p className="truncate text-xs text-muted-foreground">{src.page}</p>}
                      {metaAttribution(src.utm, (src as { referrer?: string | null }).referrer) && <span className="mr-1 inline-block rounded bg-[#1877f2]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#1459c7]">Meta Ads</span>}
                      {utm && <p className="text-xs text-muted-foreground">{utm}</p>}
                      {fields.length > 0 && (
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                          {fields.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>)}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <LeadEngagementCard contactId={c.id} />
          <LeadEmailPanel contactId={c.id} />
          <section className="rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-3 text-sm font-semibold">Tarefas</h2><TasksBox tasks={c.tasks} context={{ contact: { id: c.id, name: c.name }, deals: c.deals.flatMap((dc) => { const d = dc.deal as { id: string; title: string } | null; return d ? [{ id: d.id, name: d.title }] : []; }) }} /></section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-3 text-sm font-semibold">Anotações</h2><NotesBox notes={c.notes} target={{ contactId: c.id }} /></section>
        </div>
      </div>
    </div>
  );
}

function EditLead(props: { id: string; name: string; role: string; companyName: string; email: string; phone: string;ownerId:string|null }) {
  const tenant = useActiveTenant();
  const ownersFn=useServerFn(crmOwners);
  const owners=useQuery({queryKey:["crm-owners",tenant.id],queryFn:()=>ownersFn({data:{tenantId:tenant.id}})});
  const fn = useServerFn(updateLead);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Editar dados</Button>;
  return (
    <form
      className="grid w-full gap-3 rounded-2xl border bg-card p-5 shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        try { await fn({ data: { tenantId: tenant.id, id: props.id, ...f } }); toast.success("Lead atualizado"); setOpen(false); qc.invalidateQueries(); }
        catch (err) { toast.error((err as Error).message); }
      }}
    >
      <div className="grid gap-1"><Label htmlFor="e-name">Nome</Label><Input id="e-name" name="name" defaultValue={props.name} required /></div>
      <div className="grid gap-1"><Label htmlFor="e-role">Cargo</Label><Input id="e-role" name="role" defaultValue={props.role} /></div>
      <div className="grid gap-1"><Label htmlFor="e-co">Empresa</Label><Input id="e-co" name="companyName" defaultValue={props.companyName} /></div>
      <div className="grid gap-1"><Label htmlFor="e-mail">E-mail</Label><Input id="e-mail" name="email" type="email" defaultValue={props.email} placeholder="nome@empresa.com" /></div>
      <label className="grid gap-1 text-sm">Responsável *<select name="ownerId" required defaultValue={props.ownerId??""} className="h-9 rounded-lg border bg-background px-2"><option value="">Selecione um usuário</option>{owners.data?.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>{owners.error&&<span className="text-xs text-destructive">Não foi possível carregar os usuários.</span>}</label>
      <div className="grid gap-1"><Label htmlFor="e-phone">Telefone / WhatsApp</Label><Input id="e-phone" name="phone" defaultValue={props.phone} placeholder="11 99999-9999" /></div>
      <div className="flex gap-2"><Button size="sm" type="submit">Salvar</Button><Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button></div>
    </form>
  );
}

function NewDeal({ contactId }: { contactId: string }) {
  const tenant = useActiveTenant();
  const fn = useServerFn(createDeal);
  const navigate = Route.useNavigate();
  const [open, setOpen] = useState(false);
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="mr-1 h-3.5 w-3.5" /> Nova</Button>;
  return (
    <form
      className="flex w-full flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        try { const r = await fn({ data: { tenantId: tenant.id, contactId, ...f } }); navigate({ to: "/crm/oportunidades/$id", params: { id: r.id } }); }
        catch (err) { toast.error((err as Error).message); }
      }}
    >
      <Input name="title" placeholder="Título" required aria-label="Título da oportunidade" className="flex-1" />
      <Input name="amount" type="number" min={0} placeholder="Valor (R$)" aria-label="Valor" className="w-32" />
      <Button size="sm" type="submit">Criar</Button>
    </form>
  );
}

function MergeLead({ id, name }: { id: string; name: string }) {
  const tenant = useActiveTenant();
  const find = useServerFn(findMergeCandidates);
  const merge = useServerFn(mergeLeads);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["merge-candidates", tenant.id, id, term], enabled: open, queryFn: () => find({ data: { tenantId: tenant.id, id, q: term } }) });
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Unificar lead</Button>;
  return (
    <section className="w-full rounded-2xl border bg-card p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Unificar com outro lead</h2><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Fechar</Button></div>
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

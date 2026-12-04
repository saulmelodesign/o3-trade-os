import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, CheckSquare, ChevronLeft, Globe, StickyNote } from "lucide-react";
import { getCompany } from "@/lib/company.functions";
import { saveNativeProperty } from "@/lib/crm-properties.functions";
import { OPT, formatCnpj } from "@/lib/crm-properties-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { formatBRL } from "@/lib/crm-core";
import { ErrorState, LoadingState } from "@/components/revenue/states";
import { TaskDialog } from "@/components/revenue/task-editor";
import { ActivityTimeline, AssociationCard, AssociationItem, Card, PropertyCards, RecordHeader, RecordShell, type NativeValue } from "@/components/revenue/record-page";
import { NoteComposer } from "@/components/revenue/record-actions";
import { ProcessLinks } from "@/components/revenue/process-links";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/empresa/$id")({
  head: () => ({ meta: [{ title: "Empresa — Azify Revenue" }, { name: "description", content: "Registro da empresa." }] }),
  component: CompanyPage,
});

type Company = { id: string; name: string; domain: string | null; segment: string | null; employees: number | null; description: string | null; created_at: string; cnpj?: string | null; legal_name?: string | null; city?: string | null; state?: string | null; hubspot_id?: string | null };

function CompanyPage() {
  const tenant = useActiveTenant();
  const { id } = Route.useParams();
  const load = useServerFn(getCompany);
  const saveNative = useServerFn(saveNativeProperty);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["company", tenant.id, id], queryFn: () => load({ data: { tenantId: tenant.id, id } }) });
  const [tab, setTab] = useState<"overview" | "activities">("overview");
  const [actTab, setActTab] = useState("all");
  const [note, setNote] = useState(false);
  const [task, setTask] = useState(false);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="p-6"><ErrorState message={(q.error as Error).message} /></div>;
  const r = q.data!;
  const c = r.company as unknown as Company;
  const seg = c.segment && !(OPT.segmento as readonly string[]).includes(c.segment) ? [c.segment, ...OPT.segmento] : [...OPT.segmento];
  const native: Record<string, NativeValue> = {
    name: { value: c.name },
    domain: { value: c.domain ?? "" },
    segment: { value: c.segment ?? "", options: seg.map((s) => ({ value: s, label: s })) },
    cnpj: { value: c.cnpj ?? "", display: c.cnpj ? formatCnpj(c.cnpj) : "--" },
    legal_name: { value: c.legal_name ?? "" },
    city: { value: c.city ?? "" },
    state: { value: c.state ?? "" },
    employees: { value: c.employees == null ? "" : String(c.employees) },
    description: { value: c.description ?? "" },
    hubspot_id: { value: c.hubspot_id ?? "" },
    created_at: { value: c.created_at, display: new Date(c.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) },
  };
  async function onSaveNative(key: string, value: string) {
    await saveNative({ data: { tenantId: tenant.id, entity: "company", recordId: id, key, value } });
    toast.success("Propriedade atualizada");
    await qc.invalidateQueries({ queryKey: ["company", tenant.id, id] });
  }
  const openDeals = r.deals.filter((d) => d.status === "aberto");
  return (
    <>
      <RecordShell
        left={<>
          <RecordHeader
            back={<Link to="/crm/empresas" className="inline-flex items-center gap-1 font-medium hover:text-primary"><ChevronLeft className="h-4 w-4" />Empresas</Link>}
            title={c.name}
            subtitle={c.domain}
            copy={c.domain}
            icon={<Building2 className="h-5 w-5" />}
            extra={(c.city || c.state) && <p className="mt-0.5 text-xs text-muted-foreground">{[c.city, c.state].filter(Boolean).join(" / ")}</p>}
            quick={[
              { key: "note", label: "Obs.", icon: StickyNote, onClick: () => { setNote(true); setTab("activities"); setActTab("note"); } },
              { key: "task", label: "Tarefa", icon: CheckSquare, onClick: () => setTask(true) },
              { key: "site", label: "Site", icon: Globe, onClick: () => c.domain && window.open(`https://${c.domain}`, "_blank", "noopener"), disabled: !c.domain },
            ]}
          />
          <PropertyCards entity="company" recordId={c.id} native={native} onSaveNative={onSaveNative} />
        </>}
        center={<>
          <div className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card text-sm shadow-sm">
            {([["overview", "Visão geral"], ["activities", "Atividades"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={cn("py-3", tab === k ? "bg-background font-semibold shadow-[inset_0_-2px_0_hsl(var(--primary))]" : "bg-muted/50 text-muted-foreground hover:text-foreground")}>{l}</button>)}
          </div>
          {tab === "overview" ? (
            <div className="space-y-4">
              <ProcessLinks companyId={c.id} />
              <Card title="Destaques dos dados">
                <dl className="grid gap-4 sm:grid-cols-4">
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Data de criação</dt><dd className="mt-1 text-sm">{native.created_at.display}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Segmento</dt><dd className="mt-1 text-sm">{c.segment ?? "--"}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Negócios abertos</dt><dd className="mt-1 text-sm">{openDeals.length}</dd></div>
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Contatos</dt><dd className="mt-1 text-sm">{r.contacts.length}</dd></div>
                </dl>
              </Card>
              <Card title="Atividades recentes"><ActivityTimeline entity="company" recordId={c.id} tab="all" onTab={() => setTab("activities")} /></Card>
            </div>
          ) : (
            <section className="rounded-lg border bg-card p-4 shadow-sm">
              <ActivityTimeline entity="company" recordId={c.id} tab={actTab} onTab={setActTab} composer={note ? <NoteComposer target={{ companyId: c.id }} onDone={() => setNote(false)} /> : <button type="button" onClick={() => setNote(true)} className="mb-4 w-full rounded-lg border border-dashed p-3 text-left text-sm text-muted-foreground hover:border-primary">Criar observação…</button>} />
            </section>
          )}
        </>}
        right={<>
          <AssociationCard title="Contatos" count={r.contacts.length} empty="Nenhum contato associado.">
            {r.contacts.map((p) => <AssociationItem key={p.id} to="/crm/leads/$id" id={p.id} title={p.name} lines={[p.role]} />)}
          </AssociationCard>
          <AssociationCard title="Negócios" count={r.deals.length} empty="Nenhum negócio associado.">
            {r.deals.map((d) => <AssociationItem key={d.id} to="/crm/oportunidades/$id" id={d.id} title={d.title} lines={[`Valor: ${d.currency === "BRL" || !d.currency ? formatBRL(d.amount) : d.amount?.toLocaleString("pt-BR", { style: "currency", currency: d.currency }) ?? "--"}`, `Etapa: ${(d.stage as { name: string } | null)?.name ?? "--"}`]} />)}
          </AssociationCard>
        </>}
      />
      <TaskDialog open={task} onOpenChange={setTask} />
    </>
  );
}

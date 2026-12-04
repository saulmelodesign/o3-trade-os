import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Lock, Plus, Search } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getRecordProperties, savePropertyDefinition, type PropertyField } from "@/lib/crm-properties.functions";
import { ENTITY_LABEL, NATIVE_PROPERTIES, PROPERTY_TYPES, fold, type CrmEntity, type PropertyType } from "@/lib/crm-properties-core";
import { SelectOptionsEditor } from "./select-options-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

// Configurações → Propriedades (como "Propriedades" do HubSpot): lista por objeto, criação e edição
// de campos de todos os tipos, grupo, ordem, opções e etapas em que o campo é obrigatório.

type Stage = { id: string; name: string; pipeline_id: string | null };
const typeLabel = (t: string) => PROPERTY_TYPES.find((x) => x.key === t)?.label ?? t;

export function PropertiesSettings({ stages, initialEntity }: { stages: Stage[]; initialEntity?: CrmEntity }) {
  const tenant = useActiveTenant();
  const [entity, setEntity] = useState<CrmEntity>(initialEntity ?? "contact");
  const [term, setTerm] = useState("");
  const [group, setGroup] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<PropertyField | "new" | null>(null);
  const load = useServerFn(getRecordProperties);
  const q = useQuery({ queryKey: ["record-properties", tenant.id, entity, "defs"], queryFn: () => load({ data: { tenantId: tenant.id, entity } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  const fields = q.data?.fields ?? [];
  const groups = useMemo(() => [...new Set([...NATIVE_PROPERTIES[entity].map((n) => n.group), ...fields.map((f) => f.group_name)])], [entity, fields]);
  const n = fold(term);
  const rows = [
    ...NATIVE_PROPERTIES[entity].map((p) => ({ id: `n:${p.key}`, label: p.label, group: p.group, type: p.type, hubspot: p.hubspot ?? null, system: true, archived: false, stagesTxt: "", field: null as PropertyField | null })),
    ...fields.map((f) => ({ id: f.id, label: f.label, group: f.group_name, type: f.field_type, hubspot: f.source_label, system: false, archived: f.archived, stagesTxt: stages.filter((s) => f.required_stage_ids.includes(s.id)).map((s) => s.name).join(", "), field: f })),
  ].filter((r) => (!n || fold(`${r.label} ${r.hubspot ?? ""}`).includes(n)) && (!group || r.group === group) && (showArchived || !r.archived));
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Propriedades</h2><p className="text-xs text-muted-foreground">Campos de contatos, empresas e negócios. Os campos com cadeado são do sistema.</p></div>
        {canEdit && <Button size="sm" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />Criar propriedade</Button>}
      </div>
      <nav className="flex gap-5 border-b" aria-label="Objeto">
        {(["contact", "company", "deal"] as CrmEntity[]).map((e) => <button key={e} type="button" onClick={() => { setEntity(e); setGroup(""); }} className={cn("-mb-px border-b-2 pb-2 text-sm", entity === e ? "border-primary font-semibold" : "border-transparent text-muted-foreground")}>{ENTITY_LABEL[e].many}</button>)}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-9 w-64 items-center gap-2 rounded-lg border px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Pesquisar propriedades" aria-label="Pesquisar propriedades" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
        <select aria-label="Grupo" value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="">Todos os grupos</option>{groups.map((g) => <option key={g}>{g}</option>)}</select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Mostrar arquivadas</label>
        <span className="text-xs text-muted-foreground">{rows.length} propriedades</span>
      </div>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : q.error ? <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-2">Nome</th><th className="px-3 py-2">Grupo</th><th className="px-3 py-2">Tipo do campo</th>{entity === "deal" && <th className="px-3 py-2">Obrigatório em</th>}<th className="px-3 py-2">Coluna no HubSpot</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={cn("border-t", r.archived && "opacity-50")}>
                  <td className="px-3 py-2">
                    {r.field && canEdit ? <button type="button" onClick={() => setEditing(r.field)} className="text-left font-medium text-primary hover:underline">{r.label}</button> : <span className="inline-flex items-center gap-1.5 font-medium">{r.label}{r.system && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Propriedade do sistema" />}</span>}
                    {r.archived && <span className="ml-2 text-xs">(arquivada)</span>}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.group}</td>
                  <td className="px-3 py-2 text-muted-foreground">{({ owner: "Usuário AzifyOS", stage: "Etapa do pipeline", lifecycle: "Seleção de menu suspenso" } as Record<string, string>)[r.type] ?? typeLabel(r.type)}</td>
                  {entity === "deal" && <td className="px-3 py-2 text-muted-foreground">{r.stagesTxt || "--"}</td>}
                  <td className="px-3 py-2 text-xs text-muted-foreground">{r.hubspot ?? "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>{editing === "new" ? `Criar propriedade de ${ENTITY_LABEL[entity].one.toLowerCase()}` : "Editar propriedade"}</SheetTitle></SheetHeader>
          {editing && <PropertyForm key={editing === "new" ? "new" : editing.id} entity={entity} field={editing === "new" ? null : editing} groups={groups} stages={stages} onDone={() => setEditing(null)} />}
        </SheetContent>
      </Sheet>
    </section>
  );
}

function PropertyForm({ entity, field, groups, stages, onDone }: { entity: CrmEntity; field: PropertyField | null; groups: string[]; stages: Stage[]; onDone: () => void }) {
  const tenant = useActiveTenant();
  const save = useServerFn(savePropertyDefinition);
  const qc = useQueryClient();
  const [label, setLabel] = useState(field?.label ?? "");
  const [type, setType] = useState<PropertyType>(field?.field_type ?? "text");
  const [grp, setGrp] = useState(field?.group_name ?? groups[0] ?? "Informações adicionais");
  const [newGroup, setNewGroup] = useState("");
  const [description, setDescription] = useState(field?.description ?? "");
  const [position, setPosition] = useState(String(field?.position ?? ""));
  const [options, setOptions] = useState("");
  const [req, setReq] = useState<string[]>(field?.required_stage_ids ?? []);
  const [archived, setArchived] = useState(field?.archived ?? false);
  const [busy, setBusy] = useState(false);
  const isSelect = type === "select" || type === "multiselect";
  const allowedTypes = field ? PROPERTY_TYPES.filter((t) => t.key === field.field_type || (["text", "textarea"].includes(field.field_type) && ["text", "textarea"].includes(t.key)) || (field.field_type === "select" && t.key === "multiselect")) : PROPERTY_TYPES;
  return (
    <form className="mt-4 space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        await save({ data: { tenantId: tenant.id, id: field?.id, entity, label, type, group: newGroup.trim() || grp, description, position: position === "" ? null : Number(position), requiredStageIds: req, archived, options: options.split("\n") } });
        toast.success(field ? "Propriedade atualizada" : "Propriedade criada");
        await qc.invalidateQueries({ queryKey: ["record-properties"] });
        onDone();
      } catch (err) { toast.error((err as Error).message); }
      finally { setBusy(false); }
    }}>
      <label className="grid gap-1 text-sm">Rótulo *<Input required maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      {field && <p className="text-xs text-muted-foreground">Nome interno: <code>{field.internal_name}</code>{field.source_label && <> · Coluna no HubSpot: {field.source_label}</>}</p>}
      <label className="grid gap-1 text-sm">Tipo do campo *
        <select value={type} onChange={(e) => setType(e.target.value as PropertyType)} className="h-9 rounded-lg border bg-background px-2">{allowedTypes.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">Grupo<select value={grp} onChange={(e) => setGrp(e.target.value)} className="h-9 rounded-lg border bg-background px-2">{[...new Set([...groups, grp])].map((g) => <option key={g}>{g}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Ou novo grupo<Input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} maxLength={80} placeholder="Ex.: Onboarding" /></label>
      </div>
      <label className="grid gap-1 text-sm">Ordem no grupo<Input type="number" value={position} onChange={(e) => setPosition(e.target.value)} placeholder="Menor aparece antes" /></label>
      <label className="grid gap-1 text-sm">Descrição<Textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
      {isSelect && !field && <label className="grid gap-1 text-sm">Opções, uma por linha *<Textarea rows={6} value={options} onChange={(e) => setOptions(e.target.value)} /></label>}
      {isSelect && field && <div className="rounded-lg border p-3"><p className="mb-2 text-sm font-medium">Opções</p><SelectOptionsEditor kind="crm" fieldId={field.id} onSaved={() => void qc.invalidateQueries({ queryKey: ["record-properties"] })} /></div>}
      {entity === "deal" && (
        <fieldset className="rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Obrigatório para entrar na etapa</legend>
          <div className="grid gap-1 sm:grid-cols-2">{stages.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={req.includes(s.id)} onChange={(e) => setReq(e.target.checked ? [...req, s.id] : req.filter((x) => x !== s.id))} />{s.name}</label>)}</div>
        </fieldset>
      )}
      {field && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Arquivar (some do registro; valores ficam guardados)</label>}
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button><Button type="button" variant="ghost" onClick={onDone}>Cancelar</Button></div>
    </form>
  );
}

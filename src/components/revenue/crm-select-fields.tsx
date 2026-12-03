import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getCrmSelectFields, saveCrmSelectField, saveCrmSelectValue, type SelectEntity, type SelectField } from "@/lib/select-fields.functions";
import { SelectOptionsEditor } from "@/components/revenue/select-options-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const entities: Record<SelectEntity, string> = { contact: "Leads", company: "Empresas", deal: "Oportunidades" };
const slug = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64);

export function CrmSelectFieldsSettings() {
  const tenant = useActiveTenant();
  const [entity, setEntity] = useState<SelectEntity>("contact");
  const [selected, setSelected] = useState<string | null>(null);
  const [newField, setNewField] = useState(false);
  const [label, setLabel] = useState("");
  const [internal, setInternal] = useState("");
  const [multiple, setMultiple] = useState(false);
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useServerFn(getCrmSelectFields);
  const save = useServerFn(saveCrmSelectField);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["crm-select-fields", tenant.id, entity], queryFn: () => list({ data: { tenantId: tenant.id, entity } }) });
  const canEdit = tenant.role === "admin" || tenant.role === "gestor";
  const fields = q.data?.fields ?? [];
  const selectedField = fields.find(f => f.id === selected);
  const refresh = () => qc.invalidateQueries({ queryKey: ["crm-select-fields", tenant.id] });
  const create = async () => {
    setBusy(true);
    try {
      const r = await save({ data: { tenantId: tenant.id, entity, internalName: internal, label, multiple, required } });
      await refresh(); setSelected(r.id); setNewField(false); setLabel(""); setInternal(""); toast.success("Campo criado. Adicione as opções abaixo.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const update = async (f: SelectField, changes: Partial<SelectField>) => {
    try { await save({ data: { tenantId: tenant.id, entity, id: f.id, label: changes.label ?? f.label, required: changes.required ?? f.required, archived: changes.archived ?? f.archived } }); await refresh(); toast.success("Campo atualizado"); }
    catch (e) { toast.error((e as Error).message); }
  };
  return <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm lg:col-span-2">
    <div><h2 className="font-semibold">Campos de seleção</h2><p className="text-xs text-muted-foreground">Crie listas para leads, empresas e oportunidades. Os valores salvos usam nomes internos estáveis; rótulos podem mudar sem perder histórico.</p></div>
    <div className="flex flex-wrap items-center gap-2"><label className="text-sm">Módulo <select className="ml-2 h-9 rounded-lg border bg-background px-2" value={entity} onChange={e => { setEntity(e.target.value as SelectEntity); setSelected(null); setNewField(false); }}>{Object.entries(entities).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>{canEdit && <Button size="sm" onClick={() => { setNewField(true); setSelected(null); }}>Criar campo</Button>}</div>
    {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando campos…</p> : q.error ? <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p> : <div className="grid gap-2 md:grid-cols-2">{fields.map(f => <button type="button" key={f.id} onClick={() => { setSelected(f.id); setNewField(false); }} className={`rounded-xl border p-3 text-left text-sm ${selected === f.id ? "border-primary bg-primary/5" : "hover:border-primary/40"}`}><span className="font-medium">{f.label}</span>{f.archived && <span className="ml-2 text-xs text-muted-foreground">Arquivado</span>}<span className="block text-xs text-muted-foreground">{f.multiple ? "Múltipla escolha" : "Seleção única"} · {f.required ? "Obrigatório" : "Opcional"} · {f.internal_name}</span></button>)}</div>}
    {newField && canEdit && <form className="grid gap-3 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void create(); }}><label className="grid gap-1 text-sm">Rótulo *<Input required maxLength={120} value={label} onChange={e => { setLabel(e.target.value); setInternal(slug(e.target.value)); }} /></label><label className="grid gap-1 text-sm">Nome interno *<Input required pattern="[a-z][a-z0-9_]{1,63}" value={internal} onChange={e => setInternal(slug(e.target.value))} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={multiple} onChange={e => setMultiple(e.target.checked)} /> Permitir várias opções</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={required} onChange={e => setRequired(e.target.checked)} /> Obrigatório nos formulários públicos</label><div className="flex gap-2 sm:col-span-2"><Button disabled={busy}>Criar campo</Button><Button type="button" variant="ghost" onClick={() => setNewField(false)}>Cancelar</Button></div></form>}
    {selectedField && <div className="space-y-4 rounded-xl border bg-muted/20 p-4"><div className="flex flex-wrap items-center gap-3"><h3 className="font-semibold">{selectedField.label}</h3>{canEdit && <><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedField.required} onChange={e => void update(selectedField, { required: e.target.checked })} /> Obrigatório na ficha</label><Button size="sm" variant="outline" onClick={() => { const next = window.prompt("Novo rótulo", selectedField.label)?.trim(); if (next && next !== selectedField.label) void update(selectedField, { label: next }); }}>Renomear</Button><Button size="sm" variant="outline" onClick={() => void update(selectedField, { archived: !selectedField.archived })}>{selectedField.archived ? "Reativar" : "Arquivar campo"}</Button></>}</div><SelectOptionsEditor kind="crm" fieldId={selectedField.id} readOnly={!canEdit} /></div>}
  </section>;
}

export function RecordSelectFields({ entity, recordId }: { entity: SelectEntity; recordId: string }) {
  const tenant = useActiveTenant();
  const load = useServerFn(getCrmSelectFields);
  const save = useServerFn(saveCrmSelectValue);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["crm-select-fields", tenant.id, entity, recordId], queryFn: () => load({ data: { tenantId: tenant.id, entity, recordId } }) });
  const [saving, setSaving] = useState<string | null>(null);
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando campos…</p>;
  if (q.error) return <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p>;
  const fields = q.data?.fields.filter(f => !f.archived) ?? [];
  if (!fields.length) return <p className="text-sm text-muted-foreground">Nenhum campo de seleção configurado.</p>;
  const onChange = async (field: SelectField, value: string[]) => {
    setSaving(field.id);
    try { await save({ data: { tenantId: tenant.id, fieldId: field.id, recordId, value } }); await qc.invalidateQueries({ queryKey: ["crm-select-fields", tenant.id, entity, recordId] }); toast.success("Campo atualizado"); }
    catch (e) { toast.error((e as Error).message); } finally { setSaving(null); }
  };
  return <div className="grid gap-3">{fields.map(field => {
    const current = q.data?.values.find(v => v.field_id === field.id)?.value ?? [];
    const options = q.data?.options.filter(o => o.crm_field_id === field.id) ?? [];
    return <label key={field.id} className="grid gap-1 text-sm"><span className="font-medium">{field.label}{field.required && <span className="text-destructive"> *</span>}</span><select aria-label={field.label} className="min-h-9 rounded-lg border bg-background px-2 py-1" multiple={field.multiple} size={field.multiple ? Math.min(5, Math.max(2, options.length)) : undefined} disabled={saving === field.id} value={field.multiple ? current : current[0] ?? ""} onChange={e => void onChange(field, field.multiple ? Array.from(e.target.selectedOptions, x => x.value).filter(Boolean) : e.target.value ? [e.target.value] : [])}>{!field.multiple && <option value="">Escolher…</option>}{options.map(o => <option key={o.id} value={o.internal_name} disabled={o.archived && !current.includes(o.internal_name)}>{o.label}{o.archived ? " (arquivada)" : ""}</option>)}</select></label>;
  })}</div>;
}

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { getSelectOptions, saveSelectOptions, type SelectOption } from "@/lib/select-fields.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function keyFor(label: string) {
  return label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64);
}

export function SelectOptionsEditor({ kind, fieldId, onSaved, readOnly = false }: { kind: "crm" | "process"; fieldId: string; onSaved?: () => void; readOnly?: boolean }) {
  const tenant = useActiveTenant();
  const load = useServerFn(getSelectOptions);
  const save = useServerFn(saveSelectOptions);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["select-options", tenant.id, kind, fieldId], queryFn: () => load({ data: { tenantId: tenant.id, kind, fieldId } }) });
  const [draft, setDraft] = useState<SelectOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = draft ?? q.data ?? [];
  const edit = (index: number, update: Partial<SelectOption>) => setDraft(rows.map((row, i) => i === index ? { ...row, ...update } : row));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows]; [next[index], next[target]] = [next[target], next[index]]; setDraft(next);
  };
  const add = () => {
    const used = new Set(rows.map(x => x.internal_name));
    let key = "nova_opcao", n = 2;
    while (used.has(key)) key = `nova_opcao_${n++}`;
    setDraft([...rows, { internal_name: key, label: "Nova opção", position: rows.length, in_forms: true, archived: false, usage_count: 0 }]);
  };
  const submit = async () => {
    if (!rows.length) { toast.error("Adicione pelo menos uma opção"); return; }
    const keys = rows.map(x => x.internal_name.trim());
    if (rows.some(x => !x.label.trim() || !x.internal_name.trim()) || new Set(keys).size !== keys.length) { toast.error("Preencha rótulos e nomes internos únicos"); return; }
    setBusy(true);
    try {
      await save({ data: { tenantId: tenant.id, kind, fieldId, options: rows.map((x, position) => ({ ...x, position })) } });
      await Promise.all([qc.invalidateQueries({ queryKey: ["select-options", tenant.id, kind, fieldId] }), qc.invalidateQueries({ queryKey: ["processes", tenant.id] }), qc.invalidateQueries({ queryKey: ["crm-select-fields", tenant.id] })]);
      setDraft(null); onSaved?.(); toast.success("Opções atualizadas");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando opções…</p>;
  if (q.error) return <p role="alert" className="text-sm text-destructive">{(q.error as Error).message}</p>;
  return <div className="space-y-3">
    <p className="text-xs text-muted-foreground">O nome interno identifica o valor salvo. Renomeie o rótulo sem alterar os registros existentes. Opções em uso podem ser arquivadas.</p>
    <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[680px] text-sm">
      <thead className="bg-muted/40 text-left text-xs"><tr><th className="p-2">Ordem</th><th className="p-2">Rótulo</th><th className="p-2">Nome interno</th><th className="p-2 text-center">Em formulários</th><th className="p-2 text-center">Com valor</th><th className="p-2">Ações</th></tr></thead>
      <tbody>{rows.map((o, i) => <tr key={o.id ?? `new-${i}`} className="border-t align-middle">
        <td className="p-2"><div className="flex items-center gap-1"><span className="w-5 text-center text-muted-foreground">{i + 1}</span>{!readOnly && <><Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0} aria-label={`Subir ${o.label}`} onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></Button><Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === rows.length - 1} aria-label={`Descer ${o.label}`} onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></Button></>}</div></td>
        <td className="p-2"><Input aria-label={`Rótulo da opção ${i + 1}`} maxLength={120} readOnly={readOnly} value={o.label} onChange={e => edit(i, { label: e.target.value, ...(!o.id && o.internal_name.startsWith("nova_opcao") ? { internal_name: keyFor(e.target.value) || "nova_opcao" } : {}) })} /></td>
        <td className="p-2"><Input aria-label={`Nome interno da opção ${i + 1}`} maxLength={120} readOnly={readOnly || !!o.id} className={o.id ? "bg-muted/40" : ""} value={o.internal_name} onChange={e => edit(i, { internal_name: keyFor(e.target.value) })} /></td>
        <td className="p-2 text-center"><input type="checkbox" aria-label={`${o.label} disponível em formulários`} disabled={readOnly} checked={o.in_forms} onChange={e => edit(i, { in_forms: e.target.checked })} /></td>
        <td className="p-2 text-center tabular-nums">{o.usage_count ?? 0}</td>
        <td className="p-2"><div className="flex items-center gap-1">{readOnly ? (o.archived ? "Arquivada" : "Ativa") : <><Button type="button" size="sm" variant="outline" onClick={() => edit(i, { archived: !o.archived })}>{o.archived ? "Reativar" : "Arquivar"}</Button>{(o.usage_count ?? 0) === 0 && <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={`Excluir ${o.label}`} onClick={() => setDraft(rows.filter((_, n) => n !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>}</>}</div></td>
      </tr>)}</tbody>
    </table></div>
    {!readOnly && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={add}><Plus className="mr-1 h-4 w-4" /> Adicionar opção</Button><Button type="button" disabled={busy || !draft} onClick={submit}>{busy ? "Salvando…" : "Salvar opções"}</Button>{draft && <Button type="button" variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Cancelar</Button>}</div>}
  </div>;
}

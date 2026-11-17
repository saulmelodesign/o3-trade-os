import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useActiveTenant } from "@/hooks/use-tenant";
import { useAction, useRows, useSave } from "@/hooks/use-rows";
import { installPresets } from "@/lib/revenue.functions";
import { TEMPLATE_PRESETS } from "@/lib/revenue-presets";
import { Card, NativeSelect, Pill } from "@/components/revenue/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Tpl = { id?: string; name: string; category: string; body: string; cta: string | null; preset_key?: string | null };

export function TemplateLibrary({ scope, title }: { scope: "mensagem" | "abm"; title: string }) {
  const tenant = useActiveTenant();
  const q = useRows({ table: "message_templates", eq: { scope }, order: "created_at", asc: true, limit: 300 });
  const install = useServerFn(installPresets);
  const act = useAction();
  const { save, remove } = useSave();
  const [cat, setCat] = useState("");
  const [edit, setEdit] = useState<Tpl | null>(null);
  const rows = (q.data?.rows ?? []) as Tpl[];
  const have = new Set(rows.map((r) => r.preset_key));
  const missing = TEMPLATE_PRESETS.filter((p) => p.scope === scope && !have.has(p.key)).length;
  const cats = [...new Set(rows.map((r) => r.category))];
  const shown = rows.filter((r) => !cat || r.category === cat);
  return (
    <Card title={`${title} (${rows.length})`} actions={<div className="flex flex-wrap gap-2">
      {cats.length > 1 && <NativeSelect value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="">Todas</option>{cats.map((c) => <option key={c}>{c}</option>)}</NativeSelect>}
      {missing > 0 && <Button size="sm" variant="outline" onClick={() => act(install({ data: { tenantId: tenant.id, kind: scope } }), (r) => `${r.created} modelos adicionados`)}>Adicionar {missing} modelos prontos</Button>}
      <Button size="sm" onClick={() => setEdit({ name: "", category: scope === "abm" ? "ABM" : "Geral", body: "", cta: null })}><Plus className="mr-1 h-4 w-4" />Novo modelo</Button>
    </div>}>
      {edit && (
        <form className="mb-4 space-y-2 rounded-xl border bg-muted/40 p-3" onSubmit={async (e) => { e.preventDefault(); if (!edit.name || !edit.body) return; await save("message_templates", { ...(edit.id ? { id: edit.id } : {}), scope, name: edit.name, category: edit.category, body: edit.body, cta: edit.cta || null }, "Modelo salvo"); setEdit(null); }}>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input placeholder="Nome do modelo" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Input placeholder="Categoria" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
            <Input placeholder="Botão de ação (opcional)" value={edit.cta ?? ""} onChange={(e) => setEdit({ ...edit, cta: e.target.value })} />
          </div>
          <Textarea rows={5} placeholder="Texto. Use {{nome}}, {{empresa}}..." value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
          <div className="flex gap-2"><Button size="sm" type="submit">Salvar</Button><Button size="sm" type="button" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
        </form>
      )}
      {!shown.length ? <p className="text-sm text-muted-foreground">Nenhum modelo ainda. Use “Adicionar modelos prontos”.</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((t) => (
            <div key={t.id} className="flex flex-col rounded-xl border bg-card p-3">
              <div className="mb-1 flex items-start justify-between gap-2"><p className="text-sm font-medium">{t.name}</p><Pill tone="primary">{t.category}</Pill></div>
              <p className="flex-1 whitespace-pre-line text-sm text-muted-foreground">{t.body}</p>
              {t.cta && <span className="mt-2 self-start rounded-lg border px-2 py-1 text-xs text-primary">{t.cta}</span>}
              <div className="mt-2 flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(t.body); toast.success("Texto copiado"); }}><Copy className="mr-1 h-3.5 w-3.5" />Copiar</Button>
                <Button size="sm" variant="ghost" onClick={() => setEdit(t)}><Pencil className="mr-1 h-3.5 w-3.5" />Editar</Button>
                <Button size="sm" variant="ghost" onClick={() => t.id && remove("message_templates", t.id)} aria-label="Excluir"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

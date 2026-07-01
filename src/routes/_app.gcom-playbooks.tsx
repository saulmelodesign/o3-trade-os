import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2, BookOpen, Lock } from "lucide-react";
import { toast } from "sonner";
import { listPlaybooks, upsertPlaybook, deletePlaybook } from "@/lib/gcom.functions";

export const Route = createFileRoute("/_app/gcom-playbooks")({
  head: () => ({ meta: [{ title: "Playbooks — IA" }] }),
  component: Page,
});

type Draft = {
  id?: string;
  name: string;
  objective: string;
  instructions: string;
  tone: string;
  context_scope: "global" | "community";
  status: "draft" | "active" | "archived";
  authorized_for_analysts: boolean;
  analyst_can_edit: boolean;
};

const empty: Draft = {
  name: "", objective: "", instructions: "", tone: "", context_scope: "global",
  status: "draft", authorized_for_analysts: false, analyst_can_edit: false,
};

function Page() {
  const qc = useQueryClient();
  const listFn = useServerFn(listPlaybooks);
  const saveFn = useServerFn(upsertPlaybook);
  const delFn = useServerFn(deletePlaybook);

  const q = useQuery({ queryKey: ["playbooks"], queryFn: () => listFn() });
  const canEdit = q.data?.canEdit ?? false;

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(empty);

  const saveMut = useMutation({
    mutationFn: () => saveFn({ data: draft }),
    onSuccess: () => {
      toast.success(draft.id ? "Playbook atualizado" : "Playbook criado");
      setOpen(false); setDraft(empty);
      qc.invalidateQueries({ queryKey: ["playbooks"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Erro"),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => { toast.success("Removido"); qc.invalidateQueries({ queryKey: ["playbooks"] }); },
    onError: (e: any) => toast.error(e?.message ?? "Erro"),
  });

  return (
    <>
      <AppHeader title="Playbooks de IA" subtitle="Regras e instruções para o assistente" />
      <main className="flex-1 space-y-4 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            {canEdit ? "Modo admin — você pode criar e editar." : (<><Lock className="h-3 w-3" />Modo analista — leitura de playbooks liberados.</>)}
          </div>
          {canEdit && (
            <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setDraft(empty); }}>
              <DialogTrigger asChild><Button size="sm"><Plus className="mr-1 h-4 w-4" />Novo playbook</Button></DialogTrigger>
              <PlaybookEditor draft={draft} setDraft={setDraft} onSave={() => saveMut.mutate()} saving={saveMut.isPending} canGate={canEdit} />
            </Dialog>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(q.data?.items ?? []).map((p: any) => (
            <Card key={p.id} className="border-border/60">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-sm">{p.name}</CardTitle>
                  <Badge variant={p.status === "active" ? "default" : "secondary"}>{p.status}</Badge>
                </div>
                <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                  <Badge variant="outline" className="text-[10px]">{p.context_scope}</Badge>
                  {p.authorized_for_analysts && <Badge variant="outline" className="text-[10px]">analista: ver</Badge>}
                  {p.analyst_can_edit && <Badge variant="outline" className="text-[10px]">analista: editar</Badge>}
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {p.objective && <p className="text-xs text-muted-foreground line-clamp-2">{p.objective}</p>}
                {(canEdit || p.analyst_can_edit) && (
                  <div className="flex items-center gap-2 pt-2">
                    <Button size="sm" variant="outline" onClick={() => { setDraft({ ...p }); setOpen(true); }}>Editar</Button>
                    {canEdit && (
                      <Button size="sm" variant="destructive" onClick={() => { if (confirm("Excluir?")) delMut.mutate(p.id); }}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {(q.data?.items?.length ?? 0) === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum playbook disponível.</p>
          )}
        </div>
      </main>
    </>
  );
}

function PlaybookEditor({ draft, setDraft, onSave, saving, canGate }: {
  draft: Draft; setDraft: (d: Draft) => void; onSave: () => void; saving: boolean; canGate: boolean;
}) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });
  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader><DialogTitle>{draft.id ? "Editar playbook" : "Novo playbook"}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div><Label>Nome</Label><Input value={draft.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div><Label>Objetivo</Label><Textarea rows={2} value={draft.objective} onChange={(e) => set("objective", e.target.value)} /></div>
        <div><Label>Instruções</Label><Textarea rows={6} value={draft.instructions} onChange={(e) => set("instructions", e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Tom</Label><Input value={draft.tone} onChange={(e) => set("tone", e.target.value)} placeholder="ex.: acolhedor, formal" /></div>
          <div>
            <Label>Escopo</Label>
            <Select value={draft.context_scope} onValueChange={(v) => set("context_scope", v as Draft["context_scope"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="global">Global</SelectItem><SelectItem value="community">Por comunidade</SelectItem></SelectContent>
            </Select>
          </div>
          <div>
            <Label>Status</Label>
            <Select value={draft.status} onValueChange={(v) => set("status", v as Draft["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Rascunho</SelectItem>
                <SelectItem value="active">Ativo</SelectItem>
                <SelectItem value="archived">Arquivado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {canGate && (
          <div className="space-y-2 rounded border border-border/60 p-3">
            <div className="text-xs font-medium">Acesso do analista</div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={draft.authorized_for_analysts} onCheckedChange={(v) => set("authorized_for_analysts", Boolean(v))} />
              Analista pode visualizar
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={draft.analyst_can_edit} onCheckedChange={(v) => set("analyst_can_edit", Boolean(v))} />
              Analista pode editar
            </label>
          </div>
        )}
        <Button onClick={onSave} disabled={saving || !draft.name}>Salvar</Button>
      </div>
    </DialogContent>
  );
}

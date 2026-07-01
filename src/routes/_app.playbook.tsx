import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { listPlaybook, upsertPlaybook, deletePlaybook, type PlaybookEntry } from "@/lib/playbook.functions";
import { BookOpen, Plus, Save, Trash2, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/playbook")({
  head: () => ({
    meta: [
      { title: "Playbook da IA — Azify" },
      { name: "description", content: "Orientações que alimentam todas as IAs do hub (SDR, sugestão de resposta, insights)." },
    ],
  }),
  component: PlaybookPage,
});

const empty: Partial<PlaybookEntry> = { title: "", content: "", category: "geral", active: true };

function PlaybookPage() {
  const listFn = useServerFn(listPlaybook);
  const upsertFn = useServerFn(upsertPlaybook);
  const delFn = useServerFn(deletePlaybook);
  const qc = useQueryClient();

  const q = useQuery({ queryKey: ["playbook"], queryFn: () => listFn() });
  const [edit, setEdit] = useState<Partial<PlaybookEntry>>(empty);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!edit.title || !edit.content) {
      toast.error("Preencha título e conteúdo");
      return;
    }
    setSaving(true);
    try {
      await upsertFn({
        data: {
          id: edit.id,
          title: edit.title!,
          content: edit.content!,
          category: edit.category || "geral",
          active: edit.active ?? true,
        },
      });
      toast.success("Orientação salva — todas as IAs já estão usando");
      setEdit(empty);
      await qc.invalidateQueries({ queryKey: ["playbook"] });
    } catch (e) {
      toast.error("Falha ao salvar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Remover orientação?")) return;
    await delFn({ data: { id } });
    await qc.invalidateQueries({ queryKey: ["playbook"] });
    toast.success("Removida");
  }

  return (
    <>
      <AppHeader
        title="Playbook da IA"
        subtitle="Orientações usadas em todas as sugestões e análises geradas por IA"
      />
      <div className="grid gap-6 p-6 lg:grid-cols-[1fr_420px]">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">
              {q.data?.length ?? 0} orientações cadastradas
            </h2>
            <Button size="sm" variant="outline" onClick={() => setEdit(empty)}>
              <Plus className="mr-2 h-4 w-4" /> Nova
            </Button>
          </div>
          {q.isLoading && <Skeleton className="h-24 w-full" />}
          {q.data?.map((p) => (
            <Card key={p.id} className={!p.active ? "opacity-60" : ""}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-primary" /> {p.title}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{p.category}</Badge>
                    {p.active ? (
                      <Badge className="bg-emerald-500/20 text-emerald-700 text-[10px]">Ativa</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">Inativa</Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{p.content}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEdit(p)}>Editar</Button>
                  <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => remove(p.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        <aside className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                {edit.id ? "Editar orientação" : "Nova orientação"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                placeholder="Título (ex: Tom de voz Azify)"
                value={edit.title ?? ""}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
              <Input
                placeholder="Categoria (tom, produto, objeções, cadência…)"
                value={edit.category ?? ""}
                onChange={(e) => setEdit({ ...edit, category: e.target.value })}
              />
              <Textarea
                placeholder="Orientação que será injetada em todos os prompts de IA…"
                value={edit.content ?? ""}
                onChange={(e) => setEdit({ ...edit, content: e.target.value })}
                className="min-h-[180px]"
              />
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Ativa</span>
                <Switch
                  checked={edit.active ?? true}
                  onCheckedChange={(v) => setEdit({ ...edit, active: v })}
                />
              </div>
              <Button onClick={save} disabled={saving} className="w-full">
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Salvar
              </Button>
              {edit.id && (
                <Button variant="ghost" className="w-full" onClick={() => setEdit(empty)}>
                  Cancelar edição
                </Button>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}

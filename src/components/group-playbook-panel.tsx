import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Pencil, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { learnPlaybookNow, listPlaybook, updatePlaybookItem } from "@/lib/group-playbook.functions";

const KIND_LABEL: Record<string, string> = {
  faq: "Dúvida frequente",
  problema: "Problema recorrente",
  tom: "Tom do grupo",
  termo: "Termo / produto",
  escalar: "Encaminhar para humano",
};

export function GroupPlaybookPanel({ groupId }: { groupId: string }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listPlaybook);
  const learnFn = useServerFn(learnPlaybookNow);
  const updFn = useServerFn(updatePlaybookItem);
  const q = useQuery({ queryKey: ["playbook", groupId], queryFn: () => listFn({ data: { groupId } }) });
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: ["playbook", groupId] });

  async function learn() {
    setBusy(true);
    try {
      const r = await learnFn({ data: { groupId } });
      if (!r.ok) toast.error("Falha ao aprender", { description: r.error });
      else if (r.skipped) toast.info(r.skipped);
      else toast.success(`${r.added} novos aprendizados de ${r.analyzed} mensagens`);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function update(id: string, patch: { status?: "aprovado" | "descartado"; title?: string; content?: string }) {
    const r = await updFn({ data: { id, ...patch } });
    if (!r.ok) toast.error("Erro", { description: r.error });
    setEditId(null);
    refresh();
  }

  const items = q.data?.items ?? [];
  const pending = items.filter((i) => i.status === "sugerido");
  const approved = items.filter((i) => i.status === "aprovado");

  const renderItem = (i: (typeof items)[number]) => (
    <div key={i.id} className="rounded-lg border p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <Badge variant="secondary">{KIND_LABEL[i.kind] ?? i.kind}</Badge>
        <div className="flex gap-1">
          {i.status === "sugerido" && (
            <Button size="sm" variant="ghost" onClick={() => update(i.id, { status: "aprovado" })} title="Aprovar">
              <Check className="h-4 w-4" />
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => { setEditId(i.id); setEditTitle(i.title); setEditContent(i.content); }} title="Editar">
            <Pencil className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => update(i.id, { status: "descartado" })} title="Descartar">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {editId === i.id ? (
        <div className="space-y-2">
          <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          <Textarea rows={4} value={editContent} onChange={(e) => setEditContent(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => update(i.id, { title: editTitle, content: editContent, status: "aprovado" })}>Salvar e aprovar</Button>
            <Button size="sm" variant="outline" onClick={() => setEditId(null)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm font-medium">{i.title}</p>
          <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{i.content}</p>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4" /> Playbook da Gabi</CardTitle>
            <p className="text-xs text-muted-foreground">
              A IA estuda as conversas todo dia e sugere aprendizados. Só os aprovados são usados nas respostas.
              {q.data?.lastLearnedAt && ` Último aprendizado: ${new Date(q.data.lastLearnedAt).toLocaleString("pt-BR")}.`}
            </p>
          </div>
          <Button size="sm" onClick={learn} disabled={busy}>
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
            Atualizar agora
          </Button>
        </CardHeader>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Sugestões para revisar ({pending.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {pending.length ? pending.map(renderItem) : <p className="text-sm text-muted-foreground">Nenhuma sugestão pendente.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Aprovados ({approved.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {approved.length ? approved.map(renderItem) : <p className="text-sm text-muted-foreground">Nada aprovado ainda.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

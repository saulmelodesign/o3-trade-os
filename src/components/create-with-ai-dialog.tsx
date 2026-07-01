// Modal "Criar com IA" — gera mensagens para a comunidade a partir de uma ideia,
// opcionalmente ancorada em um playbook. Reusa cache de ai_generations no backend.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { generateCommunityMessage, listPlaybooks } from "@/lib/gcom.functions";

const TIPOS: Array<{ value: "post" | "enquete" | "noticia" | "aviso" | "cta"; label: string }> = [
  { value: "post", label: "Post" },
  { value: "enquete", label: "Enquete" },
  { value: "noticia", label: "Notícia" },
  { value: "aviso", label: "Aviso" },
  { value: "cta", label: "Chamada para ação" },
];

export function CreateWithAIDialog({
  open,
  onOpenChange,
  onAccept,
  defaultTipo = "post",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAccept: (text: string) => void;
  defaultTipo?: "post" | "enquete" | "noticia" | "aviso" | "cta";
}) {
  const qc = useQueryClient();
  const genFn = useServerFn(generateCommunityMessage);
  const listFn = useServerFn(listPlaybooks);

  const playbooksQ = useQuery({
    queryKey: ["playbooks"],
    queryFn: () => listFn(),
    enabled: open,
    staleTime: 60_000,
  });
  const activePlaybooks = (playbooksQ.data?.items ?? []).filter((p: any) => p.status === "active");

  const [tipo, setTipo] = useState<(typeof TIPOS)[number]["value"]>(defaultTipo);
  const [ideia, setIdeia] = useState("");
  const [playbookId, setPlaybookId] = useState<string>("none");
  const [result, setResult] = useState<{ text: string; cached: boolean; credits_used: number } | null>(null);

  const gen = useMutation({
    mutationFn: () =>
      genFn({
        data: {
          tipo,
          ideia,
          playbookId: playbookId === "none" ? null : playbookId,
        },
      }),
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: ["credits-summary"] });
      qc.invalidateQueries({ queryKey: ["credit-usage"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Falha ao gerar"),
  });

  function reset() {
    setIdeia("");
    setResult(null);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Criar com IA
          </DialogTitle>
          <DialogDescription>
            Descreva a ideia — a IA formata a mensagem. Você revisa antes de enviar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Tipo</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Playbook (opcional)</Label>
              <Select value={playbookId} onValueChange={setPlaybookId}>
                <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {activePlaybooks.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Ideia inicial</Label>
            <Textarea
              value={ideia}
              onChange={(e) => setIdeia(e.target.value)}
              placeholder="Ex.: lembrar comunidade da live de amanhã, 19h, com convidado X"
              className="min-h-[80px]"
            />
          </div>

          {result && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Mensagem gerada (editável)</Label>
                <div className="flex items-center gap-1">
                  {result.cached && <Badge variant="secondary" className="text-[10px]">cache</Badge>}
                  <Badge variant="outline" className="text-[10px]">
                    {result.credits_used} crédito{result.credits_used === 1 ? "" : "s"}
                  </Badge>
                </div>
              </div>
              <Textarea
                value={result.text}
                onChange={(e) => setResult({ ...result, text: e.target.value })}
                className="min-h-[140px]"
              />
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex gap-2">
            {result && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(result.text).then(() => toast.success("Copiado"));
                }}
              >
                <Copy className="mr-1 h-3 w-3" /> Copiar
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            {!result ? (
              <Button
                type="button"
                onClick={() => gen.mutate()}
                disabled={gen.isPending || ideia.trim().length < 3}
              >
                {gen.isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />}
                Gerar
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => { onAccept(result.text); onOpenChange(false); reset(); }}
              >
                <Check className="mr-1 h-3 w-3" /> Usar mensagem
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

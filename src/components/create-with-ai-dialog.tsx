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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Sparkles, Loader2, Copy, Check, Plus, Trash2, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { generateCommunityMessage, listPlaybooks } from "@/lib/gcom.functions";

export type CtaButton = { id: string; label: string };

const TIPOS: Array<{ value: "post" | "enquete" | "noticia" | "aviso" | "cta"; label: string }> = [
  { value: "post", label: "Post" },
  { value: "enquete", label: "Enquete" },
  { value: "noticia", label: "Notícia" },
  { value: "aviso", label: "Aviso" },
  { value: "cta", label: "Chamada para ação" },
];

type GenResult = {
  text: string;
  message: string;
  buttons: CtaButton[];
  cached: boolean;
  credits_used: number;
};

export function CreateWithAIDialog({
  open,
  onOpenChange,
  onAccept,
  onAcceptButtons,
  defaultTipo = "post",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAccept: (text: string) => void;
  /** Called when user accepts a CTA with interactive buttons (Z-API /send-button-list). */
  onAcceptButtons?: (payload: { message: string; buttons: CtaButton[] }) => void;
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
  const [result, setResult] = useState<GenResult | null>(null);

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
      const normalized: GenResult = {
        text: (r as any).text ?? "",
        message: (r as any).message ?? (r as any).text ?? "",
        buttons: ((r as any).buttons ?? []) as CtaButton[],
        cached: !!(r as any).cached,
        credits_used: (r as any).credits_used ?? 0,
      };
      setResult(normalized);
      qc.invalidateQueries({ queryKey: ["credits-summary"] });
      qc.invalidateQueries({ queryKey: ["credit-usage"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Falha ao gerar"),
  });

  function reset() {
    setIdeia("");
    setResult(null);
  }

  const isCta = tipo === "cta";
  const canSendAsButtons = isCta && !!onAcceptButtons && (result?.buttons.length ?? 0) > 0;

  function updateButton(i: number, patch: Partial<CtaButton>) {
    if (!result) return;
    setResult({ ...result, buttons: result.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
  }
  function addButton() {
    if (!result || result.buttons.length >= 3) return;
    setResult({
      ...result,
      buttons: [...result.buttons, { id: `btn-${result.buttons.length + 1}`, label: "" }],
    });
  }
  function removeButton(i: number) {
    if (!result) return;
    setResult({ ...result, buttons: result.buttons.filter((_, j) => j !== i) });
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
              placeholder={
                isCta
                  ? "Ex.: convidar a comunidade a se inscrever no evento X — botão principal 'Quero participar'"
                  : "Ex.: lembrar comunidade da live de amanhã, 19h, com convidado X"
              }
              className="min-h-[80px]"
            />
          </div>

          {result && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">
                  {isCta ? "Mensagem do CTA (editável)" : "Mensagem gerada (editável)"}
                </Label>
                <div className="flex items-center gap-1">
                  {result.cached && <Badge variant="secondary" className="text-[10px]">cache</Badge>}
                  <Badge variant="outline" className="text-[10px]">
                    {result.credits_used} crédito{result.credits_used === 1 ? "" : "s"}
                  </Badge>
                </div>
              </div>
              <Textarea
                value={isCta ? result.message : result.text}
                onChange={(e) =>
                  setResult(
                    isCta
                      ? { ...result, message: e.target.value }
                      : { ...result, text: e.target.value, message: e.target.value },
                  )
                }
                className="min-h-[120px]"
              />

              {isCta && (
                <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs flex items-center gap-1">
                      <MousePointerClick className="h-3 w-3" /> Botões interativos (1–3)
                    </Label>
                    {result.buttons.length < 3 && (
                      <Button type="button" size="sm" variant="ghost" onClick={addButton}>
                        <Plus className="mr-1 h-3 w-3" /> Botão
                      </Button>
                    )}
                  </div>
                  {result.buttons.length === 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      Adicione ao menos 1 botão para enviar como resposta interativa. Sem botões, o
                      CTA vira mensagem de texto normal.
                    </p>
                  )}
                  {result.buttons.map((b, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        value={b.label}
                        onChange={(e) => updateButton(i, { label: e.target.value.slice(0, 20) })}
                        placeholder={`Botão ${i + 1} (até 20 chars)`}
                        className="h-8 text-xs"
                      />
                      <Button type="button" size="icon" variant="ghost" onClick={() => removeButton(i)}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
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
                  navigator.clipboard
                    .writeText(isCta ? result.message : result.text)
                    .then(() => toast.success("Copiado"));
                }}
              >
                <Copy className="mr-1 h-3 w-3" /> Copiar
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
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
              <>
                {canSendAsButtons && (
                  <Button
                    type="button"
                    onClick={() => {
                      const valid = result.buttons
                        .map((b) => ({ id: b.id || `btn-${Math.random().toString(36).slice(2, 6)}`, label: b.label.trim() }))
                        .filter((b) => b.label.length > 0)
                        .slice(0, 3);
                      if (valid.length === 0) return toast.error("Preencha o texto dos botões");
                      onAcceptButtons!({ message: result.message.trim(), buttons: valid });
                      onOpenChange(false);
                      reset();
                    }}
                    className="bg-[#25D366] hover:bg-[#1ebe57] text-white"
                  >
                    <MousePointerClick className="mr-1 h-3 w-3" /> Enviar com botões
                  </Button>
                )}
                <Button
                  type="button"
                  variant={canSendAsButtons ? "outline" : "default"}
                  onClick={() => {
                    onAccept(isCta ? result.message : result.text);
                    onOpenChange(false);
                    reset();
                  }}
                >
                  <Check className="mr-1 h-3 w-3" /> Usar mensagem
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Composer reutilizável: textarea + anexo de imagem + menu IA (unificado) + envio.
import { useState, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Paperclip, Send, X, Loader2, Sparkles, Wand2, Lightbulb, ChevronDown } from "lucide-react";
import { YoutubePreview } from "./youtube-preview";
import { CreateWithAIDialog } from "./create-with-ai-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type SendArgs = { text: string; imageDataUrl: string | null };
export type ComposerButton = { id: string; label: string };

export function MessageComposer({
  placeholder = "Escrever mensagem…",
  onSend,
  onSendButtons,
  onRequestSuggestions,
  suggestionsBusy = false,
  busy = false,
  compact = false,
}: {
  placeholder?: string;
  onSend: (args: SendArgs) => Promise<void> | void;
  /** Optional: called when the user finalizes a CTA with interactive buttons from the IA dialog. */
  onSendButtons?: (payload: { message: string; buttons: ComposerButton[] }) => Promise<void> | void;
  /** Optional: called when the user chooses "Sugestões automáticas" from the IA menu. */
  onRequestSuggestions?: () => Promise<void> | void;
  suggestionsBusy?: boolean;
  busy?: boolean;
  compact?: boolean;
}) {
  const [text, setText] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) return toast.error("Selecione uma imagem");
    if (file.size > 5 * 1024 * 1024) return toast.error("Imagem muito grande (máx 5MB)");
    setUploading(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (uid) {
        const path = `${uid}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const { error: upErr } = await supabase.storage
          .from("message-attachments")
          .upload(path, file, { upsert: false });
        if (!upErr) {
          const { data: signed } = await supabase.storage
            .from("message-attachments")
            .createSignedUrl(path, 60 * 60 * 24);
          if (signed?.signedUrl) {
            setImageDataUrl(signed.signedUrl);
            setUploading(false);
            return;
          }
        }
      }
      const reader = new FileReader();
      reader.onload = () => {
        setImageDataUrl(reader.result as string);
        setUploading(false);
      };
      reader.onerror = () => {
        toast.error("Falha ao ler arquivo");
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (e) {
      toast.error("Falha no upload", { description: e instanceof Error ? e.message : String(e) });
      setUploading(false);
    }
  }

  async function submit() {
    if (!text.trim() && !imageDataUrl) return;
    await onSend({ text: text.trim(), imageDataUrl });
    setText("");
    setImageDataUrl(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  // 50% maior que antes: 80→120 (default) e 60→90 (compact).
  const textareaMinH = compact ? "min-h-[90px]" : "min-h-[120px]";

  return (
    <div className="space-y-2">
      {imageDataUrl && (
        <div className="relative inline-block">
          <img src={imageDataUrl} alt="anexo" className="h-20 rounded-md border" />
          <button
            onClick={() => setImageDataUrl(null)}
            className="absolute -right-2 -top-2 rounded-full bg-destructive p-0.5 text-destructive-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
      {text && <YoutubePreview text={text} />}
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className={textareaMinH}
      />
      <div className="flex items-center justify-between gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        <div className="flex items-center gap-1">
          {/* Menu IA unificado */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="ghost" disabled={busy || suggestionsBusy}>
                {suggestionsBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span className="ml-1 text-xs">IA</span>
                <ChevronDown className="ml-0.5 h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel className="text-xs">Ferramentas de IA</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setAiOpen(true)}>
                <Wand2 className="mr-2 h-3.5 w-3.5" />
                <div className="flex flex-col">
                  <span className="text-xs font-medium">Criar a partir de uma ideia</span>
                  <span className="text-[10px] text-muted-foreground">
                    Descreva a ideia — a IA formata
                  </span>
                </div>
              </DropdownMenuItem>
              {onRequestSuggestions && (
                <DropdownMenuItem
                  onClick={() => {
                    void onRequestSuggestions();
                  }}
                >
                  <Lightbulb className="mr-2 h-3.5 w-3.5" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">Sugestões automáticas</span>
                    <span className="text-[10px] text-muted-foreground">
                      3 posts prontos com base no grupo
                    </span>
                  </div>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || busy}
          >
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Paperclip className="h-3 w-3" />
            )}
            <span className="ml-1 text-xs">Anexar</span>
          </Button>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={submit}
          disabled={busy || (!text.trim() && !imageDataUrl)}
          className="bg-[#25D366] hover:bg-[#1ebe57] text-white"
        >
          {busy ? (
            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
          ) : (
            <Send className="mr-1 h-3 w-3" />
          )}{" "}
          Enviar
        </Button>
      </div>
      <CreateWithAIDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        onAccept={(msg) => setText((prev) => (prev ? prev + "\n\n" + msg : msg))}
        onAcceptButtons={
          onSendButtons
            ? (payload) => {
                void onSendButtons(payload);
              }
            : undefined
        }
      />
    </div>
  );
}

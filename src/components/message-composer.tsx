// Composer reutilizável: textarea + anexo de imagem + preview YouTube + envio.
import { useState, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Paperclip, Send, X, Loader2, Sparkles } from "lucide-react";
import { YoutubePreview } from "./youtube-preview";
import { CreateWithAIDialog } from "./create-with-ai-dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type SendArgs = { text: string; imageDataUrl: string | null };

export function MessageComposer({
  placeholder = "Escrever mensagem…",
  onSend,
  busy = false,
  compact = false,
}: {
  placeholder?: string;
  onSend: (args: SendArgs) => Promise<void> | void;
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
      // tenta upload pro bucket → URL assinada (mais leve pro Z-API). Fallback: dataURL base64.
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (uid) {
        const path = `${uid}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("message-attachments").upload(path, file, { upsert: false });
        if (!upErr) {
          const { data: signed } = await supabase.storage.from("message-attachments").createSignedUrl(path, 60 * 60 * 24);
          if (signed?.signedUrl) {
            setImageDataUrl(signed.signedUrl);
            setUploading(false);
            return;
          }
        }
      }
      // fallback base64
      const reader = new FileReader();
      reader.onload = () => { setImageDataUrl(reader.result as string); setUploading(false); };
      reader.onerror = () => { toast.error("Falha ao ler arquivo"); setUploading(false); };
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

  return (
    <div className="space-y-2">
      {imageDataUrl && (
        <div className="relative inline-block">
          <img src={imageDataUrl} alt="anexo" className="h-20 rounded-md border" />
          <button onClick={() => setImageDataUrl(null)} className="absolute -right-2 -top-2 rounded-full bg-destructive p-0.5 text-destructive-foreground">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
      {text && <YoutubePreview text={text} />}
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className={compact ? "min-h-[60px]" : "min-h-[80px]"} />
      <div className="flex items-center justify-between gap-2">
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => fileRef.current?.click()} disabled={uploading || busy}>
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
            <span className="ml-1 text-xs">Anexar imagem</span>
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAiOpen(true)} disabled={busy}>
            <Sparkles className="h-3 w-3" />
            <span className="ml-1 text-xs">Criar com IA</span>
          </Button>
        </div>
        <Button type="button" size="sm" onClick={submit} disabled={busy || (!text.trim() && !imageDataUrl)} className="bg-[#25D366] hover:bg-[#1ebe57] text-white">
          {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />} Enviar
        </Button>
      </div>
      <CreateWithAIDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        onAccept={(msg) => setText((prev) => (prev ? prev + "\n\n" + msg : msg))}
      />
    </div>
  );
}

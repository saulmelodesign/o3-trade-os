// Composer unificado de mensagens (grupos, novo disparo e SDR).
// Suporta: texto, imagem, documento, link/notícia, enquete e botões interativos,
// além do menu de ferramentas de IA.
import { useMemo, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Paperclip,
  Send,
  X,
  Loader2,
  Sparkles,
  Wand2,
  Lightbulb,
  ChevronDown,
  BarChart3,
  MousePointerClick,
  Link2,
  FileText,
  Image as ImageIcon,
  Plus,
  Trash2,
  Newspaper,
} from "lucide-react";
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

export type ComposerButton = { id: string; label: string };

export type ComposerPayload = {
  kind: "text" | "image" | "document" | "link" | "poll" | "buttons";
  text: string;
  mediaUrl?: string | null;
  mediaFilename?: string | null;
  buttons?: ComposerButton[];
  poll?: { question: string; options: string[] };
  link?: { linkUrl: string; title?: string; description?: string; image?: string };
};

type SendArgs = { text: string; imageDataUrl: string | null };

function slug(label: string, i: number) {
  const base = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base ? `${base}_${i + 1}` : `btn_${i + 1}`;
}

export function MessageComposer({
  placeholder = "Escrever mensagem…",
  onSend,
  onSubmit,
  onSendButtons,
  onRequestSuggestions,
  onRequestNews,
  suggestionsBusy = false,
  busy = false,
  compact = false,
  allowPoll = false,
  allowButtons = false,
  allowLink = false,
  allowDocument = false,
  sendLabel = "Enviar",
  value,
  onValueChange,
  helper,
}: {
  placeholder?: string;
  /** Modo legado: recebe apenas texto + imagem. */
  onSend?: (args: SendArgs) => Promise<void> | void;
  /** Modo completo: recebe o payload com o tipo de mensagem. Tem prioridade sobre onSend. */
  onSubmit?: (payload: ComposerPayload) => Promise<void> | void;
  onSendButtons?: (payload: { message: string; buttons: ComposerButton[] }) => Promise<void> | void;
  onRequestSuggestions?: () => Promise<void> | void;
  onRequestNews?: () => Promise<void> | void;
  suggestionsBusy?: boolean;
  busy?: boolean;
  compact?: boolean;
  allowPoll?: boolean;
  allowButtons?: boolean;
  allowLink?: boolean;
  allowDocument?: boolean;
  sendLabel?: string;
  /** Texto controlado (opcional) — permite que a página preencha via IA externa. */
  value?: string;
  onValueChange?: (v: string) => void;
  helper?: React.ReactNode;
}) {
  const [innerText, setInnerText] = useState("");
  const text = value !== undefined ? value : innerText;
  const setText = (v: string) => {
    if (onValueChange) onValueChange(v);
    if (value === undefined) setInnerText(v);
  };

  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "document" | null>(null);
  const [mediaFilename, setMediaFilename] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  // painéis extras
  const [panel, setPanel] = useState<"none" | "poll" | "buttons" | "link">("none");
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [buttons, setButtons] = useState<ComposerButton[]>([{ id: "btn_1", label: "" }]);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkImage, setLinkImage] = useState("");

  const imgRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);

  const cleanButtons = useMemo(
    () =>
      buttons
        .map((b, i) => ({ id: b.id || slug(b.label, i), label: b.label.trim() }))
        .filter((b) => b.label.length > 0)
        .slice(0, 3),
    [buttons],
  );
  const cleanOptions = useMemo(
    () => pollOptions.map((o) => o.trim()).filter(Boolean),
    [pollOptions],
  );

  async function upload(file: File, kind: "image" | "document") {
    const maxMb = kind === "image" ? 5 : 15;
    if (file.size > maxMb * 1024 * 1024) return toast.error(`Arquivo muito grande (máx ${maxMb}MB)`);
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
            .createSignedUrl(path, 60 * 60 * 24 * 7);
          if (signed?.signedUrl) {
            setMediaUrl(signed.signedUrl);
            setMediaKind(kind);
            setMediaFilename(file.name);
            setUploading(false);
            return;
          }
        }
      }
      const reader = new FileReader();
      reader.onload = () => {
        setMediaUrl(reader.result as string);
        setMediaKind(kind);
        setMediaFilename(file.name);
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

  function reset() {
    setText("");
    setMediaUrl(null);
    setMediaKind(null);
    setMediaFilename(null);
    setPanel("none");
    setPollQuestion("");
    setPollOptions(["", ""]);
    setButtons([{ id: "btn_1", label: "" }]);
    setLinkUrl("");
    setLinkTitle("");
    setLinkImage("");
    if (imgRef.current) imgRef.current.value = "";
    if (docRef.current) docRef.current.value = "";
  }

  function buildPayload(): ComposerPayload | null {
    const body = text.trim();
    if (panel === "poll") {
      const question = pollQuestion.trim() || body;
      if (!question) {
        toast.error("Escreva a pergunta da enquete");
        return null;
      }
      if (cleanOptions.length < 2) {
        toast.error("A enquete precisa de 2 opções ou mais");
        return null;
      }
      return { kind: "poll", text: question, poll: { question, options: cleanOptions } };
    }
    if (panel === "buttons") {
      if (!body) {
        toast.error("Escreva a mensagem dos botões");
        return null;
      }
      if (cleanButtons.length === 0) {
        toast.error("Adicione ao menos um botão");
        return null;
      }
      return { kind: "buttons", text: body, buttons: cleanButtons };
    }
    if (panel === "link") {
      if (!linkUrl.trim()) {
        toast.error("Informe o link");
        return null;
      }
      return {
        kind: "link",
        text: body || linkTitle || linkUrl,
        link: {
          linkUrl: linkUrl.trim(),
          title: linkTitle.trim() || undefined,
          description: body.slice(0, 160) || undefined,
          image: linkImage.trim() || undefined,
        },
      };
    }
    if (mediaUrl && mediaKind === "document") {
      return {
        kind: "document",
        text: body,
        mediaUrl,
        mediaFilename: mediaFilename ?? "arquivo.pdf",
      };
    }
    if (mediaUrl && mediaKind === "image") {
      return { kind: "image", text: body, mediaUrl };
    }
    if (!body) {
      toast.error("Escreva a mensagem");
      return null;
    }
    return { kind: "text", text: body };
  }

  async function submit() {
    if (onSubmit) {
      const payload = buildPayload();
      if (!payload) return;
      if (payload.kind === "buttons" && onSendButtons && !onSubmit) return;
      await onSubmit(payload);
      reset();
      return;
    }
    // modo legado
    if (panel === "buttons" && onSendButtons) {
      const payload = buildPayload();
      if (!payload) return;
      await onSendButtons({ message: payload.text, buttons: payload.buttons ?? [] });
      reset();
      return;
    }
    if (!onSend) return;
    if (!text.trim() && !mediaUrl) return;
    await onSend({ text: text.trim(), imageDataUrl: mediaKind === "image" ? mediaUrl : null });
    reset();
  }

  const textareaMinH = compact ? "min-h-[140px]" : "min-h-[220px]";
  const canSend =
    panel === "poll"
      ? cleanOptions.length >= 2 && Boolean(pollQuestion.trim() || text.trim())
      : panel === "buttons"
        ? cleanButtons.length > 0 && Boolean(text.trim())
        : panel === "link"
          ? Boolean(linkUrl.trim())
          : Boolean(text.trim() || mediaUrl);

  return (
    <div className="space-y-2">
      {mediaUrl && mediaKind === "image" && (
        <div className="relative inline-block">
          <img src={mediaUrl} alt="anexo" className="h-20 rounded-md border" />
          <button
            onClick={() => {
              setMediaUrl(null);
              setMediaKind(null);
            }}
            className="absolute -right-2 -top-2 rounded-full bg-destructive p-0.5 text-destructive-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
      {mediaUrl && mediaKind === "document" && (
        <div className="flex items-center gap-2 rounded-md border p-2 text-xs">
          <FileText className="h-4 w-4 text-primary" />
          <span className="truncate">{mediaFilename}</span>
          <button
            className="ml-auto text-muted-foreground hover:text-destructive"
            onClick={() => {
              setMediaUrl(null);
              setMediaKind(null);
              setMediaFilename(null);
            }}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {panel === "none" && text && <YoutubePreview text={text} />}

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={panel === "buttons" ? "Mensagem que acompanha os botões…" : placeholder}
        className={textareaMinH}
      />
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{helper}</span>
        <span>{text.length} caracteres</span>
      </div>

      {panel === "poll" && (
        <div className="space-y-2 rounded-md border border-dashed border-primary/40 bg-primary/5 p-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1 text-xs">
              <BarChart3 className="h-3 w-3 text-primary" /> Enquete
            </Label>
            <button className="text-[10px] text-muted-foreground hover:underline" onClick={() => setPanel("none")}>
              remover
            </button>
          </div>
          <Input
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="Pergunta da enquete"
            className="h-8 text-xs"
          />
          {pollOptions.map((o, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input
                value={o}
                onChange={(e) =>
                  setPollOptions((p) => p.map((v, idx) => (idx === i ? e.target.value : v)))
                }
                placeholder={`Opção ${i + 1}`}
                className="h-8 text-xs"
              />
              {pollOptions.length > 2 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setPollOptions((p) => p.filter((_, idx) => idx !== i))}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>
          ))}
          {pollOptions.length < 12 && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setPollOptions((p) => [...p, ""])}>
              <Plus className="mr-1 h-3 w-3" /> Opção
            </Button>
          )}
        </div>
      )}

      {panel === "buttons" && (
        <div className="space-y-2 rounded-md border border-dashed border-primary/40 bg-primary/5 p-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1 text-xs">
              <MousePointerClick className="h-3 w-3 text-primary" /> Botões interativos (máx. 3)
            </Label>
            <button className="text-[10px] text-muted-foreground hover:underline" onClick={() => setPanel("none")}>
              remover
            </button>
          </div>
          {buttons.map((b, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input
                value={b.label}
                onChange={(e) =>
                  setButtons((p) =>
                    p.map((v, idx) =>
                      idx === i ? { label: e.target.value, id: slug(e.target.value, idx) } : v,
                    ),
                  )
                }
                placeholder={`Rótulo do botão ${i + 1}`}
                className="h-8 text-xs"
                maxLength={20}
              />
              {buttons.length > 1 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setButtons((p) => p.filter((_, idx) => idx !== i))}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>
          ))}
          {buttons.length < 3 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setButtons((p) => [...p, { id: `btn_${p.length + 1}`, label: "" }])}
            >
              <Plus className="mr-1 h-3 w-3" /> Botão
            </Button>
          )}
          {cleanButtons.length > 0 && (
            <div className="rounded-md border bg-background p-2">
              <p className="whitespace-pre-line text-xs">{text || "(mensagem)"}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {cleanButtons.map((b) => (
                  <Badge key={b.id} variant="secondary" className="text-[10px]">
                    {b.label}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {panel === "link" && (
        <div className="space-y-2 rounded-md border border-dashed border-primary/40 bg-primary/5 p-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1 text-xs">
              <Newspaper className="h-3 w-3 text-primary" /> Notícia / link com prévia
            </Label>
            <button className="text-[10px] text-muted-foreground hover:underline" onClick={() => setPanel("none")}>
              remover
            </button>
          </div>
          <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" className="h-8 text-xs" />
          <Input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder="Título (opcional)" className="h-8 text-xs" />
          <Input value={linkImage} onChange={(e) => setLinkImage(e.target.value)} placeholder="URL da imagem (opcional)" className="h-8 text-xs" />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f, "image");
          }}
        />
        <input
          ref={docRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f, "document");
          }}
        />
        <div className="flex flex-wrap items-center gap-1">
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
                  <span className="text-[10px] text-muted-foreground">Descreva a ideia — a IA formata</span>
                </div>
              </DropdownMenuItem>
              {onRequestSuggestions && (
                <DropdownMenuItem onClick={() => void onRequestSuggestions()}>
                  <Lightbulb className="mr-2 h-3.5 w-3.5" />
                  <span className="text-xs font-medium">Sugestões automáticas</span>
                </DropdownMenuItem>
              )}
              {onRequestNews && (
                <DropdownMenuItem onClick={() => void onRequestNews()}>
                  <Newspaper className="mr-2 h-3.5 w-3.5" />
                  <span className="text-xs font-medium">Gerar a partir de notícia</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="ghost" disabled={uploading || busy}>
                {uploading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Paperclip className="h-3 w-3" />
                )}
                <span className="ml-1 text-xs">Anexar</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => imgRef.current?.click()}>
                <ImageIcon className="mr-2 h-3.5 w-3.5" />
                <span className="text-xs">Imagem</span>
              </DropdownMenuItem>
              {allowDocument && (
                <DropdownMenuItem onClick={() => docRef.current?.click()}>
                  <FileText className="mr-2 h-3.5 w-3.5" />
                  <span className="text-xs">Documento</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {allowLink && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel("link")} disabled={busy}>
              <Link2 className="h-3 w-3" />
              <span className="ml-1 text-xs">Notícia</span>
            </Button>
          )}
          {allowPoll && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel("poll")} disabled={busy}>
              <BarChart3 className="h-3 w-3" />
              <span className="ml-1 text-xs">Enquete</span>
            </Button>
          )}
          {(allowButtons || onSendButtons) && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel("buttons")} disabled={busy}>
              <MousePointerClick className="h-3 w-3" />
              <span className="ml-1 text-xs">Botões</span>
            </Button>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          onClick={submit}
          disabled={busy || uploading || !canSend}
          className="bg-[#25D366] hover:bg-[#1ebe57] text-white"
        >
          {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />}{" "}
          {sendLabel}
        </Button>
      </div>

      <CreateWithAIDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        onAccept={(msg) => setText(text ? text + "\n\n" + msg : msg)}
        onAcceptButtons={(payload) => {
          setText(payload.message);
          setButtons(
            payload.buttons.length > 0 ? payload.buttons : [{ id: "btn_1", label: "" }],
          );
          setPanel("buttons");
        }}
      />
    </div>
  );
}

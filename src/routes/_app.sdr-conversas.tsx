import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { suggestReply } from "@/lib/sdr-ai.functions";
import { sendWhatsappText, sendWhatsappReaction } from "@/lib/whatsapp.functions";
import { upsertAlias } from "@/lib/contact-aliases.functions";
import {
  syncChatHistory, startNewConversation, listAutopilot, setAutopilot,
} from "@/lib/sdr-actions.functions";
import {
  listConversations,
  getConversationMessages,
  classifyPendingSentiment,
  syncChatsFromZapi,
  type ConversationRow,
} from "@/lib/whatsapp-insights.functions";
import {
  MessageCircle, Sparkles, Smile, Send, Loader2, RefreshCw, Inbox, Download, Pencil,
  Check, CheckCheck, SmilePlus, Plus, History, Bot,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";


export const Route = createFileRoute("/_app/sdr-conversas")({
  head: () => ({
    meta: [
      { title: "Conversas WhatsApp — SDR Azify" },
      { name: "description", content: "Histórico real de conversas WhatsApp com sugestão de resposta via IA." },
    ],
  }),
  component: Conversas,
});

function sentimentClass(s: string) {
  if (s === "Positivo") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (s === "Negativo") return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
  return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "agora";
  if (diff < 3600) return `${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h`;
  return d.toLocaleDateString("pt-BR");
}

function Conversas() {
  const listFn = useServerFn(listConversations);
  const msgsFn = useServerFn(getConversationMessages);
  const classifyFn = useServerFn(classifyPendingSentiment);
  const importFn = useServerFn(syncChatsFromZapi);
  const suggest = useServerFn(suggestReply);
  const send = useServerFn(sendWhatsappText);
  const reactFn = useServerFn(sendWhatsappReaction);
  const renameFn = useServerFn(upsertAlias);
  const historyFn = useServerFn(syncChatHistory);
  const newConvFn = useServerFn(startNewConversation);
  const listAutoFn = useServerFn(listAutopilot);
  const setAutoFn = useServerFn(setAutopilot);
  const qc = useQueryClient();


  const convosQ = useQuery({
    queryKey: ["wa", "conversations"],
    queryFn: () => listFn(),
    refetchInterval: 30_000,
  });

  const autopilotQ = useQuery({
    queryKey: ["wa", "autopilot"],
    queryFn: () => listAutoFn(),
    refetchInterval: 45_000,
  });
  const autopilotMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const a of autopilotQ.data ?? []) m.set(a.chat_id, a.enabled);
    return m;
  }, [autopilotQ.data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const conversations = convosQ.data ?? [];
  const selected: ConversationRow | undefined =
    conversations.find((c) => c.chat_id === selectedId) ?? conversations[0];

  useEffect(() => {
    if (!selectedId && conversations[0]) setSelectedId(conversations[0].chat_id);
  }, [conversations, selectedId]);

  // Realtime: invalida cache em qualquer insert/update na tabela
  useEffect(() => {
    let channel: { unsubscribe: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      if (cancelled) return;
      const ch = supabase
        .channel("wa-messages")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "whatsapp_messages" },
          () => qc.invalidateQueries({ queryKey: ["wa"] }),
        )
        .subscribe();
      channel = { unsubscribe: () => supabase.removeChannel(ch) };
    })();
    return () => {
      cancelled = true;
      channel?.unsubscribe();
    };
  }, [qc]);

  const msgsQ = useQuery({
    queryKey: ["wa", "messages", selected?.chat_id],
    queryFn: () => msgsFn({ data: { chatId: selected!.chat_id } }),
    enabled: !!selected,
    refetchInterval: 20_000,
  });

  // Auto-backfill: ao abrir uma conversa sem histórico, tenta puxar da Z-API.
  // Multi-device pode falhar — neste caso o estado vazio explicativo aparece.
  const [autoTried, setAutoTried] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!selected) return;
    if (msgsQ.isLoading) return;
    if ((msgsQ.data?.length ?? 0) > 0) return;
    if (autoTried[selected.chat_id]) return;
    setAutoTried((p) => ({ ...p, [selected.chat_id]: true }));
    (async () => {
      try {
        const r = await historyFn({ data: { phone: selected.phone, amount: 100 } });
        if (r.unsupported || r.error) return;
        if (r.imported > 0) {
          await qc.invalidateQueries({ queryKey: ["wa"] });
        }
      } catch { /* silencioso — multi-device não suporta */ }
    })();
  }, [selected, msgsQ.data, msgsQ.isLoading, autoTried, historyFn, qc]);

  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"ai" | "send" | "sync" | "import" | "history" | "new" | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [newMessage, setNewMessage] = useState("");

  async function handleHistory() {
    if (!selected) return;
    setBusy("history");
    try {
      const res = await historyFn({ data: { phone: selected.phone, amount: 100 } });
      if (res.unsupported) {
        toast.info("Histórico retroativo indisponível", { description: res.error });
        return;
      }
      if (res.error) {
        toast.error("Falha ao buscar histórico", { description: res.error });
        return;
      }
      toast.success(`Histórico atualizado — ${res.imported} de ${res.fetched} mensagens importadas`);
      await qc.invalidateQueries({ queryKey: ["wa"] });
    } catch (e) {
      toast.error("Falha ao buscar histórico", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function handleNewConversation() {
    const phone = newPhone.replace(/\D/g, "");
    if (phone.length < 10 || !newMessage.trim()) {
      toast.error("Informe número (com DDD/país) e mensagem");
      return;
    }
    setBusy("new");
    try {
      const res = await newConvFn({ data: { phone, name: newName.trim() || undefined, message: newMessage } });
      if (!res.exists) {
        toast.error("Este número não está no WhatsApp");
        return;
      }
      if (!res.ok) {
        toast.error("Falha ao enviar a primeira mensagem");
        return;
      }
      toast.success("Conversa iniciada");
      setNewOpen(false);
      setNewPhone(""); setNewName(""); setNewMessage("");
      setSelectedId(phone);
      setTimeout(() => qc.invalidateQueries({ queryKey: ["wa"] }), 1500);
    } catch (e) {
      toast.error("Erro", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function toggleAutopilot(enabled: boolean) {
    if (!selected) return;
    try {
      await setAutoFn({ data: { chatId: selected.chat_id, phone: selected.phone, enabled } });
      toast.success(enabled ? "Piloto automático ATIVADO — o SDR responderá os próximos leads" : "Piloto automático desativado");
      await qc.invalidateQueries({ queryKey: ["wa", "autopilot"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function handleImport() {
    setBusy("import");
    try {
      const res = await importFn();
      toast.success(`${res.imported} conversas importadas — ${res.enriched} nomes resolvidos (de ${res.total})`);
      await qc.invalidateQueries({ queryKey: ["wa"] });
    } catch (e) {
      toast.error("Falha ao importar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  const msgs = msgsQ.data ?? [];

  async function handleSync() {
    setBusy("sync");
    try {
      const res = await classifyFn();
      toast.success(`Sincronizado — ${res.classified} mensagens classificadas`);
      await qc.invalidateQueries({ queryKey: ["wa"] });
    } catch (e) {
      toast.error("Falha ao sincronizar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function handleSuggest() {
    if (!selected) return;
    setBusy("ai");
    try {
      const last6 = msgs.slice(-6).map((m) => ({
        from: (m.direction === "out" ? "sdr" : "lead") as "sdr" | "lead",
        text: m.body ?? "",
      }));
      if (last6.length === 0) {
        toast.error("Sem histórico para gerar sugestão");
        return;
      }
      const res = await suggest({
        data: {
          contactName: selected.contact_name,
          company: selected.contact_name,
          sentiment: selected.sentiment,
          lastMessages: last6,
        },
      });
      if (res.ok) {
        setDraft(res.text);
        toast.success("Sugestão de resposta gerada");
      } else {
        toast.error("IA indisponível", { description: res.error });
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSend() {
    if (!draft.trim() || !selected) return;
    setBusy("send");
    try {
      const phone = selected.phone.replace(/\D/g, "");
      const res = await send({ data: { phone, message: draft } });
      if (res.ok) {
        toast.success(`Mensagem enviada para ${selected.contact_name}`);
        setDraft("");
        setTimeout(() => qc.invalidateQueries({ queryKey: ["wa"] }), 1500);
      } else {
        toast.error("Falha no envio", { description: res.body.slice(0, 140) });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <AppHeader
        title="Conversas WhatsApp"
        subtitle="Histórico real (Z-API) com sugestão de resposta via IA"
      />
      <div className="grid h-[calc(100vh-4rem)] grid-cols-1 gap-0 p-0 md:grid-cols-[320px_1fr_340px]">
        {/* Lista */}
        <div className="flex min-h-0 flex-col border-r">
          <div className="flex items-center justify-between border-b p-2">
            <span className="text-xs text-muted-foreground">
              {convosQ.isLoading ? "Carregando…" : `${conversations.length} conversas`}
            </span>
            <div className="flex gap-1">
              <Dialog open={newOpen} onOpenChange={setNewOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="default" className="h-8 gap-1 px-2" title="Iniciar nova conversa">
                    <Plus className="h-4 w-4" /> Novo
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Iniciar conversa</DialogTitle>
                    <DialogDescription>
                      Verificamos se o número está no WhatsApp e enviamos sua primeira mensagem.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="np">Número (com DDI, ex.: 5511999999999)</Label>
                      <Input id="np" inputMode="numeric" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="55 11 99999-9999" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="nn">Nome (opcional)</Label>
                      <Input id="nn" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ex.: João — Acme" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="nm">Mensagem inicial</Label>
                      <Textarea id="nm" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Olá! Sou do time Azify…" className="min-h-[100px]" />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="ghost" onClick={() => setNewOpen(false)} disabled={busy === "new"}>Cancelar</Button>
                    <Button onClick={handleNewConversation} disabled={busy === "new"}>
                      {busy === "new" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      Enviar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Button size="sm" variant="ghost" title="Importar lista de chats da Z-API" onClick={handleImport} disabled={busy !== null}>
                {busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              </Button>
              <Button size="sm" variant="ghost" title="Classificar sentimento (IA)" onClick={handleSync} disabled={busy !== null}>
                {busy === "sync" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <ScrollArea className="flex-1">
            <div className="space-y-1 p-3">
              {convosQ.isLoading && (
                <>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </>
              )}
              {!convosQ.isLoading && conversations.length === 0 && (
                <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
                  <Inbox className="mx-auto mb-2 h-6 w-6" />
                  Sem mensagens ainda. Envie algo ou aguarde uma resposta no WhatsApp conectado.
                </div>
              )}
              {conversations.map((c) => (
                <button
                  key={c.chat_id}
                  onClick={() => { setSelectedId(c.chat_id); setDraft(""); }}
                  className={cn(
                    "flex w-full gap-2 rounded-md border p-3 text-left transition hover:bg-muted/50",
                    selected?.chat_id === c.chat_id && "border-primary bg-primary/5",
                  )}
                >
                  {c.profile_pic_url ? (
                    <img src={c.profile_pic_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
                      {c.contact_name.slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-sm font-medium">{c.contact_name}</span>
                      {c.unread > 0 && <Badge className="h-5 px-1.5 text-[10px]">{c.unread}</Badge>}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">+{c.phone}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.last_message}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <Badge variant="outline" className={cn("text-[10px]", sentimentClass(c.sentiment))}>
                        {c.sentiment}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">{fmtTime(c.last_message_at)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Chat */}
        <div className="flex min-h-0 flex-col">
          <div className="border-b p-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-primary" />
              <div className="font-medium">{selected?.contact_name ?? "—"}</div>
              {selected && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6"
                  title="Renomear contato"
                  onClick={async () => {
                    const v = window.prompt("Nome do contato", selected.contact_name);
                    if (!v?.trim()) return;
                    try {
                      await renameFn({ data: { phone: selected.phone, alias: v.trim() } });
                      toast.success("Contato renomeado");
                      await qc.invalidateQueries({ queryKey: ["wa"] });
                    } catch (e) {
                      toast.error("Falha ao renomear", { description: e instanceof Error ? e.message : String(e) });
                    }
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {selected && (
                <div className="ml-auto flex items-center gap-3">
                  <div className="flex items-center gap-2 rounded-md border bg-card px-2 py-1">
                    <Bot className={cn("h-4 w-4", autopilotMap.get(selected.chat_id) ? "text-emerald-500" : "text-muted-foreground")} />
                    <Label htmlFor="autopilot" className="cursor-pointer text-xs">Piloto auto</Label>
                    <Switch
                      id="autopilot"
                      checked={autopilotMap.get(selected.chat_id) ?? false}
                      onCheckedChange={toggleAutopilot}
                    />
                  </div>
                  <Button size="sm" variant="ghost" className="h-8 gap-1 px-2" title="Buscar histórico completo na Z-API" onClick={handleHistory} disabled={busy !== null}>
                    {busy === "history" ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />}
                    <span className="text-xs">Histórico</span>
                  </Button>
                  <Badge variant="outline">+{selected.phone}</Badge>
                </div>
              )}
            </div>
          </div>

          <ScrollArea className="flex-1 bg-muted/20">
            <div className="space-y-3 p-4">
              {msgsQ.isLoading && <Skeleton className="h-16 w-2/3" />}
              {msgs.map((m) => {
                const out = m.direction === "out";
                const status = m.delivery_status;
                return (
                  <div key={m.id} className={cn("flex group", out ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "relative max-w-[80%] rounded-lg p-3 text-sm shadow-sm",
                        out ? "bg-[#25D366] text-white" : "bg-card",
                      )}
                    >
                      {m.media_url && /image/.test(m.media_mime ?? "") && (
                        <img src={m.media_url} alt="" className="mb-2 max-h-60 rounded" />
                      )}
                      {m.body ?? <em className="opacity-70">({m.message_type})</em>}
                      {m.reaction && (
                        <span className="absolute -bottom-3 right-2 rounded-full border bg-background px-1.5 py-0.5 text-xs shadow">
                          {m.reaction}
                        </span>
                      )}
                      <div className={cn("mt-1 flex items-center gap-1 text-[10px]", out ? "text-emerald-50/80" : "text-muted-foreground")}>
                        <span>{new Date(m.sent_at).toLocaleString("pt-BR")}</span>
                        {out && status === "sent" && <Check className="h-3 w-3" />}
                        {out && status === "delivered" && <CheckCheck className="h-3 w-3" />}
                        {out && status === "read" && <CheckCheck className="h-3 w-3 text-sky-300" />}
                      </div>
                      {m.message_id && (
                        <button
                          className="absolute -top-2 right-2 hidden rounded-full border bg-background p-1 text-foreground shadow group-hover:block"
                          title="Reagir 👍"
                          onClick={async () => {
                            if (!selected) return;
                            try {
                              await reactFn({ data: { phone: selected.phone, messageId: m.message_id!, reaction: "👍" } });
                              toast.success("Reação enviada");
                            } catch (e) {
                              toast.error("Falha ao reagir", { description: e instanceof Error ? e.message : String(e) });
                            }
                          }}
                        >
                          <SmilePlus className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {!msgsQ.isLoading && msgs.length === 0 && selected && (
                <div className="mx-auto max-w-md rounded-lg border bg-card p-4 text-center text-xs text-muted-foreground">
                  <Inbox className="mx-auto mb-2 h-6 w-6 opacity-60" />
                  <p className="font-medium text-foreground">Sem histórico antigo disponível</p>
                  <p className="mt-1">
                    O Z-API em modo multi-device não devolve mensagens anteriores à conexão.
                    Mensagens novas (recebidas ou enviadas daqui) aparecem aqui em tempo real.
                  </p>
                </div>
              )}
            </div>
          </ScrollArea>
          <div className="border-t p-3">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Escreva uma resposta ou peça sugestão à IA…"
              className="min-h-[80px]"
              disabled={!selected}
            />
            <div className="mt-2 flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={handleSuggest} disabled={busy !== null || !selected}>
                {busy === "ai" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                Sugerir com IA
              </Button>
              <Button
                size="sm"
                onClick={handleSend}
                disabled={busy !== null || !draft.trim() || !selected}
                className="bg-[#25D366] hover:bg-[#1ebe57] text-white"
              >
                {busy === "send" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Enviar WhatsApp
              </Button>
            </div>
          </div>
        </div>

        {/* Insights do contato */}
        <div className="border-l p-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Sinais do contato</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Sentimento</span>
                <Badge variant="outline" className={sentimentClass(selected?.sentiment ?? "Neutro")}>
                  <Smile className="mr-1 h-3 w-3" /> {selected?.sentiment ?? "—"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Mensagens</span>
                <span className="font-medium">{selected?.total_messages ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Última atividade</span>
                <span className="font-medium">{selected ? fmtTime(selected.last_message_at) : "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Não lidas (24h)</span>
                <span className="font-medium">{selected?.unread ?? 0}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

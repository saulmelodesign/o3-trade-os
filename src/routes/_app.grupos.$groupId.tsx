import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  ArrowLeft,
  Cake,
  MessageCircle,
  Send,
  Sparkles,
  Wand2,
  Loader2,
  Users,
  ListChecks,
  Newspaper,
  Edit3,
  Plus,
  Trash2,
  Bot,
  RefreshCw,
  BarChart3,
} from "lucide-react";
import { GroupInsightsPanel } from "@/components/insights-panels";
import { YoutubePreview, extractYoutubeId } from "@/components/youtube-preview";
import { getYoutubeInfo } from "@/lib/youtube.functions";

import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  getCommunityGroupDetail,
  getGroupMessages,
  updateMemberProfile,
  upsertWelcomeConfig,
  syncGroupMemberNames,
  syncChatHistory,
} from "@/lib/community.functions";

import {
  suggestGroupContent,
  suggestFromIdea,
  suggestBirthdayMessage,
  suggestWelcomeMessage,
  suggestGroupPoll,
  postPollToGroup,
  suggestFromNews,
  postToGroup,
  type ContentSuggestion,
} from "@/lib/group-ai.functions";
import { sendWhatsappText, sendWhatsappImage, sendWhatsappLink, sendWhatsappButtons, sendWhatsappDocument } from "@/lib/whatsapp.functions";
import { listAutopilot, setAutopilot } from "@/lib/sdr-actions.functions";
import { revalidateGroupMembers, listGroups } from "@/lib/whatsapp-groups.functions";

import { MessageComposer } from "@/components/message-composer";
import { GroupMoodStrip } from "@/components/group-mood-strip";
import { GroupPlaybookPanel } from "@/components/group-playbook-panel";
import { GROUP_CATEGORIES, getGroupCategory, setGroupCategory, type GroupCategory } from "@/lib/group-playbook.functions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatNameSources(stats?: Record<string, number>) {
  const labels: Record<string, string> = {
    group_history: "histórico do grupo",
    webhook: "mensagens novas",
    contact_list: "lista de contatos",
    contact_metadata: "metadados do contato",
    chat_list: "lista de chats",
    chat_metadata: "metadados do chat",
    wapi: "W-API",
    group_metadata: "metadata do grupo",
    tilde: "limpeza ~",
    manual: "manual",
  };
  return Object.entries(stats ?? {})
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${count} ${labels[key] ?? key}`)
    .join(" · ");
}

export const Route = createFileRoute("/_app/grupos/$groupId")({
  head: () => ({ meta: [{ title: "Grupo — Gestão de Comunidade" }] }),
  component: GroupDetailPage,
});

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const listGroupsFn = useServerFn(listGroups);
  const groupsQ = useQuery({ queryKey: ["wa", "groups"], queryFn: () => listGroupsFn() });
  const postBlocked = Boolean(groupsQ.data?.find((g) => g.group_id === groupId)?.post_blocked);
  const qc = useQueryClient();
  const detailFn = useServerFn(getCommunityGroupDetail);
  const msgsFn = useServerFn(getGroupMessages);
  const updateMemberFn = useServerFn(updateMemberProfile);
  const upsertWelcomeFn = useServerFn(upsertWelcomeConfig);
  const suggestPostFn = useServerFn(suggestGroupContent);
  const suggestIdeaFn = useServerFn(suggestFromIdea);
  const suggestBdayFn = useServerFn(suggestBirthdayMessage);
  const suggestWelcomeFn = useServerFn(suggestWelcomeMessage);
  const suggestPollFn = useServerFn(suggestGroupPoll);
  const postPollFn = useServerFn(postPollToGroup);
  const suggestNewsFn = useServerFn(suggestFromNews);
  const postFn = useServerFn(postToGroup);
  const sendDmFn = useServerFn(sendWhatsappText);
  const sendImgFn = useServerFn(sendWhatsappImage);
  const sendLinkFn = useServerFn(sendWhatsappLink);
  const sendButtonsFn = useServerFn(sendWhatsappButtons);
  const sendDocFn = useServerFn(sendWhatsappDocument);
  const syncNamesFn = useServerFn(syncGroupMemberNames);
  const syncHistoryFn = useServerFn(syncChatHistory);
  const listAutoFn = useServerFn(listAutopilot);
  const setAutoFn = useServerFn(setAutopilot);
  const revalidateFn = useServerFn(revalidateGroupMembers);


  const dq = useQuery({
    queryKey: ["wa", "group-detail", groupId],
    queryFn: () => detailFn({ data: { groupId } }),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const mq = useQuery({
    queryKey: ["wa", "group-messages", groupId],
    queryFn: () => msgsFn({ data: { groupId, limit: 300 } }),
    refetchInterval: 30_000,
  });
  const apq = useQuery({
    queryKey: ["wa", "autopilot"],
    queryFn: () => listAutoFn(),
    refetchInterval: 60_000,
  });
  const autopilotOn = (apq.data ?? []).some((a) => a.chat_id === groupId && a.enabled);

  const d = dq.data;

  const getCatFn = useServerFn(getGroupCategory);
  const setCatFn = useServerFn(setGroupCategory);
  const catQ = useQuery({ queryKey: ["group-category", groupId], queryFn: () => getCatFn({ data: { groupId } }) });
  const category = catQ.data?.category ?? null;
  async function changeCategory(v: string) {
    const c = v === "none" ? null : (v as GroupCategory);
    const r = await setCatFn({ data: { groupId, category: c } });
    if (!r.ok) return toast.error("Erro", { description: r.error });
    qc.setQueryData(["group-category", groupId], { category: c });
    qc.invalidateQueries({ queryKey: ["group-categories"] });
    toast.success("Categoria atualizada");
  }

  const chatRef = useRef<HTMLDivElement>(null);
  const stickBottom = useRef(true);
  const lastCount = useRef(0);
  useEffect(() => {
    const el = chatRef.current;
    const n = mq.data?.length ?? 0;
    if (!el || n === 0) {
      lastCount.current = 0;
      return;
    }
    if (lastCount.current === 0 || stickBottom.current) {
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
    }
    lastCount.current = n;
  }, [mq.data, d]);

  const [bdayBusy, setBdayBusy] = useState<string | null>(null);
  const [bdayMsg, setBdayMsg] = useState<Record<string, string>>({});

  const [welcomeEnabled, setWelcomeEnabled] = useState(false);
  const [welcomeTemplate, setWelcomeTemplate] = useState("");
  const [welcomeBusy, setWelcomeBusy] = useState(false);
  const welcomeHydrated = useRef(false);
  useEffect(() => {
    if (d && !welcomeHydrated.current) {
      welcomeHydrated.current = true;
      setWelcomeEnabled(d.welcome_enabled);
      setWelcomeTemplate(d.welcome_template);
    }
  }, [d]);

  // Realtime: nova mensagem do grupo → revalida
  useEffect(() => {
    let ch: { unsubscribe: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      if (cancelled) return;
      const channel = supabase
        .channel(`group-${groupId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "whatsapp_messages",
            filter: `group_id=eq.${groupId}`,
          },
          () => qc.invalidateQueries({ queryKey: ["wa", "group-messages", groupId] }),
        )
        .subscribe();
      ch = { unsubscribe: () => supabase.removeChannel(channel) };
    })();
    return () => {
      cancelled = true;
      ch?.unsubscribe();
    };
  }, [groupId, qc]);

  // Composer + autopilot
  const [draft, setDraft] = useState("");
  const [composerText, setComposerText] = useState("");
  const [sendBusy, setSendBusy] = useState(false);
  const [namesBusy, setNamesBusy] = useState(false);
  const [revalBusy, setRevalBusy] = useState(false);

  async function revalidateMembers() {
    setRevalBusy(true);
    try {
      const r = await revalidateFn({ data: { groupId } });
      toast.success(
        r.removed > 0
          ? `${r.removed} participante(s) removido(s) do grupo`
          : "Lista de membros já está correta",
        { description: `${r.participants} participantes confirmados no WhatsApp` },
      );
      await qc.invalidateQueries({ queryKey: ["wa", "group-detail", groupId] });
    } catch (e) {
      toast.error("Falha ao revalidar", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setRevalBusy(false);
    }
  }


  async function sendToGroup() {
    if (!draft.trim()) return;
    setSendBusy(true);
    try {
      // groupId é o "phone" no Z-API
      const r = await sendDmFn({ data: { phone: groupId, message: draft } });
      if (r.ok) {
        toast.success("Mensagem enviada ao grupo");
        setDraft("");
        setTimeout(
          () => qc.invalidateQueries({ queryKey: ["wa", "group-messages", groupId] }),
          1500,
        );
      } else toast.error("Falha", { description: r.body.slice(0, 140) });
    } catch (e) {
      toast.error("Erro", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSendBusy(false);
    }
  }

  async function toggleAutopilot(enabled: boolean) {
    try {
      await setAutoFn({ data: { chatId: groupId, phone: groupId, enabled } });
      toast.success(
        enabled ? "Piloto automático ATIVADO neste grupo" : "Piloto automático desativado",
      );
      await qc.invalidateQueries({ queryKey: ["wa", "autopilot"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function syncNames() {
    setNamesBusy(true);
    try {
      const r = await syncNamesFn({ data: { groupId, refreshAvatars: true } });
      toast.success(
        `${r.names_found} nomes encontrados · ${r.still_missing} sem pushname · ${r.avatars} fotos novas`,
        { description: formatNameSources(r.by_source) || `${r.contacts_scanned} contatos consultados na Z-API` },
      );
      await qc.invalidateQueries({ queryKey: ["wa", "group-detail", groupId] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setNamesBusy(false);
    }
  }

  const [historyBusy, setHistoryBusy] = useState(false);
  async function syncHistory(silent = false) {
    setHistoryBusy(true);
    try {
      const r = await syncHistoryFn({ data: { chatId: groupId, amount: 200 } });
      if (r.unsupported) {
        if (!silent) toast.info("Histórico retroativo indisponível", { description: r.error });
      } else if (r.error) {
        if (!silent) toast.error("Z-API", { description: r.error });
      } else if (!silent) {
        toast.success(`${r.inserted} mensagens importadas (${r.fetched} obtidas)`);
      }
      await qc.invalidateQueries({ queryKey: ["wa", "group-messages", groupId] });
    } catch (e) {
      if (!silent)
        toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setHistoryBusy(false);
    }
  }

  // Auto-backfill: se só temos linhas "seed" ou nenhuma, tenta puxar o histórico via REST.
  // Em multi-device a Z-API bloqueia; neste caso mostramos o banner explicativo.
  const autoHistRef = useRef(false);
  useEffect(() => {
    if (autoHistRef.current || mq.isLoading || !mq.data) return;
    const real = mq.data.filter(
      (m) => m.message_type !== "group-seed" && m.message_type !== "seed",
    );
    if (real.length === 0) {
      autoHistRef.current = true;
      syncHistory(true);
    } else {
      autoHistRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mq.isLoading, mq.data]);

  const [ideaText, setIdeaText] = useState("");
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [ideaResult, setIdeaResult] = useState<{ title: string; body: string } | null>(null);

  const [posts, setPosts] = useState<ContentSuggestion[]>([]);
  const [postsBusy, setPostsBusy] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [posting, setPosting] = useState<string | null>(null);

  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollBusy, setPollBusy] = useState<"gen" | "post" | null>(null);

  const [newsOpen, setNewsOpen] = useState(false);
  const [newsTopic, setNewsTopic] = useState("");
  const [newsTitle, setNewsTitle] = useState("");
  const [newsDesc, setNewsDesc] = useState("");
  const [newsUrl, setNewsUrl] = useState("");
  const [newsBusy, setNewsBusy] = useState<"gen" | "post" | null>(null);

  async function saveMemberBirthday(phone: string, birthday: string | null) {
    try {
      await updateMemberFn({ data: { phone, birthday } });
      toast.success("Aniversário salvo");
      await qc.invalidateQueries({ queryKey: ["wa", "group-detail", groupId] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function genBday(name: string, phone: string) {
    setBdayBusy(phone);
    try {
      const r = await suggestBdayFn({ data: { name, groupName: d?.name } });
      if (r.ok) setBdayMsg((m) => ({ ...m, [phone]: r.message }));
      else toast.error("IA indisponível", { description: r.error });
    } finally {
      setBdayBusy(null);
    }
  }

  async function sendBdayDm(phone: string) {
    const msg = bdayMsg[phone];
    if (!msg?.trim()) return toast.error("Gere ou escreva uma mensagem primeiro");
    try {
      const r = await sendDmFn({ data: { phone, message: msg } });
      if (r.ok) toast.success("Parabéns enviado");
      else toast.error("Falha", { description: r.body.slice(0, 140) });
    } catch (e) {
      toast.error("Erro", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function saveWelcome() {
    setWelcomeBusy(true);
    try {
      await upsertWelcomeFn({
        data: { groupId, enabled: welcomeEnabled, template: welcomeTemplate || "Olá {nome}! 👋" },
      });
      toast.success("Boas-vindas atualizadas");
      await qc.invalidateQueries({ queryKey: ["wa", "group-detail", groupId] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setWelcomeBusy(false);
    }
  }

  async function genWelcomeTpl() {
    try {
      const r = await suggestWelcomeFn({ data: { groupId } });
      if (r.ok) setWelcomeTemplate(r.template);
      else toast.error("IA indisponível", { description: r.error });
    } catch (e) {
      toast.error("Erro", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function genIdea() {
    if (!ideaText.trim()) return toast.error("Digite uma ideia");
    setIdeaBusy(true);
    try {
      const r = await suggestIdeaFn({ data: { groupId, idea: ideaText } });
      if (r.ok) setIdeaResult({ title: r.title, body: r.body });
      else toast.error("IA indisponível", { description: r.error });
    } finally {
      setIdeaBusy(false);
    }
  }

  async function postIdea() {
    if (!ideaResult) return;
    try {
      const r = await postFn({
        data: { groupId, message: `*${ideaResult.title}*\n\n${ideaResult.body}` },
      });
      if (r.ok) {
        toast.success("Postado");
        setIdeaResult(null);
        setIdeaText("");
      } else toast.error("Falha", { description: r.raw });
    } catch (e) {
      toast.error("Erro", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function genPosts() {
    setPostsBusy(true);
    try {
      const r = await suggestPostFn({ data: { groupId } });
      if (r.ok) setPosts(r.suggestions);
      else toast.error("IA indisponível", { description: r.error });
    } finally {
      setPostsBusy(false);
    }
  }
  function updatePost(idx: number, patch: Partial<ContentSuggestion>) {
    setPosts((arr) => arr.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }
  async function postSuggestion(s: ContentSuggestion) {
    setPosting(s.title);
    try {
      const r = await postFn({ data: { groupId, message: `*${s.title}*\n\n${s.body}` } });
      if (r.ok) {
        toast.success("Postado");
        setEditingIdx(null);
      } else toast.error("Falha", { description: r.raw });
    } finally {
      setPosting(null);
    }
  }

  async function genPoll() {
    setPollBusy("gen");
    try {
      const r = await suggestPollFn({ data: { groupId } });
      if (r.ok) {
        setPollQuestion(r.question);
        setPollOptions(r.options.length >= 2 ? r.options : [...r.options, ""]);
        setPollOpen(true);
      } else toast.error("IA indisponível", { description: r.error });
    } finally {
      setPollBusy(null);
    }
  }
  async function postPoll() {
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || opts.length < 2) return toast.error("Pergunta + 2 opções");
    setPollBusy("post");
    try {
      const r = await postPollFn({ data: { groupId, question: pollQuestion, options: opts } });
      if (r.ok) {
        toast.success("Enquete enviada");
        setPollOpen(false);
      } else {
        toast.error("Falha ao enviar enquete", {
          description: r.errorMessage ?? r.raw.slice(0, 200) ?? `HTTP ${r.status}`,
        });
      }
    } finally {
      setPollBusy(null);
    }
  }

  async function genNews() {
    if (!newsTopic.trim()) return toast.error("Informe tema ou link");
    setNewsBusy("gen");
    try {
      const r = await suggestNewsFn({ data: { groupId, topic: newsTopic } });
      if (r.ok) {
        setNewsTitle(r.title);
        setNewsDesc(r.description);
        setNewsUrl(r.url);
      } else toast.error("IA indisponível", { description: r.error });
    } finally {
      setNewsBusy(null);
    }
  }
  async function postNews() {
    if (!newsTitle.trim() || !newsDesc.trim()) return toast.error("Preencha título e descrição");
    setNewsBusy("post");
    try {
      const msg = `*${newsTitle.trim()}*\n\n${newsDesc.trim()}${newsUrl.trim() ? `\n\n${newsUrl.trim()}` : ""}`;
      const r = await postFn({ data: { groupId, message: msg } });
      if (r.ok) {
        toast.success("Notícia postada");
        setNewsOpen(false);
        setNewsTopic("");
        setNewsTitle("");
        setNewsDesc("");
        setNewsUrl("");
      } else toast.error("Falha", { description: r.raw });
    } finally {
      setNewsBusy(null);
    }
  }

  return (
    <>
      <AppHeader
        title={d?.name ?? "Grupo"}
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <span className="select-all font-mono">ID: {groupId}</span>
            <Select value={category ?? "none"} onValueChange={changeCategory}>
              <SelectTrigger className="h-7 w-[150px] text-xs"><SelectValue placeholder="Categoria" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {GROUP_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{CATEGORY_LABEL[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </span>
        }
        subtitle={d?.description ?? "Painel completo da comunidade"}
      />
      <div className="space-y-4 p-6">
        <Link
          to="/grupos"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>

        {dq.isLoading && <Skeleton className="h-64 w-full" />}
        {d && (
          <Tabs defaultValue="historico">
            <TabsList>
              <TabsTrigger value="historico">
                <MessageCircle className="mr-1 h-3 w-3" />
                Histórico & IA
              </TabsTrigger>
              <TabsTrigger value="membros">
                <Users className="mr-1 h-3 w-3" />
                Membros & Gestão ({d.members.length})
              </TabsTrigger>
              <TabsTrigger value="insights">
                <BarChart3 className="mr-1 h-3 w-3" />
                Insights
              </TabsTrigger>
              {category === "suporte" && (
                <TabsTrigger value="playbook">
                  <BarChart3 className="mr-1 h-3 w-3" />
                  Playbook
                </TabsTrigger>
              )}
            </TabsList>
            {category === "suporte" && (
              <TabsContent value="playbook" className="mt-3">
                <GroupPlaybookPanel groupId={groupId} />
              </TabsContent>
            )}

            <TabsContent value="insights" className="mt-3">
              <GroupInsightsPanel groupId={groupId} />
            </TabsContent>


            <TabsContent value="historico" className="mt-3">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                {/* Conversa */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
                    <CardTitle className="text-base">Conversa do grupo</CardTitle>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => syncHistory(false)}
                        disabled={historyBusy}
                      >
                        {historyBusy ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-1 h-3 w-3" />
                        )}
                        Atualizar histórico
                      </Button>
                      <div className="flex items-center gap-2 rounded-md border bg-card px-2 py-1">
                        <Bot
                          className={cn(
                            "h-4 w-4",
                            autopilotOn ? "text-emerald-500" : "text-muted-foreground",
                          )}
                        />
                        <Label htmlFor="group-autopilot" className="cursor-pointer text-xs">
                          Piloto auto
                        </Label>
                        <Switch
                          id="group-autopilot"
                          checked={autopilotOn}
                          onCheckedChange={toggleAutopilot}
                        />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {mq.isLoading && <Skeleton className="h-40 w-full" />}
                    {!mq.isLoading &&
                      (mq.data?.filter(
                        (m) => m.message_type !== "group-seed" && m.message_type !== "seed",
                      ).length ?? 0) === 0 && (
                        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-300">
                          <p className="font-semibold">Sem histórico ainda.</p>
                          <p className="mt-1">
                            A instância está em modo <strong>multi-device</strong>: a Z-API não
                            permite buscar histórico retroativo. Somente mensagens novas aparecerão
                            via webhook.
                          </p>
                          <p className="mt-1">
                            Para mensagens novas chegarem, configure no painel{" "}
                            <strong>Z-API → Webhooks</strong> a URL abaixo em <em>Ao receber</em>,{" "}
                            <em>Ao enviar</em>, <em>Status da mensagem</em> e <em>Notificação</em>{" "}
                            (mantenha "Notificar mensagens enviadas por mim" ligado):
                          </p>
                          <code className="mt-2 block break-all rounded bg-background/50 p-2 font-mono text-[11px]">
                            https://project--12b3cc87-37fe-4181-928b-c80463c534cd-dev.lovable.app/api/public/zapi-webhook
                          </code>
                        </div>
                      )}

                    <GroupMoodStrip groupId={groupId} onUseReply={setComposerText} />
                    <div
                      ref={chatRef}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                      }}
                      className="h-[26vh] w-full min-w-0 overflow-y-auto overflow-x-hidden rounded-md border bg-muted/20 p-3"
                    >
                      <div className="min-w-0 space-y-3">
                        {(mq.data ?? [])
                          .filter(
                            (m) => m.message_type !== "group-seed" && m.message_type !== "seed",
                          )
                          .map((m) => {
                            const out = m.direction === "out";
                            return (
                              <div
                                key={m.id}
                                className={cn("flex", out ? "justify-end" : "justify-start")}
                              >
                                <div
                                  className={cn(
                                    "min-w-0 max-w-[80%] overflow-hidden break-words rounded-lg p-2.5 text-sm shadow-sm [overflow-wrap:anywhere]",
                                    out ? "bg-[#25D366] text-white" : "bg-card",
                                  )}
                                >
                                  {!out && (
                                    <div className="mb-0.5 text-[11px] font-semibold opacity-80">
                                      {m.sender_name ?? `+${m.sender_phone}`}
                                    </div>
                                  )}
                                  {m.media_url && m.message_type === "image" && (
                                    <img
                                      src={m.media_url}
                                      alt=""
                                      className="mb-1 max-h-48 rounded"
                                    />
                                  )}
                                  <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">
                                    {m.body ?? `(${m.message_type ?? "mídia"})`}
                                  </p>
                                  {m.body && extractYoutubeId(m.body) && (
                                    <YoutubePreview text={m.body} className="mt-1.5 w-64 max-w-full" />
                                  )}
                                  <div
                                    className={cn(
                                      "mt-1 text-[10px]",
                                      out ? "text-emerald-50/80" : "text-muted-foreground",
                                    )}
                                  >
                                    {fmtTime(m.sent_at)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                    {postBlocked && (
                      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                        Este é o grupo de avisos de uma comunidade: só administradores podem postar. O WhatsApp descarta mensagens enviadas pelo número conectado. Torne o número conectado ao app administrador da comunidade e sincronize os grupos.
                      </div>
                    )}
                    <MessageComposer
                      value={composerText}
                      onValueChange={setComposerText}
                      placeholder="Escrever para o grupo…"
                      busy={sendBusy}
                      compact
                      allowPoll
                      allowButtons
                      allowLink
                      allowDocument
                      onRequestSuggestions={genPosts}
                      suggestionsBusy={postsBusy}
                      onSubmit={async (p) => {
                        setSendBusy(true);
                        try {
                          const fail = (body: string) =>
                            toast.error("Falha", { description: body.slice(0, 140) });
                          if (p.kind === "buttons") {
                            const r = await sendButtonsFn({
                              data: { phone: groupId, message: p.text, buttons: p.buttons ?? [] },
                            });
                            r.ok ? toast.success("Mensagem com botões enviada") : fail(r.body);
                          } else if (p.kind === "poll") {
                            const r = await postPollFn({
                              data: {
                                groupId,
                                question: p.poll!.question,
                                options: p.poll!.options,
                              },
                            });
                            r.ok ? toast.success("Enquete enviada") : fail(r.errorMessage ?? r.raw);
                          } else if (p.kind === "link") {
                            const r = await sendLinkFn({
                              data: {
                                phone: groupId,
                                message: p.text,
                                linkUrl: p.link!.linkUrl,
                                title: p.link!.title,
                                description: p.link!.description,
                                image: p.link!.image,
                                linkType: "LARGE",
                              },
                            });
                            r.ok ? toast.success("Link enviado com prévia") : fail(r.body);
                          } else if (p.kind === "image") {
                            const r = await sendImgFn({
                              data: { phone: groupId, image: p.mediaUrl!, caption: p.text },
                            });
                            r.ok ? toast.success("Imagem enviada") : fail(r.body);
                          } else if (p.kind === "document") {
                            const ext = (p.mediaFilename?.split(".").pop() || "pdf").toLowerCase();
                            const r = await sendDocFn({
                              data: {
                                phone: groupId,
                                documentBase64: p.mediaUrl!,
                                fileName: p.mediaFilename ?? "arquivo",
                                ext,
                              },
                            });
                            r.ok ? toast.success("Documento enviado") : fail(r.body);
                            if (r.ok && p.text)
                              await sendDmFn({ data: { phone: groupId, message: p.text } });
                          } else {
                            const ytMatch = p.text.match(
                              /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
                            );
                            let sent = false;
                            if (ytMatch) {
                              const id = ytMatch[1];
                              const yt = await getYoutubeInfo({ data: { id } }).catch(() => null);
                              const r = await sendLinkFn({
                                data: {
                                  phone: groupId,
                                  message: p.text,
                                  linkUrl: `https://youtube.com/watch?v=${id}`,
                                  title: yt?.title ?? "YouTube",
                                  description: yt?.author ?? p.text.slice(0, 120),
                                  image: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
                                  linkType: "LARGE",
                                },
                              });
                              if (r.ok) {
                                toast.success("Mensagem com prévia enviada");
                                sent = true;
                              }
                            }
                            if (!sent) {
                              const r = await sendDmFn({ data: { phone: groupId, message: p.text } });
                              r.ok ? toast.success("Mensagem enviada") : fail(r.body);
                            }
                          }
                          setTimeout(
                            () =>
                              qc.invalidateQueries({ queryKey: ["wa", "group-messages", groupId] }),
                            1500,
                          );
                        } catch (e) {
                          toast.error("Erro", {
                            description: e instanceof Error ? e.message : String(e),
                          });
                        } finally {
                          setSendBusy(false);
                        }
                      }}
                    />
                  </CardContent>
                </Card>

                {/* IA rápida: enquete, notícia + sugestões geradas pelo composer */}
                <div className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Sparkles className="h-4 w-4" />
                        Ferramentas rápidas
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={genPoll}
                          disabled={pollBusy === "gen"}
                        >
                          {pollBusy === "gen" ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <ListChecks className="mr-1 h-3 w-3" />
                          )}{" "}
                          Enquete
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setNewsOpen(true)}>
                          <Newspaper className="mr-1 h-3 w-3" /> Notícia
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Use o botão <strong>IA</strong> no composer à esquerda para criar posts a
                        partir de uma ideia ou gerar sugestões automáticas.
                      </p>
                      {posts.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-muted-foreground">
                            Sugestões geradas
                          </div>
                          {posts.map((s, i) => (
                            <div key={i} className="rounded-md border p-3 text-xs space-y-2">
                              {editingIdx === i ? (
                                <>
                                  <Input
                                    value={s.title}
                                    onChange={(e) => updatePost(i, { title: e.target.value })}
                                    className="h-8 font-medium"
                                  />
                                  <Textarea
                                    value={s.body}
                                    onChange={(e) => updatePost(i, { body: e.target.value })}
                                    className="min-h-[80px] text-xs"
                                  />
                                  <div className="flex justify-end gap-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => setEditingIdx(null)}
                                    >
                                      Pronto
                                    </Button>
                                    <Button
                                      size="sm"
                                      onClick={() => postSuggestion(s)}
                                      disabled={posting === s.title}
                                    >
                                      {posting === s.title ? (
                                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                      ) : (
                                        <Send className="mr-1 h-3 w-3" />
                                      )}
                                      Postar
                                    </Button>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="font-medium">{s.title}</div>
                                  <p className="text-muted-foreground whitespace-pre-line">
                                    {s.body}
                                  </p>
                                  <div className="flex gap-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setEditingIdx(i)}
                                    >
                                      <Edit3 className="mr-1 h-3 w-3" /> Editar
                                    </Button>
                                    <Button
                                      size="sm"
                                      onClick={() => postSuggestion(s)}
                                      disabled={posting === s.title}
                                    >
                                      {posting === s.title ? (
                                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                      ) : (
                                        <Send className="mr-1 h-3 w-3" />
                                      )}
                                      Postar
                                    </Button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="membros" className="mt-3">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
                    <CardTitle className="text-base">Membros ({d.members.length})</CardTitle>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          setNamesBusy(true);
                          try {
                            const r = await syncNamesFn({ data: { groupId, refreshAvatars: false } });
                            toast.success(
                              `${r.names_found} nomes encontrados · ${r.still_missing} sem pushname`,
                              { description: `${r.contacts_scanned} contatos consultados na Z-API` },
                            );
                            await qc.invalidateQueries({ queryKey: ["wa", "group-detail", groupId] });
                          } catch (e) {
                            toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
                          } finally {
                            setNamesBusy(false);
                          }
                        }}
                        disabled={namesBusy}
                      >
                        <Sparkles className="mr-1 h-3 w-3" />
                        Buscar nomes ausentes
                      </Button>
                      <Button size="sm" variant="outline" onClick={syncNames} disabled={namesBusy}>
                        {namesBusy ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-1 h-3 w-3" />
                        )}
                        Sincronizar nomes
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={revalidateMembers}
                        disabled={revalBusy}
                      >
                        {revalBusy ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <ListChecks className="mr-1 h-3 w-3" />
                        )}
                        Revalidar membros
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {d.participants_count > 0 && d.participants_count !== d.members.length && (
                      <div className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                        O WhatsApp informa <strong>{d.participants_count}</strong> participantes, mas há{" "}
                        <strong>{d.members.length}</strong> salvos aqui. Clique em “Revalidar membros” para
                        remover quem já saiu do grupo.
                      </div>
                    )}
                    <ScrollArea className="h-[60vh]">

                      <div className="space-y-1">
                        {d.members.map((m) => {
                          const initials = (m.name || "?")
                            .split(/\s+/)
                            .map((s) => s[0])
                            .filter(Boolean)
                            .slice(0, 2)
                            .join("")
                            .toUpperCase();
                          return (
                            <div
                              key={m.phone}
                              className="grid grid-cols-[auto_1fr_60px_60px_130px] items-center gap-2 rounded-md border p-2 text-sm"
                            >
                              <Avatar className="h-8 w-8">
                                {m.avatar_url && <AvatarImage src={m.avatar_url} alt={m.name} />}
                                <AvatarFallback className="text-[10px]">
                                  {initials || "?"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-medium">
                                  {m.name}
                                  {m.is_admin && (
                                    <Badge variant="outline" className="ml-1 h-4 px-1 text-[9px]">
                                      admin
                                    </Badge>
                                  )}
                                  {m.name_source !== "profile" && m.name_source !== "pushname" && (
                                    <Badge
                                      variant="outline"
                                      title="Nome original do WhatsApp indisponível — mostrando fallback"
                                      className="ml-1 h-4 px-1 text-[9px] text-amber-600 border-amber-500/40"
                                    >
                                      sem pushname
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-[11px] text-muted-foreground">+{m.phone}</div>
                              </div>
                              <div className="text-right text-xs">
                                <div className="font-semibold">{m.messages_count}</div>
                                <div className="text-[10px] text-muted-foreground">msgs</div>
                              </div>
                              <div className="text-right text-xs">
                                <div className="font-semibold">{m.engagement_pct}%</div>
                                <div className="text-[10px] text-muted-foreground">eng.</div>
                              </div>
                              <Input
                                type="date"
                                defaultValue={m.birthday ?? ""}
                                onBlur={(e) => {
                                  const v = e.target.value;
                                  if (v !== (m.birthday ?? ""))
                                    saveMemberBirthday(m.phone, v || null);
                                }}
                                className="h-7 text-xs"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>

                <div className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Cake className="h-4 w-4" />
                        Aniversariantes de hoje
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {d.birthdays_today.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          Nenhum membro faz aniversário hoje.
                        </p>
                      )}
                      {d.birthdays_today.map((m) => (
                        <div key={m.phone} className="rounded-md border p-3 space-y-2">
                          <div className="font-medium text-sm">🎉 {m.name}</div>
                          <Textarea
                            value={bdayMsg[m.phone] ?? ""}
                            onChange={(e) =>
                              setBdayMsg((s) => ({ ...s, [m.phone]: e.target.value }))
                            }
                            placeholder="Mensagem de parabéns…"
                            className="min-h-[70px] text-xs"
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => genBday(m.name, m.phone)}
                              disabled={bdayBusy === m.phone}
                            >
                              {bdayBusy === m.phone ? (
                                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                              ) : (
                                <Wand2 className="mr-1 h-3 w-3" />
                              )}{" "}
                              IA
                            </Button>
                            <Button size="sm" onClick={() => sendBdayDm(m.phone)}>
                              <Send className="mr-1 h-3 w-3" /> Enviar
                            </Button>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Boas-vindas a novos membros</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="welcome-sw" className="text-xs">
                          Ativar boas-vindas automáticas
                        </Label>
                        <Switch
                          id="welcome-sw"
                          checked={welcomeEnabled}
                          onCheckedChange={setWelcomeEnabled}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          Template (use {"{nome}"} como placeholder)
                        </Label>
                        <Textarea
                          value={welcomeTemplate}
                          onChange={(e) => setWelcomeTemplate(e.target.value)}
                          className="min-h-[100px] text-xs"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={genWelcomeTpl}>
                          <Wand2 className="mr-1 h-3 w-3" /> Sugerir IA
                        </Button>
                        <Button size="sm" onClick={saveWelcome} disabled={welcomeBusy}>
                          {welcomeBusy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}{" "}
                          Salvar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        )}

        <Dialog open={pollOpen} onOpenChange={setPollOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Enquete</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Input
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Pergunta"
              />
              {pollOptions.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={o}
                    onChange={(e) =>
                      setPollOptions((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))
                    }
                    placeholder={`Opção ${i + 1}`}
                  />
                  {pollOptions.length > 2 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setPollOptions((arr) => arr.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {pollOptions.length < 12 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPollOptions((arr) => [...arr, ""])}
                >
                  <Plus className="mr-1 h-3 w-3" /> opção
                </Button>
              )}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPollOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={postPoll} disabled={pollBusy === "post"}>
                {pollBusy === "post" ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <Send className="mr-1 h-3 w-3" />
                )}
                Enviar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={newsOpen} onOpenChange={setNewsOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Transformar notícia em post</DialogTitle>
              <DialogDescription>Tema ou URL.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={newsTopic}
                  onChange={(e) => setNewsTopic(e.target.value)}
                  placeholder="Tema ou https://..."
                />
                <Button onClick={genNews} disabled={newsBusy === "gen"}>
                  {newsBusy === "gen" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                </Button>
              </div>
              {(newsTitle || newsDesc || newsUrl) && (
                <div className="space-y-2 rounded-md border p-3">
                  <Input
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    placeholder="Título"
                  />
                  <Textarea
                    value={newsDesc}
                    onChange={(e) => setNewsDesc(e.target.value)}
                    className="min-h-[80px]"
                    placeholder="Descrição"
                  />
                  <Input
                    value={newsUrl}
                    onChange={(e) => setNewsUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setNewsOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={postNews} disabled={newsBusy !== null || !newsTitle.trim()}>
                {newsBusy === "post" ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <Send className="mr-1 h-3 w-3" />
                )}
                Postar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}

const CATEGORY_LABEL: Record<GroupCategory, string> = {
  suporte: "Suporte",
  interno: "Interno",
  vendas: "Vendas",
  gestores: "Gestores",
  externo: "Externo",
};

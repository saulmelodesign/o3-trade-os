import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { listGroups, syncGroupsFromZapi, type GroupRow } from "@/lib/whatsapp-groups.functions";
import {
  listBroadcasts, scheduleBroadcast, cancelBroadcast, runDueBroadcasts, type BroadcastRow,
} from "@/lib/broadcasts.functions";
import { suggestFromIdea } from "@/lib/group-ai.functions";
import {
  Users, MessageSquare, Download, Loader2, UsersRound, Send,
  CalendarClock, X, Play, CalendarRange, List, ChevronRight, Sparkles,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/grupos/")({
  head: () => ({
    meta: [
      { title: "Gestão de Comunidade — Marketing Hub" },
      { name: "description", content: "Painel completo para gestores de comunidade: grupos, agenda de posts e calendário." },
    ],
  }),
  component: GroupsPage,
});

function sentimentClass(s: string) {
  if (s === "Positivo") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (s === "Negativo") return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
  return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function statusVariant(s: string) {
  if (s === "sent") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (s === "failed") return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
  if (s === "partial") return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  if (s === "sending") return "bg-blue-500/15 text-blue-700 dark:text-blue-400";
  if (s === "cancelled") return "bg-zinc-500/15 text-zinc-700 dark:text-zinc-400";
  return "bg-primary/15 text-primary";
}

function GroupsPage() {
  const listFn = useServerFn(listGroups);
  const syncFn = useServerFn(syncGroupsFromZapi);
  const listBroadcastsFn = useServerFn(listBroadcasts);
  const scheduleFn = useServerFn(scheduleBroadcast);
  const cancelFn = useServerFn(cancelBroadcast);
  const runDueFn = useServerFn(runDueBroadcasts);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const q = useQuery({
    queryKey: ["wa", "groups"],
    queryFn: () => listFn(),
    refetchInterval: 30_000,
  });
  const bq = useQuery({
    queryKey: ["wa", "broadcasts"],
    queryFn: () => listBroadcastsFn(),
    refetchInterval: 45_000,
  });

  const [syncing, setSyncing] = useState(false);
  const groups = q.data ?? [];
  const broadcasts = bq.data ?? [];

  // Broadcast dialog state
  const [bOpen, setBOpen] = useState(false);
  const [bTargets, setBTargets] = useState<Record<string, boolean>>({});
  const [bBody, setBBody] = useState("");
  const [bMediaUrl, setBMediaUrl] = useState("");
  const [bMediaType, setBMediaType] = useState<"none" | "image" | "document">("none");
  const [bMediaFilename, setBMediaFilename] = useState("");
  const [bScheduleType, setBScheduleType] = useState<"now" | "later">("now");
  const [bScheduledAt, setBScheduledAt] = useState("");
  const [bSubmitting, setBSubmitting] = useState(false);
  const [ideaText, setIdeaText] = useState("");
  const [ideaBusy, setIdeaBusy] = useState(false);
  const suggestIdeaFn = useServerFn(suggestFromIdea);

  async function handleGenerateFromIdea() {
    if (ideaText.trim().length < 3) return toast.error("Descreva a ideia");
    const selectedIds = Object.entries(bTargets).filter(([, v]) => v).map(([k]) => k);
    const contextGroupId = selectedIds[0] ?? groups[0]?.group_id;
    if (!contextGroupId) return toast.error("Nenhum grupo disponível");
    setIdeaBusy(true);
    try {
      const r = await suggestIdeaFn({ data: { groupId: contextGroupId, idea: ideaText.trim() } });
      if (!r.ok) throw new Error(r.error);
      setBBody(`${r.title}\n\n${r.body}`);
      setIdeaText("");
      toast.success("Mensagem gerada — revise antes de enviar");
    } catch (e) {
      toast.error("Falha ao gerar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setIdeaBusy(false);
    }
  }

  const [bView, setBView] = useState<"calendar" | "list">("calendar");
  const [calDate, setCalDate] = useState<Date | undefined>(new Date());

  const selectedTargetCount = useMemo(() => Object.values(bTargets).filter(Boolean).length, [bTargets]);

  const broadcastsByDay = useMemo(() => {
    const m = new Map<string, BroadcastRow[]>();
    for (const b of broadcasts) {
      const k = new Date(b.scheduled_at).toDateString();
      const arr = m.get(k) ?? [];
      arr.push(b);
      m.set(k, arr);
    }
    return m;
  }, [broadcasts]);
  const daysWithBroadcasts = useMemo(() => Array.from(broadcastsByDay.keys()).map((d) => new Date(d)), [broadcastsByDay]);
  const broadcastsOnSelectedDay = calDate ? (broadcastsByDay.get(calDate.toDateString()) ?? []) : [];

  async function sync() {
    setSyncing(true);
    try {
      const r = await syncFn();
      if (r.groups === 0) toast.warning("Nenhum grupo encontrado para o número conectado");
      else toast.success(`${r.groups} grupos sincronizados — ${r.aliases} nomes aprendidos`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["wa", "groups"], refetchType: "active" }),
        qc.invalidateQueries({ queryKey: ["wa", "conversations"], refetchType: "active" }),
        qc.invalidateQueries({ queryKey: ["wa"], refetchType: "active" }),
      ]);
    } catch (e) {
      toast.error("Falha ao sincronizar grupos", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSyncing(false);
    }
  }

  async function handleSchedule() {
    const targetGroupIds = Object.entries(bTargets).filter(([, v]) => v).map(([k]) => k);
    if (targetGroupIds.length === 0) return toast.error("Selecione ao menos um grupo");
    if (!bBody.trim() && bMediaType === "none") return toast.error("Adicione texto ou mídia");
    if (bMediaType !== "none" && !bMediaUrl.trim()) return toast.error("Informe a URL da mídia");
    if (bScheduleType === "later" && !bScheduledAt) return toast.error("Defina data/hora");

    setBSubmitting(true);
    try {
      const scheduledAt = bScheduleType === "later" ? new Date(bScheduledAt).toISOString() : new Date().toISOString();
      await scheduleFn({
        data: {
          targetGroupIds,
          body: bBody,
          mediaUrl: bMediaType !== "none" ? bMediaUrl : null,
          mediaType: bMediaType !== "none" ? bMediaType : null,
          mediaFilename: bMediaType === "document" ? bMediaFilename || "arquivo.pdf" : null,
          scheduledAt,
        },
      });
      toast.success(bScheduleType === "now" ? "Disparo enfileirado (envio em alguns segundos)" : "Disparo agendado");
      if (bScheduleType === "now") setTimeout(() => { void runDueFn(); }, 500);
      setBOpen(false);
      setBTargets({}); setBBody(""); setBMediaUrl(""); setBMediaType("none"); setBMediaFilename(""); setBScheduleType("now"); setBScheduledAt("");
      await qc.invalidateQueries({ queryKey: ["wa", "broadcasts"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBSubmitting(false);
    }
  }

  async function handleCancel(id: string) {
    try {
      await cancelFn({ data: { id } });
      toast.success("Disparo cancelado");
      await qc.invalidateQueries({ queryKey: ["wa", "broadcasts"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  async function handleRunNow() {
    try {
      const r = await runDueFn();
      toast.success(`Runner executado — ${r.ran} disparos processados, ${r.sent} envios concluídos`);
      await qc.invalidateQueries({ queryKey: ["wa", "broadcasts"] });
    } catch (e) {
      toast.error("Falha no runner", { description: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <>
      <AppHeader title="Gestão de Comunidade" subtitle="Marketing Hub — clique em um grupo para abrir o painel completo" />
      <div className="space-y-6 p-6">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {q.isLoading ? "Carregando…" : `${groups.length} grupos monitorados`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Dialog open={bOpen} onOpenChange={setBOpen}>
              <DialogTrigger asChild>
                <Button variant="default" disabled={groups.length === 0}>
                  <Send className="mr-2 h-4 w-4" /> Novo disparo
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Novo disparo para grupos</DialogTitle>
                  <DialogDescription>
                    Selecione grupos, escreva a mensagem, anexe mídia (URL pública) e escolha quando enviar.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Grupos ({selectedTargetCount} selecionados)</Label>
                    <ScrollArea className="h-64 rounded-md border p-2">
                      <div className="space-y-1">
                        {groups.map((g) => (
                          <label key={g.group_id} className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm hover:bg-muted">
                            <Checkbox
                              checked={Boolean(bTargets[g.group_id])}
                              onCheckedChange={(v) => setBTargets((p) => ({ ...p, [g.group_id]: v === true }))}
                            />
                            <span className="truncate">{g.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground">{g.members}</span>
                          </label>
                        ))}
                      </div>
                    </ScrollArea>
                    <div className="flex gap-2 text-xs">
                      <button className="text-primary hover:underline" onClick={() => setBTargets(Object.fromEntries(groups.map((g) => [g.group_id, true])))}>Selecionar todos</button>
                      <button className="text-muted-foreground hover:underline" onClick={() => setBTargets({})}>Limpar</button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1.5 rounded-md border border-dashed border-primary/40 bg-primary/5 p-2">
                      <Label className="flex items-center gap-1 text-xs"><Sparkles className="h-3 w-3 text-primary" /> Gerar a partir de uma ideia</Label>
                      <Textarea
                        value={ideaText}
                        onChange={(e) => setIdeaText(e.target.value)}
                        placeholder="Ex.: lembrar da live de amanhã 19h com convidado X"
                        className="min-h-[60px] text-sm"
                        disabled={ideaBusy}
                      />
                      <Button type="button" size="sm" variant="secondary" onClick={handleGenerateFromIdea} disabled={ideaBusy || ideaText.trim().length < 3}>
                        {ideaBusy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />}
                        Gerar mensagem
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="bb">Mensagem</Label>
                      <Textarea id="bb" value={bBody} onChange={(e) => setBBody(e.target.value)} placeholder="Escreva o texto..." className="min-h-[120px]" />
                    </div>

                    <div className="space-y-1.5">
                      <Label>Mídia (opcional)</Label>
                      <Select value={bMediaType} onValueChange={(v) => setBMediaType(v as typeof bMediaType)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Nenhuma (só texto)</SelectItem>
                          <SelectItem value="image">Imagem (URL)</SelectItem>
                          <SelectItem value="document">Documento (URL)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {bMediaType !== "none" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="bmu">URL pública</Label>
                        <Input id="bmu" value={bMediaUrl} onChange={(e) => setBMediaUrl(e.target.value)} placeholder="https://..." />
                      </div>
                    )}
                    {bMediaType === "document" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="bmf">Nome do arquivo</Label>
                        <Input id="bmf" value={bMediaFilename} onChange={(e) => setBMediaFilename(e.target.value)} placeholder="proposta.pdf" />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label>Quando enviar</Label>
                      <Select value={bScheduleType} onValueChange={(v) => setBScheduleType(v as typeof bScheduleType)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="now">Enviar agora</SelectItem>
                          <SelectItem value="later">Agendar</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {bScheduleType === "later" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="bsa">Data e hora</Label>
                        <Input id="bsa" type="datetime-local" value={bScheduledAt} onChange={(e) => setBScheduledAt(e.target.value)} />
                      </div>
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setBOpen(false)} disabled={bSubmitting}>Cancelar</Button>
                  <Button onClick={handleSchedule} disabled={bSubmitting}>
                    {bSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    {bScheduleType === "now" ? "Enviar agora" : "Agendar"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button variant="outline" onClick={handleRunNow} title="Executar runner de disparos manualmente">
              <Play className="mr-2 h-4 w-4" /> Rodar agora
            </Button>
            <Button onClick={sync} disabled={syncing}>
              {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Sincronizar grupos
            </Button>
          </div>
        </div>

        {q.isLoading && <Skeleton className="h-40 w-full" />}

        {!q.isLoading && groups.length === 0 && (
          <Card>
            <CardContent className="p-10 text-center text-sm text-muted-foreground">
              <UsersRound className="mx-auto mb-3 h-10 w-10" />
              Nenhum grupo importado ainda. Clique em <strong>Sincronizar grupos</strong>.
            </CardContent>
          </Card>
        )}

        {groups.length > 0 && (
          <section className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {groups.map((g) => (
              <button
                key={g.group_id}
                onClick={() => navigate({ to: "/grupos/$groupId", params: { groupId: g.group_id } })}
                className="text-left"
              >
                <Card className="h-full transition hover:border-primary hover:shadow-sm">
                  <CardContent className="flex items-center gap-3 p-3">
                    {g.picture_url ? (
                      <img src={g.picture_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
                        {g.name.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{g.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-0.5"><Users className="h-3 w-3" />{g.members}</span>
                        <span className="flex items-center gap-0.5"><MessageSquare className="h-3 w-3" />{g.messages7d}</span>
                        <Badge variant="outline" className={cn("h-4 px-1 text-[9px]", sentimentClass(g.sentiment))}>
                          {g.sentiment}
                        </Badge>
                        <Badge variant="outline" className="h-4 px-1 text-[9px]">
                          {g.health_score}
                        </Badge>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </CardContent>
                </Card>
              </button>
            ))}
          </section>
        )}

        {/* Broadcasts — calendar default */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" /> Agenda de Posts
            </CardTitle>
            <Tabs value={bView} onValueChange={(v) => setBView(v as typeof bView)}>
              <TabsList className="h-8">
                <TabsTrigger value="calendar" className="h-7 text-xs"><CalendarRange className="mr-1 h-3 w-3" />Calendário</TabsTrigger>
                <TabsTrigger value="list" className="h-7 text-xs"><List className="mr-1 h-3 w-3" />Lista</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {bq.isLoading && <Skeleton className="h-20 w-full" />}
            {!bq.isLoading && broadcasts.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum disparo ainda. Clique em <strong>Novo disparo</strong> acima.</p>
            )}

            {bView === "calendar" && broadcasts.length > 0 && (
              <div className="grid gap-6 md:grid-cols-[auto_1fr]">
                <Calendar
                  mode="single"
                  selected={calDate}
                  onSelect={setCalDate}
                  modifiers={{ hasPost: daysWithBroadcasts }}
                  modifiersClassNames={{ hasPost: "bg-primary/15 font-semibold text-primary" }}
                  className="rounded-md border pointer-events-auto"
                />
                <div className="min-w-0 space-y-2">
                  <div className="text-sm font-medium">
                    {calDate ? calDate.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) : "Selecione um dia"}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {broadcastsOnSelectedDay.length} post(s)
                    </span>
                  </div>
                  {broadcastsOnSelectedDay.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum post agendado nesta data.</p>
                  ) : (
                    broadcastsOnSelectedDay
                      .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))
                      .map((b) => <BroadcastItem key={b.id} b={b} groups={groups} onCancel={handleCancel} />)
                  )}
                </div>
              </div>
            )}

            {bView === "list" && (
              <div className="space-y-2">
                {broadcasts.map((b) => <BroadcastItem key={b.id} b={b} groups={groups} onCancel={handleCancel} />)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function BroadcastItem({ b, groups, onCancel }: { b: BroadcastRow; groups: GroupRow[]; onCancel: (id: string) => void }) {
  const names = b.target_group_ids.map((id) => groups.find((g) => g.group_id === id)?.name ?? id).slice(0, 3);
  const extra = b.target_group_ids.length - names.length;
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-md border p-3 text-sm">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={statusVariant(b.status)}>{b.status}</Badge>
          <span className="text-xs text-muted-foreground">{fmtDateTime(b.scheduled_at)}</span>
          {b.media_type && <Badge variant="outline" className="text-[10px]">{b.media_type}</Badge>}
        </div>
        <p className="mt-1 line-clamp-2">{b.body}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          → {names.join(", ")}{extra > 0 ? ` +${extra}` : ""} · {b.sent_count}/{b.total_count} enviados
        </p>
        {b.last_error && <p className="mt-1 text-xs text-rose-600">{b.last_error}</p>}
      </div>
      {b.status === "scheduled" && (
        <Button size="sm" variant="ghost" onClick={() => onCancel(b.id)}>
          <X className="mr-1 h-3 w-3" /> Cancelar
        </Button>
      )}
    </div>
  );
}

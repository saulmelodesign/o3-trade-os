import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageComposer } from "@/components/message-composer";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Send,
  Bot,
  Sparkles,
  Loader2,
  ShieldCheck,
  Clock,
  TrendingUp,
  MessageCircle,
  UserPlus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  listSdrLeads,
  getSdrLeadDetail,
  suggestSdrMessage,
  enqueueSdrBroadcast,
  getSdrStats,
  createSdrLead,
  deleteSdrLead,
  SDR_DAY_LABELS,
  SDR_DEFAULTS,
} from "@/lib/sdr-broadcasts.functions";
import { setAutopilot } from "@/lib/sdr-actions.functions";
import { listBroadcasts, runDueBroadcasts } from "@/lib/broadcasts.functions";

export const Route = createFileRoute("/_app/sdr")({
  head: () => ({
    meta: [
      { title: "SDR — Disparos em massa" },
      {
        name: "description",
        content:
          "Ferramenta de SDR automático para WhatsApp com anti-spam, sinais do contato e sugestão de IA.",
      },
    ],
  }),
  component: SdrPage,
});

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
function fmtRelative(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  if (days === 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 30) return `${days}d atrás`;
  return d.toLocaleDateString("pt-BR");
}

function SdrPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSdrLeads);
  const detailFn = useServerFn(getSdrLeadDetail);
  const suggestFn = useServerFn(suggestSdrMessage);
  const enqueueFn = useServerFn(enqueueSdrBroadcast);
  const statsFn = useServerFn(getSdrStats);
  const setAutoFn = useServerFn(setAutopilot);
  const createLeadFn = useServerFn(createSdrLead);
  const deleteLeadFn = useServerFn(deleteSdrLead);
  const historyFn = useServerFn(listBroadcasts);
  const runNowFn = useServerFn(runDueBroadcasts);
  const historyQ = useQuery({
    queryKey: ["sdr-history"],
    queryFn: () => historyFn(),
    refetchInterval: 15_000,
  });
  const history = (historyQ.data ?? []).filter((b) =>
    b.target_group_ids.every((t) => !t.includes("-") && !t.includes("@g.us")),
  );

  const [leadOpen, setLeadOpen] = useState(false);
  const [leadPhone, setLeadPhone] = useState("");
  const [leadName, setLeadName] = useState("");
  const [leadSource, setLeadSource] = useState("");
  const [leadNotes, setLeadNotes] = useState("");
  const [leadTags, setLeadTags] = useState("");
  const [leadBusy, setLeadBusy] = useState(false);

  async function submitLead() {
    const phone = leadPhone.replace(/\D/g, "");
    if (phone.length < 8) return toast.error("Telefone inválido");
    setLeadBusy(true);
    try {
      await createLeadFn({
        data: {
          phone,
          name: leadName.trim() || undefined,
          source: leadSource.trim() || undefined,
          notes: leadNotes.trim() || undefined,
          tags: leadTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      });
      toast.success("Lead cadastrado");
      setLeadOpen(false);
      setLeadPhone("");
      setLeadName("");
      setLeadSource("");
      setLeadNotes("");
      setLeadTags("");
      qc.invalidateQueries({ queryKey: ["sdr-leads"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setLeadBusy(false);
    }
  }

  const [search, setSearch] = useState("");
  const [sentiment, setSentiment] = useState<"any" | "Positivo" | "Neutro" | "Negativo">("any");
  const [minDaysSinceLast, setMinDays] = useState<number>(2);
  const [minMessages, setMinMessages] = useState<number>(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drawer, setDrawer] = useState<string | null>(null);
  const [message, setMessage] = useState("Olá {nome}, tudo bem? ");
  const [objective, setObjective] = useState("");
  const [suggestBusy, setSuggestBusy] = useState(false);
  const [enqueueBusy, setEnqueueBusy] = useState(false);

  const leadsQ = useQuery({
    queryKey: ["sdr-leads", search, sentiment, minDaysSinceLast, minMessages],
    queryFn: () => listFn({ data: { search, sentiment, minDaysSinceLast, minMessages } }),
    staleTime: 30_000,
  });
  const statsQ = useQuery({ queryKey: ["sdr-stats"], queryFn: () => statsFn(), staleTime: 30_000 });
  const detailQ = useQuery({
    queryKey: ["sdr-lead-detail", drawer],
    queryFn: () => detailFn({ data: { phone: drawer! } }),
    enabled: !!drawer,
    staleTime: 30_000,
  });

  const leads = leadsQ.data ?? [];
  const selectedArr = useMemo(() => leads.filter((l) => selected.has(l.phone)), [leads, selected]);

  function toggle(phone: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(phone)) next.delete(phone);
      else next.add(phone);
      return next;
    });
  }
  function toggleAll() {
    if (selected.size === leads.length) setSelected(new Set());
    else setSelected(new Set(leads.map((l) => l.phone)));
  }

  async function generateSuggestion() {
    if (!objective.trim()) {
      toast.error("Descreva o objetivo da abordagem");
      return;
    }
    if (selectedArr.length === 0) {
      toast.error("Selecione ao menos 1 contato para gerar contexto");
      return;
    }
    setSuggestBusy(true);
    try {
      const r = await suggestFn({ data: { phone: selectedArr[0].phone, objective } });
      if ("message" in r && r.ok) setMessage(r.message);
      else if ("error" in r) toast.error("IA indisponível", { description: r.error });
    } finally {
      setSuggestBusy(false);
    }
  }

  const autoMut = useMutation({
    mutationFn: (input: { phone: string; enabled: boolean }) =>
      setAutoFn({ data: { chatId: input.phone, phone: input.phone, enabled: input.enabled } }),
    onSuccess: () => {
      toast.success("Piloto atualizado");
      qc.invalidateQueries({ queryKey: ["sdr-lead-detail"] });
      qc.invalidateQueries({ queryKey: ["sdr-leads"] });
    },
  });

  async function enqueue(body: string) {
    if (!/\{nome\}/i.test(body)) {
      toast.error("A mensagem precisa conter {nome} para personalizar (anti-spam)");
      return;
    }
    if (selectedArr.length === 0) {
      toast.error("Selecione contatos");
      return;
    }
    setEnqueueBusy(true);
    try {
      const r = await enqueueFn({
        data: { phones: selectedArr.map((l) => l.phone), body },
      });
      const labels: Record<string, string> = {
        replied: "conversou com você nas últimas 24h",
        recent_broadcast: "já recebeu disparo nos últimos 7 dias",
        invalid: "telefone inválido",
      };
      const why = Object.entries(r.reasons).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${labels[k] ?? k}`).join(" · ");
      if (r.enqueued === 0) toast.error("Nenhuma mensagem enviada", { description: why || "Todos foram pulados." });
      else toast.success(`${r.enqueued} enviada(s)${r.skipped ? ` · ${r.skipped} pulada(s)` : ""}`, { description: why || undefined });
      setSelected(new Set());
      // Dispara já o que estiver vencido, sem esperar o agendador.
      try {
        await runNowFn();
      } catch {
        // o agendador tenta de novo
      }
      qc.invalidateQueries({ queryKey: ["sdr-stats"] });
      qc.invalidateQueries({ queryKey: ["sdr-history"] });
    } catch (e) {
      toast.error("Falha", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnqueueBusy(false);
    }
  }

  const detail = detailQ.data;

  return (
    <>
      <AppHeader
        title="SDR — Disparos em massa"
        subtitle="Automação com anti-spam, sinais do contato e IA"
      />
      <main className="flex-1 space-y-4 p-4 md:p-6">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Contatos elegíveis</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{leads.length}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Selecionados</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold text-primary">
              {selected.size}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Fila pendente</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {statsQ.data?.pending ?? 0}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Enviados 7d</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold text-emerald-600">
              {statsQ.data?.sent7d ?? 0}
            </CardContent>
          </Card>
        </div>

        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="flex items-start gap-3 py-4 text-sm text-emerald-900 dark:text-emerald-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Proteção anti-spam ativa</p>
              <p className="text-xs">
                Janela {SDR_DEFAULTS.windowStartHour}h–{SDR_DEFAULTS.windowEndHour}h · delay{" "}
                {SDR_DEFAULTS.minDelaySec}-{SDR_DEFAULTS.maxDelaySec}s entre envios · pula quem
                respondeu nas últimas {SDR_DEFAULTS.skipIfRepliedHours}h ou recebeu disparo nos
                últimos {SDR_DEFAULTS.skipIfBroadcastedDays}d · personalização com {"{nome}"}{" "}
                obrigatória.
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">Leads</CardTitle>
                <Button size="sm" variant="outline" onClick={() => setLeadOpen(true)}>
                  <UserPlus className="mr-1 h-3 w-3" /> Cadastrar lead
                </Button>
              </div>
              <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                <div className="relative md:w-64">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nome ou telefone"
                    className="pl-7 h-8"
                  />
                </div>
                <Select
                  value={sentiment}
                  onValueChange={(v) => setSentiment(v as typeof sentiment)}
                >
                  <SelectTrigger className="h-8 w-[130px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Todos sentimentos</SelectItem>
                    <SelectItem value="Positivo">Positivo</SelectItem>
                    <SelectItem value="Neutro">Neutro</SelectItem>
                    <SelectItem value="Negativo">Negativo</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground whitespace-nowrap">
                    Última msg ≥
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={365}
                    value={minDaysSinceLast}
                    onChange={(e) => setMinDays(Number(e.target.value) || 0)}
                    className="h-8 w-14 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">d</span>
                </div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground whitespace-nowrap">
                    Min msgs
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={1000}
                    value={minMessages}
                    onChange={(e) => setMinMessages(Number(e.target.value) || 0)}
                    className="h-8 w-14 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border max-h-[65vh] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8">
                        <input
                          type="checkbox"
                          checked={selected.size > 0 && selected.size === leads.length}
                          onChange={toggleAll}
                          aria-label="Selecionar todos"
                        />
                      </TableHead>
                      <TableHead>Contato</TableHead>
                      <TableHead>Sinais</TableHead>
                      <TableHead>Última msg</TableHead>
                      <TableHead>Piloto</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leadsQ.isLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell colSpan={5}>
                            <Skeleton className="h-8 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : leads.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-sm text-muted-foreground"
                        >
                          Nenhum lead com esses filtros.
                        </TableCell>
                      </TableRow>
                    ) : (
                      leads.map((l) => (
                        <TableRow
                          key={l.phone}
                          className="cursor-pointer"
                          onClick={() => setDrawer(l.phone)}
                        >
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selected.has(l.phone)}
                              onChange={() => toggle(l.phone)}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Avatar className="h-7 w-7">
                                {l.avatar_url && <AvatarImage src={l.avatar_url} alt={l.name} />}
                                <AvatarFallback className="text-[10px]">
                                  {initials(l.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-medium text-sm">{l.name}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  +{l.phone} · {l.messages_count} msgs
                                </div>
                              </div>
                              {l.origin === "manual" && (
                                <button
                                  type="button"
                                  title="Excluir lead"
                                  className="ml-auto rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (!confirm(`Excluir o lead ${l.name}?`)) return;
                                    try {
                                      await deleteLeadFn({ data: { phone: l.phone } });
                                      toast.success("Lead excluído");
                                      qc.invalidateQueries({ queryKey: ["sdr-leads"] });
                                    } catch (err) {
                                      toast.error("Falha ao excluir", { description: err instanceof Error ? err.message : String(err) });
                                    }
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {l.sentiment && (
                                <Badge
                                  variant={
                                    l.sentiment === "Positivo"
                                      ? "default"
                                      : l.sentiment === "Negativo"
                                        ? "destructive"
                                        : "secondary"
                                  }
                                  className="text-[10px]"
                                >
                                  {l.sentiment}
                                </Badge>
                              )}
                              {l.best_hour != null && (
                                <Badge variant="outline" className="text-[10px]">
                                  <Clock className="mr-0.5 h-2.5 w-2.5" />
                                  {l.best_hour}h
                                </Badge>
                              )}
                              {l.best_weekday != null && (
                                <Badge variant="outline" className="text-[10px]">
                                  <TrendingUp className="mr-0.5 h-2.5 w-2.5" />
                                  {SDR_DAY_LABELS[l.best_weekday]}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {fmtRelative(l.last_interaction_at)}
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Switch
                              checked={l.autopilot_on}
                              onCheckedChange={(v) =>
                                autoMut.mutate({ phone: l.phone, enabled: v })
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Send className="h-4 w-4" /> Mensagem em massa
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Objetivo da abordagem (para IA)</Label>
                  <Input
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    placeholder="Ex.: reativar contatos que pararam de responder há 15 dias"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Mensagem (use {"{nome}"} para personalizar)</Label>
                  <MessageComposer
                    value={message}
                    onValueChange={setMessage}
                    placeholder="Escreva a mensagem do disparo, use {nome}…"
                    onSubmit={(payload) => enqueue(payload.text)}
                    onRequestSuggestions={generateSuggestion}
                    suggestionsBusy={suggestBusy}
                    busy={enqueueBusy}
                    sendLabel="Enfileirar disparo"
                    helper={`${selectedArr.length} contato(s) selecionado(s)`}
                  />
                </div>
                <div className="rounded-md border bg-muted/40 p-2 text-[11px] text-muted-foreground">
                  <p>
                    <strong>{selectedArr.length}</strong> contatos selecionados · limite{" "}
                    {SDR_DEFAULTS.maxPerDay}/dia · janela {SDR_DEFAULTS.windowStartHour}h-
                    {SDR_DEFAULTS.windowEndHour}h.
                  </p>
                  <p>
                    Contatos que responderam nas últimas {SDR_DEFAULTS.skipIfRepliedHours}h ou
                    receberam disparo em {SDR_DEFAULTS.skipIfBroadcastedDays}d são pulados
                    automaticamente.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Bot className="h-4 w-4" /> Integração HubSpot
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <p>
                  Em breve: quando o lead responder positivamente, o SDR automático criará um{" "}
                  <strong>negócio no HubSpot</strong> automaticamente com os dados coletados na
                  conversa.
                </p>
                <p>Aguardando conexão do conector HubSpot na próxima iteração.</p>
              </CardContent>
            </Card>
          </div>
        </div>

        <Sheet
          open={!!drawer}
          onOpenChange={(o) => {
            if (!o) setDrawer(null);
          }}
        >
          <SheetContent className="w-full sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>Sinais do contato</SheetTitle>
            </SheetHeader>
            {!detail && drawer && (
              <div className="mt-4">
                <Skeleton className="h-40 w-full" />
              </div>
            )}
            {detail && drawer && (
              <div className="mt-4 space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10">
                    {detail.alias?.avatar_url && <AvatarImage src={detail.alias.avatar_url} />}
                    <AvatarFallback>{initials(detail.alias?.alias ?? "?")}</AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-medium">{detail.alias?.alias ?? `+${drawer}`}</div>
                    <div className="text-xs text-muted-foreground">+{drawer}</div>
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    <Label className="text-xs">Piloto</Label>
                    <Switch
                      checked={detail.autopilot_on}
                      onCheckedChange={(v) => autoMut.mutate({ phone: drawer!, enabled: v })}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-medium">
                    <MessageCircle className="h-3.5 w-3.5" /> Histórico recente
                  </div>
                  <div className="max-h-[55vh] space-y-2 overflow-auto rounded-md border bg-muted/20 p-2">
                    {detail.messages.length === 0 && (
                      <p className="text-xs text-muted-foreground">Sem histórico.</p>
                    )}
                    {detail.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-md p-2 text-xs ${m.direction === "out" ? "bg-emerald-500/10 ml-6" : "bg-card mr-6"}`}
                      >
                        <div className="mb-0.5 text-[10px] font-semibold text-muted-foreground">
                          {m.direction === "out" ? "SDR" : (m.sender_name ?? "Lead")} ·{" "}
                          {new Date(m.sent_at).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </div>
                        <p className="whitespace-pre-line">
                          {m.body ?? `(${m.message_type ?? "mídia"})`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>

        <Dialog open={leadOpen} onOpenChange={setLeadOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cadastrar lead</DialogTitle>
              <DialogDescription>
                Adicione manualmente um contato para prospecção. Ele aparece na lista mesmo sem
                histórico prévio no WhatsApp.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1">
                <Label className="text-xs">Telefone (com DDI e DDD)</Label>
                <Input
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="Ex.: 5511998616880"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs">Nome</Label>
                <Input
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Nome do lead"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs">Origem</Label>
                <Input
                  value={leadSource}
                  onChange={(e) => setLeadSource(e.target.value)}
                  placeholder="LinkedIn, indicação, evento…"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs">Tags (separadas por vírgula)</Label>
                <Input
                  value={leadTags}
                  onChange={(e) => setLeadTags(e.target.value)}
                  placeholder="fintech, quente, evento-x"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs">Notas</Label>
                <Textarea
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Contexto do contato"
                  className="min-h-[80px] text-xs"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setLeadOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={submitLead} disabled={leadBusy}>
                {leadBusy ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <UserPlus className="mr-1 h-3 w-3" />
                )}
                Salvar lead
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4" /> Histórico de disparos
            </CardTitle>
            <Button size="sm" variant="outline" onClick={async () => { await runNowFn(); qc.invalidateQueries({ queryKey: ["sdr-history"] }); }}>
              <Send className="mr-1 h-3 w-3" /> Enviar pendentes agora
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Contato</TableHead>
                  <TableHead>Mensagem</TableHead>
                  <TableHead>Agendado</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-sm text-muted-foreground">
                      Nenhum disparo ainda.
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="tabular-nums text-sm">+{b.target_group_ids.join(", +")}</TableCell>
                      <TableCell className="max-w-[360px] truncate text-sm">{b.body}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(b.scheduled_at).toLocaleString("pt-BR")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={b.status === "sent" ? "default" : b.status === "failed" ? "destructive" : "outline"}>
                          {({ sent: "Enviado", failed: "Falhou", scheduled: "Na fila", sending: "Enviando", partial: "Parcial", cancelled: "Cancelado" } as Record<string, string>)[b.status] ?? b.status}
                        </Badge>
                        {b.last_error && <div className="mt-1 max-w-[220px] truncate text-[10px] text-destructive">{b.last_error}</div>}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </>
  );
}

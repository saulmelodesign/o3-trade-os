import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendWhatsappText, getWhatsappStatus } from "@/lib/whatsapp.functions";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { alerts, playbooks, whatsappInsights } from "@/data/mock";
import { useEffect, useState } from "react";
import {
  Flame,
  Sparkles,
  MessageCircle,
  RefreshCw,
  TrendingUp,
  Eye,
  Calculator,
  Mail,
  FileSignature,
  CalendarDays,
  Clock,
  Timer,
  Smile,
  Zap,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/follow-up")({
  head: () => ({
    meta: [
      { title: "Follow-up & IA — Azify" },
      { name: "description", content: "Sugestões contextualizadas de follow-up com IA, baseadas em comportamento do cliente." },
    ],
  }),
  component: FollowUpPage,
});

const draftFor = (name: string, company: string) =>
  `Oi ${name.split(" ")[0]}, tudo bem?

Vi que você revisitou nossa proposta algumas vezes nas últimas horas — quero garantir que o material está claro e responder qualquer dúvida que tenha surgido sobre tarifas ou onboarding.

Posso reservar 20 min ainda hoje para alinhar próximos passos com o time da ${company}?

Ana — Azify`;

function FollowUpPage() {
  const [selected, setSelected] = useState(alerts[0]);
  const [draft, setDraft] = useState(draftFor(selected.clientName, selected.company));
  const [phone, setPhone] = useState(alerts[0].phone);
  const [regenerating, setRegenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [waStatus, setWaStatus] = useState<"checking" | "connected" | "disconnected">("checking");
  const [waStatusDetail, setWaStatusDetail] = useState<string>("Verificando…");
  const [syncing, setSyncing] = useState(false);
  const sendText = useServerFn(sendWhatsappText);
  const checkStatus = useServerFn(getWhatsappStatus);

  const syncStatus = async (showToast = false) => {
    setSyncing(true);
    try {
      const r = await checkStatus();
      if (r.connected) {
        setWaStatus("connected");
        setWaStatusDetail("Instância conectada");
        if (showToast) toast.success("WhatsApp conectado via Z-API");
      } else {
        setWaStatus("disconnected");
        setWaStatusDetail(`Status ${r.status}: ${String(r.body).slice(0, 120)}`);
        if (showToast) toast.error(`Sem conexão (HTTP ${r.status})`);
      }
    } catch (err) {
      setWaStatus("disconnected");
      setWaStatusDetail(String(err).slice(0, 140));
      if (showToast) toast.error("Falha ao consultar Z-API");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    void syncStatus(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelect = (a: typeof alerts[number]) => {
    setSelected(a);
    setDraft(draftFor(a.clientName, a.company));
    setPhone(a.phone);
  };

  const regenerate = () => {
    setRegenerating(true);
    setTimeout(() => {
      setDraft(draftFor(selected.clientName, selected.company) + "\n\n(Variação gerada pela IA)");
      setRegenerating(false);
      toast.success("Nova sugestão gerada");
    }, 900);
  };

  const handleSend = async () => {
    if (!phone.replace(/\D/g, "")) {
      toast.error("Informe o telefone (com DDI e DDD)");
      return;
    }
    setSending(true);
    try {
      const result = await sendText({ data: { phone, message: draft, delayMessage: 2 } });
      if (result.ok) {
        toast.success(`Mensagem enviada via Z-API para ${phone}`);
      } else {
        toast.error(`Falha Z-API (${result.status}): ${result.body.slice(0, 140)}`);
      }
    } catch (err) {
      toast.error(`Erro ao enviar: ${String(err).slice(0, 140)}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <AppHeader title="Follow-up & IA" subtitle="Sugestões priorizadas para acelerar o ciclo de venda" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        {/* WhatsApp Insights */}
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-sm font-semibold">Insights de WhatsApp</h2>
              <p className="text-xs text-muted-foreground">
                Dados agregados das conversas do vendedor com seus clientes via Z-API
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  waStatus === "connected" && "border-[#25D366]/40 text-[#1EBE5D]",
                  waStatus === "disconnected" && "border-destructive/40 text-destructive",
                  waStatus === "checking" && "border-border text-muted-foreground",
                )}
                title={waStatusDetail}
              >
                <Zap className="mr-1 h-3 w-3" /> Z-API{" "}
                {waStatus === "connected" ? "Conectado" : waStatus === "checking" ? "Verificando…" : "Desconectado"}
              </Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => syncStatus(true)}
                disabled={syncing}
              >
                <RefreshCw className={cn("mr-2 h-3.5 w-3.5", syncing && "animate-spin")} />
                Sincronizar
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <WaInsight icon={CalendarDays} label="Melhor dia da semana" value={whatsappInsights.bestDay} />
            <WaInsight icon={Clock} label="Melhor horário" value={whatsappInsights.bestHour} />
            <WaInsight icon={Timer} label="Tempo médio de resposta" value={whatsappInsights.avgResponseTime} />
            <SentimentCard sentiment={whatsappInsights.sentiment} score={whatsappInsights.sentimentScore} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-card p-3 text-xs">
            <div className="flex items-center gap-3 text-muted-foreground">
              <span>{whatsappInsights.messagesLast7d} mensagens enviadas (7d)</span>
              <span>•</span>
              <span>{Math.round(whatsappInsights.responseRate * 100)}% taxa de resposta</span>
            </div>
            <a
              href="https://docs.w-api.app/start/__intro__"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Documentação Z-API <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Alerts list */}
          <Card className="lg:col-span-5 border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Flame className="h-4 w-4 text-warning" />
                Alertas de follow-up
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-3">
              {alerts.map((a) => {
                const active = a.id === selected.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => handleSelect(a)}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition",
                      active
                        ? "border-primary bg-accent shadow-[var(--shadow-sm)]"
                        : "border-border/60 hover:bg-secondary/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold">{a.clientName}</p>
                          <PriorityDot priority={a.priority} />
                        </div>
                        <p className="text-xs text-muted-foreground">{a.company}</p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-xs">{a.signal}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-foreground/80">{a.reason}</p>
                    <p className="mt-1 text-xs font-medium text-primary">{a.suggestedAction}</p>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Detail panel */}
          <div className="space-y-6 lg:col-span-7">
            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Insights do cliente</CardTitle>
                  <Badge className="bg-primary/15 text-primary border-primary/30">{selected.clientName}</Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <Insight icon={TrendingUp} label="Deal value" value={`R$ ${(selected.dealValue / 1000).toFixed(0)}k`} />
                <Insight icon={Eye} label="Visitas à proposta" value="3 (24h)" />
                <Insight icon={Calculator} label="Calculadora" value="R$ 480k/ano" />
                <Insight icon={Mail} label="Última resposta" value="há 2 dias" />
                <Insight icon={Sparkles} label="Score PQL" value="92" />
                <Insight icon={Flame} label="Sinal" value={selected.signal} />
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Sugestão de mensagem · IA
                  </CardTitle>
                  <Button size="sm" variant="ghost" onClick={regenerate} disabled={regenerating}>
                    <RefreshCw className={cn("mr-2 h-3.5 w-3.5", regenerating && "animate-spin")} />
                    Gerar variação
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  className="min-h-40 resize-none bg-secondary/30"
                />
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <div className="space-y-1">
                    <Label htmlFor="wa-phone" className="text-xs text-muted-foreground">
                      Telefone (com DDI + DDD, apenas números)
                    </Label>
                    <Input
                      id="wa-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="5511999999999"
                      inputMode="numeric"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Envio real via Z-API · instância configurada nos secrets
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" asChild>
                      <Link to="/proposta">
                        <FileSignature className="mr-2 h-4 w-4" /> Gerar proposta
                      </Link>
                    </Button>
                    <Button
                      className="bg-[#25D366] text-white hover:bg-[#1EBE5D]"
                      onClick={handleSend}
                      disabled={sending}
                    >
                      <MessageCircle className="mr-2 h-4 w-4" />
                      {sending ? "Enviando…" : "Enviar WhatsApp"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>


            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Playbooks de objeção</CardTitle>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible>
                  {playbooks.map((p, i) => (
                    <AccordionItem key={i} value={String(i)}>
                      <AccordionTrigger className="text-sm">{p.objection}</AccordionTrigger>
                      <AccordionContent className="text-sm text-muted-foreground">
                        {p.response}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </>
  );
}

function PriorityDot({ priority }: { priority: "alta" | "média" | "baixa" }) {
  const color =
    priority === "alta" ? "bg-destructive"
    : priority === "média" ? "bg-warning"
    : "bg-muted-foreground";
  return <span className={cn("h-2 w-2 rounded-full", color)} title={priority} />;
}

function Insight({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

function WaInsight({
  icon: Icon,
  label,
  value,
}: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <Card className="border-border/60">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon className="h-3.5 w-3.5 text-[#25D366]" />
          {label}
        </div>
        <p className="mt-2 text-lg font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}

function SentimentCard({ sentiment, score }: { sentiment: "Positivo" | "Neutro" | "Negativo"; score: number }) {
  const color =
    sentiment === "Positivo" ? "text-success border-success/40 bg-success/10"
    : sentiment === "Negativo" ? "text-destructive border-destructive/40 bg-destructive/10"
    : "text-muted-foreground border-border bg-secondary";
  return (
    <Card className="border-border/60">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Smile className="h-3.5 w-3.5 text-[#25D366]" />
          Análise de sentimento
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <Badge variant="outline" className={cn("text-sm font-semibold", color)}>{sentiment}</Badge>
          <span className="text-xs text-muted-foreground">{Math.round(score * 100)}% confiança</span>
        </div>
      </CardContent>
    </Card>
  );
}

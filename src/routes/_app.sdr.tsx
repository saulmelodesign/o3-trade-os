import { createFileRoute, Link } from "@tanstack/react-router";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sdrKpis, conversations, topObjections, topFaqs, groups } from "@/data/sdr-mock";
import {
  Users,
  MessageCircle,
  CalendarDays,
  Clock,
  Timer,
  Smile,
  TrendingUp,
  TrendingDown,
  HelpCircle,
  ShieldAlert,
  ArrowRight,
  Sparkles,
} from "lucide-react";

export const Route = createFileRoute("/_app/sdr")({
  head: () => ({
    meta: [
      { title: "SDR Hub — Azify" },
      { name: "description", content: "Painel do SDR Azify com insights de WhatsApp, leads e grupos." },
    ],
  }),
  component: SdrHub,
});

function Kpi({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className="rounded-md bg-primary/10 p-2 text-primary"><Icon className="h-5 w-5" /></div>
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="truncate text-xl font-semibold">{value}</div>
            {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SdrHub() {
  return (
    <>
      <AppHeader title="SDR Hub" subtitle="Visão consolidada do seu pipeline de WhatsApp e leads gerados" />
      <div className="space-y-6 p-6">
        <section className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">
          <Kpi icon={Users} label="Leads gerados (7d)" value={String(sdrKpis.leadsGerados7d)} hint={`${sdrKpis.leadsGerados30d} em 30 dias`} />
          <Kpi icon={MessageCircle} label="Conversas ativas" value={String(sdrKpis.conversasAtivas)} hint={`${Math.round(sdrKpis.taxaResposta * 100)}% taxa de resposta`} />
          <Kpi icon={CalendarDays} label="Melhor dia" value={sdrKpis.bestDay} />
          <Kpi icon={Clock} label="Melhor horário" value={sdrKpis.bestHour} />
          <Kpi icon={Timer} label="Tempo médio resposta" value={sdrKpis.tempoMedioResposta} hint={`Sentimento: ${sdrKpis.sentimentoGeral}`} />
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Conversas recentes</CardTitle>
              <Button asChild size="sm" variant="ghost"><Link to="/sdr-conversas">Abrir <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {conversations.slice(0, 4).map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-md border p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{c.contactName}</span>
                      <span className="text-xs text-muted-foreground">· {c.company}</span>
                      <Badge variant="outline" className="ml-2 text-[10px]">{c.stage}</Badge>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">{c.lastMessage}</p>
                  </div>
                  <div className="ml-3 flex shrink-0 items-center gap-2">
                    <Badge
                      className={
                        c.sentiment === "Positivo"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : c.sentiment === "Negativo"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      }
                      variant="outline"
                    >
                      <Smile className="mr-1 h-3 w-3" /> {c.sentiment}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{c.lastMessageAt}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Top objeções</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {topObjections.slice(0, 5).map((o) => (
                <div key={o.text} className="flex items-center justify-between rounded-md border p-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">{o.text}</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <span className="font-medium">{o.count}</span>
                    {o.trend === "up" ? <TrendingUp className="h-3 w-3 text-rose-500" /> : o.trend === "down" ? <TrendingDown className="h-3 w-3 text-emerald-500" /> : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Perguntas mais frequentes</CardTitle>
              <Button asChild size="sm" variant="ghost"><Link to="/whatsapp-insights">Insights completos <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {topFaqs.slice(0, 4).map((f) => (
                <div key={f.question} className="rounded-md border p-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <HelpCircle className="h-3.5 w-3.5 text-primary" /> {f.question}
                    <Badge variant="outline" className="ml-auto text-[10px]">{f.asked}x</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{f.bestAnswer}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Grupos monitorados</CardTitle>
              <Button asChild size="sm" variant="ghost"><Link to="/grupos">Ver <ArrowRight className="ml-1 h-3 w-3" /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {groups.slice(0, 4).map((g) => (
                <div key={g.id} className="flex items-center justify-between rounded-md border p-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{g.name}</div>
                    <div className="text-xs text-muted-foreground">{g.members} membros · {g.messages7d} msgs/7d</div>
                  </div>
                  <Badge variant="outline" className="ml-2 shrink-0">
                    <Sparkles className="mr-1 h-3 w-3" /> {g.healthScore}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  );
}

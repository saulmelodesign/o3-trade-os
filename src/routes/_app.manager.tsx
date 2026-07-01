import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/components/app-header";
import { KpiCard } from "@/components/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import {
  Snowflake,
  FileSpreadsheet,
  ShieldCheck,
  TrendingUp,
  Users,
  Target,
  DollarSign,
  MessageCircle,
  Clock,
  Smile,
  Headset,
} from "lucide-react";
import { sellers, funnelStages, alerts, auditLog } from "@/data/mock";
import { getInsightsKpis } from "@/lib/whatsapp-insights.functions";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/manager")({
  head: () => ({
    meta: [
      { title: "Painel do Gestor — Azify" },
      { name: "description", content: "Visibilidade gerencial sobre desempenho do time e saúde do pipeline." },
    ],
  }),
  component: ManagerPage,
});

const days = ["Seg", "Ter", "Qua", "Qui", "Sex"];
const hours = ["8h", "10h", "12h", "14h", "16h", "18h"];

function ManagerPage() {
  const [auditOpen, setAuditOpen] = useState(false);
  const insightsFn = useServerFn(getInsightsKpis);
  const insightsQ = useQuery({
    queryKey: ["wa", "insights"],
    queryFn: () => insightsFn(),
    refetchInterval: 60_000,
  });
  const ins = insightsQ.data;
  const totalSent =
    ins ? ins.sentimentMix.Positivo + ins.sentimentMix.Neutro + ins.sentimentMix.Negativo : 0;
  const posPct = ins && totalSent > 0 ? Math.round((ins.sentimentMix.Positivo / totalSent) * 100) : 0;

  return (
    <>
      <AppHeader title="Painel do Gestor" subtitle="Saúde do pipeline, time e operação SDR" />
      <main className="flex-1 space-y-6 p-4 md:p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Receita prevista" value="R$ 8,9M" delta="+18% MoM" trend="up" icon={DollarSign} />
          <KpiCard label="Deals ativos" value="96" delta="+12 esta semana" trend="up" icon={Target} />
          <KpiCard label="Conversão média" value="35,2%" delta="-2,1 p.p." trend="down" icon={TrendingUp} />
          <KpiCard label="Vendedores ativos" value="12" delta="2 abaixo da meta" trend="neutral" icon={Users} />
        </div>

        {/* SDR Insights — dados reais */}
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Headset className="h-4 w-4 text-primary" /> Operação SDR (últimos 7 dias)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Conversas ativas"
                value={ins ? String(ins.activeChats7d) : "—"}
                delta={ins ? `${ins.totalMessages7d} mensagens` : "carregando"}
                trend="neutral"
                icon={MessageCircle}
              />
              <KpiCard
                label="Tempo médio resposta"
                value={ins ? `${ins.avgResponseMin} min` : "—"}
                delta="último 7d"
                trend={ins && ins.avgResponseMin <= 15 ? "up" : "down"}
                icon={Clock}
              />
              <KpiCard
                label="Melhor janela"
                value={ins ? `${ins.bestDay}` : "—"}
                delta={ins ? ins.bestHour : "—"}
                trend="neutral"
                icon={TrendingUp}
              />
              <KpiCard
                label="Sentimento positivo"
                value={ins ? `${posPct}%` : "—"}
                delta={ins ? `${ins.sentimentMix.Positivo}/${totalSent}` : "—"}
                trend={posPct >= 50 ? "up" : posPct >= 30 ? "neutral" : "down"}
                icon={Smile}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button
            className="bg-[image:var(--gradient-primary)] text-primary-foreground hover:opacity-90"
            onClick={() => toast.success("Relatório semanal gerado e enviado")}
          >
            <FileSpreadsheet className="mr-2 h-4 w-4" /> Gerar relatório semanal
          </Button>
          <Button variant="outline" onClick={() => setAuditOpen(true)}>
            <ShieldCheck className="mr-2 h-4 w-4" /> Auditoria de acessos
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Funnel */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-sm">Funil de engajamento</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {funnelStages.map((s) => (
                <div key={s.stage}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">{s.stage}</span>
                    <span className="text-muted-foreground">{s.count} · {s.pct}%</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-[image:var(--gradient-primary)] transition-all"
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Ranking */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-sm">Ranking de vendedores</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {sellers.map((s, idx) => (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="w-5 text-center text-xs font-semibold text-muted-foreground">{idx + 1}</span>
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-accent text-accent-foreground text-xs">{s.initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <p className="text-sm font-medium leading-tight">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.closed}/{s.deals} deals · R$ {(s.revenue / 1_000_000).toFixed(1)}M</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        s.conversion >= 40 && "border-success/40 text-success",
                        s.conversion < 40 && s.conversion >= 30 && "border-warning/40 text-warning-foreground",
                        s.conversion < 30 && "border-destructive/40 text-destructive",
                      )}
                    >
                      {s.conversion}%
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Heatmap */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-sm">Mapa de calor de atividade</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-[auto_repeat(6,1fr)] gap-1.5 text-[10px]">
                <div />
                {hours.map((h) => <div key={h} className="text-center text-muted-foreground">{h}</div>)}
                {days.map((d) => (
                  <FragmentRow key={d} day={d} />
                ))}
              </div>
              <div className="mt-3 flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
                <span>Menos</span>
                {[0.1, 0.3, 0.5, 0.7, 0.9].map((o) => (
                  <div key={o} className="h-3 w-3 rounded" style={{ backgroundColor: `oklch(0.52 0.21 268 / ${o})` }} />
                ))}
                <span>Mais</span>
              </div>
            </CardContent>
          </Card>

          {/* Cold pipeline */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Snowflake className="h-4 w-4 text-chart-2" />
                Pipeline frio (30+ dias)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-3">
              {alerts.filter((a) => a.signal === "Frio" || a.signal === "Resfriamento").map((a) => (
                <div key={a.id} className="rounded-lg border border-border/60 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{a.clientName}</p>
                    <Badge variant="outline" className="text-xs">R$ {(a.dealValue / 1000).toFixed(0)}k</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{a.company} · {a.reason}</p>
                </div>
              ))}
              <p className="px-1 pt-1 text-xs text-muted-foreground">
                2 deals frios totalizando <span className="font-medium text-foreground">R$ 1,29M</span> em risco
              </p>
            </CardContent>
          </Card>
        </div>
      </main>

      <Drawer open={auditOpen} onOpenChange={setAuditOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-3xl">
            <DrawerHeader>
              <DrawerTitle>Auditoria de acessos</DrawerTitle>
              <DrawerDescription>Histórico de links mágicos gerados, acessados e revogados.</DrawerDescription>
            </DrawerHeader>
            <div className="divide-y divide-border px-4 pb-6">
              {auditLog.map((l) => (
                <div key={l.id} className="flex items-center gap-3 py-3 text-sm">
                  <Badge variant="outline">{l.action}</Badge>
                  <span className="flex-1 text-muted-foreground">
                    <span className="text-foreground">{l.user}</span> → {l.target}
                  </span>
                  <span className="text-xs text-muted-foreground">{l.time}</span>
                </div>
              ))}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function FragmentRow({ day }: { day: string }) {
  return (
    <>
      <div className="self-center text-muted-foreground">{day}</div>
      {hours.map((h) => {
        const v = Math.floor(Math.random() * 100);
        return (
          <div
            key={day + h}
            className="aspect-square rounded"
            style={{ backgroundColor: `oklch(0.52 0.21 268 / ${(v / 100).toFixed(2)})` }}
            title={`${day} ${h} · ${v}`}
          />
        );
      })}
    </>
  );
}

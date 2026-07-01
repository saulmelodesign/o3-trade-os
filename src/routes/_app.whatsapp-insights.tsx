import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { topObjections, topFaqs } from "@/data/sdr-mock";
import { getInsightsKpis } from "@/lib/whatsapp-insights.functions";
import {
  CalendarDays,
  Clock,
  Timer,
  Smile,
  Users,
  MessageSquare,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  HelpCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/whatsapp-insights")({
  head: () => ({
    meta: [
      { title: "Insights WhatsApp — SDR Azify" },
      { name: "description", content: "Insights de WhatsApp: leads, melhores horários, sentimento, FAQs e objeções." },
    ],
  }),
  component: Insights,
});

const days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const hours = Array.from({ length: 13 }, (_, i) => i + 8); // 8..20

function heat(v: number) {
  if (v > 0.7) return "bg-emerald-500";
  if (v > 0.5) return "bg-emerald-400";
  if (v > 0.35) return "bg-emerald-300";
  if (v > 0.2) return "bg-emerald-200";
  if (v > 0.1) return "bg-emerald-100";
  return "bg-muted";
}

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

function Insights() {
  const kpisFn = useServerFn(getInsightsKpis);
  const q = useQuery({
    queryKey: ["wa", "insights"],
    queryFn: () => kpisFn(),
    refetchInterval: 60_000,
  });
  const k = q.data;
  const mix = k?.sentimentMix ?? { Positivo: 0, Neutro: 0, Negativo: 0 };
  const totalMix = mix.Positivo + mix.Neutro + mix.Negativo || 1;
  const sentimentoLabel =
    mix.Positivo >= mix.Neutro && mix.Positivo >= mix.Negativo
      ? "Positivo"
      : mix.Negativo > mix.Neutro
        ? "Negativo"
        : "Neutro";
  const heatmap = k?.heatmap ?? [];

  return (
    <>
      <AppHeader title="Insights WhatsApp" subtitle="Leads, horários, sentimento, FAQs e objeções — dados reais (7d)" />
      <div className="space-y-6 p-6">
        {q.isLoading ? (
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
          </div>
        ) : (
          <section className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Kpi icon={Users} label="Conversas ativas (7d)" value={String(k?.activeChats7d ?? 0)} />
            <Kpi icon={MessageSquare} label="Mensagens (7d)" value={String(k?.totalMessages7d ?? 0)} hint={`${k?.inbound7d ?? 0} in · ${k?.outbound7d ?? 0} out`} />
            <Kpi icon={Timer} label="Resposta média" value={k && k.avgResponseMin > 0 ? `${k.avgResponseMin} min` : "—"} />
            <Kpi icon={CalendarDays} label="Melhor dia" value={k?.bestDay ?? "—"} />
            <Kpi icon={Clock} label="Melhor horário" value={k?.bestHour ?? "—"} />
            <Kpi icon={Smile} label="Sentimento" value={sentimentoLabel} hint={`+${Math.round((mix.Positivo / totalMix) * 100)}% positivo`} />
          </section>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">Heatmap de engajamento (dia × hora)</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="text-xs">
                <thead>
                  <tr>
                    <th className="px-2"></th>
                    {hours.map((h) => <th key={h} className="px-1 text-muted-foreground">{h}h</th>)}
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d}>
                      <td className="pr-2 text-muted-foreground">{d}</td>
                      {hours.map((h) => {
                        const cell = heatmap.find((c) => c.day === d && c.hour === h);
                        return (
                          <td key={h} className="p-0.5">
                            <div
                              className={cn("h-6 w-7 rounded-sm", heat(cell?.value ?? 0))}
                              title={`${d} ${h}h — intensidade ${(cell?.value ?? 0).toFixed(2)}`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Verde mais escuro = maior taxa de resposta e abertura. Use para agendar disparos.</p>
          </CardContent>
        </Card>

        <section className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Objeções mais frequentes</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {topObjections.map((o) => (
                <div key={o.text} className="flex items-center justify-between rounded-md border p-3 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{o.text}</div>
                      <div className="text-xs text-muted-foreground">ex: {o.exampleClient}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold">{o.count}</span>
                    {o.trend === "up" ? <TrendingUp className="h-4 w-4 text-rose-500" /> : o.trend === "down" ? <TrendingDown className="h-4 w-4 text-emerald-500" /> : <span className="text-muted-foreground">—</span>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Perguntas mais frequentes</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {topFaqs.map((f) => (
                <div key={f.question} className="rounded-md border p-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <HelpCircle className="h-4 w-4 text-primary" />
                    <span className="flex-1">{f.question}</span>
                    <Badge variant="outline" className="text-[10px]">{f.asked}x</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{f.bestAnswer}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  );
}

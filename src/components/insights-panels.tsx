import { useMemo, useState } from "react";
import {nativeGroupSupport} from '@/lib/native-group-support.functions';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Activity, AlertTriangle, BarChart3, Clock, HelpCircle, MousePointerClick, RefreshCw, Smile, Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getCommunityInsights, getGroupInsights, getSupportInsights } from "@/lib/group-insights.functions";

const DAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PERIODS = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
];

export function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="rounded-md border p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-lg font-semibold">{value}</div>
    </div>
  );
}

export function PeriodTabs({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <Tabs value={String(days)} onValueChange={(v) => onChange(Number(v))}>
      <TabsList className="h-8">
        {PERIODS.map((p) => (
          <TabsTrigger key={p.value} value={p.value} className="h-7 text-xs">
            {p.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

// Mapa hora x dia da semana (agrupado em blocos de 3h para caber na tela).
export function HeatGrid({ heat }: { heat: { day: number; hour: number; count: number }[] }) {
  const blocks = useMemo(() => {
    const grid: number[][] = Array.from({ length: 7 }, () => new Array(8).fill(0) as number[]);
    for (const c of heat) {
      const b = Math.floor(c.hour / 3);
      grid[c.day]![b] = (grid[c.day]![b] ?? 0) + c.count;
    }
    return grid;
  }, [heat]);
  const max = Math.max(1, ...blocks.flat());

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[2.2rem_repeat(8,1fr)] gap-1 text-[9px] text-muted-foreground">
        <span />
        {Array.from({ length: 8 }, (_, b) => (
          <span key={b} className="text-center">{String(b * 3).padStart(2, "0")}h</span>
        ))}
      </div>
      {blocks.map((row, day) => (
        <div key={day} className="grid grid-cols-[2.2rem_repeat(8,1fr)] items-center gap-1">
          <span className="text-[10px] text-muted-foreground">{DAY_LABELS[day]}</span>
          {row.map((count, b) => (
            <div
              key={b}
              title={`${DAY_LABELS[day]} ${String(b * 3).padStart(2, "0")}h — ${count} msg`}
              className="h-5 rounded-sm border border-border/40"
              style={{ backgroundColor: `color-mix(in oklch, var(--primary) ${count === 0 ? 4 : Math.round(12 + (count / max) * 78)}%, transparent)` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Bars({ items }: { items: { label: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="space-y-1.5">
      {items.map((i) => (
        <div key={i.label} className="flex items-center gap-2 text-xs">
          <span className="w-16 shrink-0 text-muted-foreground">{i.label}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(i.count / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right tabular-nums text-muted-foreground">{i.count}</span>
        </div>
      ))}
    </div>
  );
}

export function CommunityInsightsPanel() {
  const [days, setDays] = useState(30);
  const fetchInsights = useServerFn(getCommunityInsights);
  const q = useQuery({
    queryKey: ["community-insights", days],
    queryFn: () => fetchInsights({ data: { days } }),
  });
  const d = q.data;

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="h-4 w-4 text-primary" /> Insights da comunidade
        </CardTitle>
        <PeriodTabs days={days} onChange={setDays} />
      </CardHeader>
      <CardContent className="space-y-4">
        {q.isLoading && <Skeleton className="h-64 w-full" />}
        {d && (
          <>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat icon={<Activity className="h-3 w-3" />} label="Mensagens" value={d.messages} />
              <Stat icon={<Users className="h-3 w-3" />} label="Membros ativos" value={d.activeMembers} />
              <Stat icon={<Clock className="h-3 w-3" />} label="Melhor horário" value={d.bestHour} />
              <Stat icon={<MousePointerClick className="h-3 w-3" />} label="Cliques em botões" value={d.buttonClicks} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Dias da semana</p>
                <Bars items={d.byWeekday.map((w) => ({ label: w.label.slice(0, 3), count: w.count }))} />
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Grupos mais ativos</p>
                {d.topGroups.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sem dados no período.</p>
                ) : (
                  <div className="space-y-1.5">
                    {d.topGroups.map((g) => (
                      <div key={g.group_id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">{g.name}</span>
                        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                          <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.messages} msg</Badge>
                          <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.clicks} cliques</Badge>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export const SEV_CLASS: Record<string, string> = {
  alta: "text-destructive",
  media: "text-amber-600",
  baixa: "text-muted-foreground",
};
export const SEV_BAR: Record<string, string> = { alta: "bg-destructive", media: "bg-amber-500", baixa: "bg-primary" };

export function SupportMoodPanel({ groupId,tenantId }: { groupId: string;tenantId?:string }) {
  const [days, setDays] = useState(7);
  const fetchSupport = useServerFn(getSupportInsights);
  const nativeSupport = useServerFn(nativeGroupSupport);
  const load = async(force=false) => tenantId ? (await nativeSupport({data:{tenantId,groupId,days,force}})).insights! : fetchSupport({data:{groupId,days,force}});
  const q = useQuery({
    queryKey: ["support-insights", tenantId,groupId, days],
    queryFn: () => load(),
    staleTime: 10 * 60_000,
  });
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    try {
      const r = await load(true);
      qc.setQueryData(["support-insights", tenantId,groupId, days], r);
    } finally {
      setRefreshing(false);
    }
  }
  const s = q.data;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Smile className="h-4 w-4 text-primary" /> Suporte ao cliente — análise de humor (IA)
        </CardTitle>
        <div className="flex items-center gap-2">
          <PeriodTabs days={days} onChange={setDays} />
          <Button size="sm" variant="outline" className="h-8" onClick={refresh} disabled={refreshing || q.isFetching} title="Atualizar análise">
            <RefreshCw className={cn("h-3.5 w-3.5", (refreshing || q.isFetching) && "animate-spin")} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {q.isLoading && <Skeleton className="h-40 w-full" />}
        {s && s.analyzed === 0 && <p className="text-xs text-muted-foreground">Sem mensagens no período.</p>}
        {s?.error && <p className="text-xs text-destructive">{s.error}</p>}
        {s && s.analyzed > 0 && !s.error && (
          <>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat icon={<Smile className="h-3 w-3" />} label="Humor geral" value={s.mood} />
              <Stat icon={<AlertTriangle className="h-3 w-3" />} label="Usuários críticos" value={s.criticalUsers.length} />
              <Stat icon={<HelpCircle className="h-3 w-3" />} label="Perguntas sem resposta" value={s.unanswered} />
              <Stat icon={<Activity className="h-3 w-3" />} label="Mensagens analisadas" value={s.analyzed} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Análise de sentimento</p>
                {([
                  ["Positivo", s.sentiment.positive, "bg-emerald-500"],
                  ["Neutro", s.sentiment.neutral, "bg-muted-foreground/40"],
                  ["Negativo", s.sentiment.negative, "bg-destructive"],
                ] as const).map(([l, v, c]) => (
                  <div key={l} className="flex items-center gap-2 text-xs">
                    <span className="w-16 text-muted-foreground">{l}</span>
                    <div className="h-2 flex-1 rounded-full bg-muted">
                      <div className={cn("h-2 rounded-full", c)} style={{ width: `${v}%` }} />
                    </div>
                    <span className="w-9 text-right font-medium">{v}%</span>
                  </div>
                ))}

                <p className="pt-2 text-xs font-medium text-muted-foreground">Tópicos de atrito</p>
                {s.frictionTopics.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum atrito identificado.</p>
                ) : (
                  s.frictionTopics.map((t) => (
                    <div key={t.topic} className="rounded-md border p-2">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{t.topic}</span>
                        <span className={cn("font-medium", SEV_CLASS[t.severity])}>Severidade {t.severity}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                        <div className={cn("h-1.5 rounded-full", SEV_BAR[t.severity])} style={{ width: `${t.score}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Usuários críticos de humor</p>
                {s.criticalUsers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum membro insatisfeito no período.</p>
                ) : (
                  s.criticalUsers.map((u, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-md border p-2 text-xs">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
                        {u.name?.[0]?.toUpperCase() ?? "?"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{u.name}</span>
                          <Badge variant="outline" className={cn("h-4 px-1 text-[9px]", SEV_CLASS[u.severity])}>{u.severity}</Badge>
                        </div>
                        {u.phone && <p className="text-[10px] text-muted-foreground">{u.phone}</p>}
                        <p className="text-muted-foreground">{u.reason}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {(s.summary.length > 0 || s.actions.length > 0) && (
              <div className="grid gap-4 rounded-md bg-muted/50 p-3 lg:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-medium">Resumo</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                    {s.summary.map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium">Ações recomendadas</p>
                  <ul className="space-y-0.5 text-xs text-muted-foreground">
                    {s.actions.map((x, i) => <li key={i}>→ {x}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function GroupInsightsPanel({ groupId }: { groupId: string }) {
  const [days, setDays] = useState(30);
  const fetchInsights = useServerFn(getGroupInsights);
  const q = useQuery({
    queryKey: ["group-insights", groupId, days],
    queryFn: () => fetchInsights({ data: { groupId, days } }),
  });
  const d = q.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Engajamento e interações com botões</p>
        <PeriodTabs days={days} onChange={setDays} />
      </div>

      {q.isLoading && <Skeleton className="h-64 w-full" />}

      <SupportMoodPanel groupId={groupId} />

      {d && (
        <>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Stat icon={<Activity className="h-3 w-3" />} label="Mensagens" value={d.messages} />
            <Stat icon={<Users className="h-3 w-3" />} label="Membros ativos" value={`${d.activeMembers}/${d.members}`} />
            <Stat icon={<MousePointerClick className="h-3 w-3" />} label="Cliques" value={d.buttonClicks} />
            <Stat icon={<Users className="h-3 w-3" />} label="Pessoas que clicaram" value={d.uniqueClickers} />
            <Stat icon={<BarChart3 className="h-3 w-3" />} label="Taxa de resposta" value={`${d.responseRate}%`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Melhores horários</CardTitle>
              </CardHeader>
              <CardContent>
                <HeatGrid heat={d.heat} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Membros mais ativos</CardTitle>
              </CardHeader>
              <CardContent>
                {d.topMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sem mensagens no período.</p>
                ) : (
                  <Bars items={d.topMembers.map((m) => ({ label: m.name.slice(0, 14), count: m.count }))} />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Campanhas de botões</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {d.campaigns.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhum clique registrado. Envie uma mensagem com botões para começar a medir.
                </p>
              ) : (
                d.campaigns.map((c) => (
                  <div key={c.source_message_id ?? c.label} className="rounded-md border p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-muted-foreground">
                        {c.total} clique(s)
                        {d.members > 0 && ` · ${Math.round((c.total / d.members) * 1000) / 10}% do grupo`}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {c.options
                        .sort((a, b) => b.count - a.count)
                        .map((o) => (
                          <div key={o.button_text} className="flex items-center gap-2 text-xs">
                            <span className="w-28 shrink-0 truncate">{o.button_text}</span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${(o.count / c.total) * 100}%` }}
                              />
                            </div>
                            <span className="w-16 text-right text-muted-foreground">
                              {o.count} · {Math.round((o.count / c.total) * 100)}%
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Quem clicou</CardTitle>
            </CardHeader>
            <CardContent>
              {d.clicks.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma interação no período.</p>
              ) : (
                <div className="divide-y">
                  {d.clicks.map((c) => (
                    <div key={c.id} className={cn("flex items-center justify-between gap-2 py-2 text-xs")}>
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">{c.button_text}</Badge>
                        <span className="text-muted-foreground">
                          {new Date(c.clicked_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Activity, HelpCircle, RefreshCw, Smile, UsersRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getCommunitySupport, type CommunitySupport } from "@/lib/group-insights.functions";
import { PeriodTabs, SEV_BAR, SEV_CLASS, Stat } from "@/components/insights-panels";

// Análise de humor de todos os grupos, compartilhada entre Dashboard e Gestão de Comunidade.
export function useCommunitySupport(days: number) {
  const fn = useServerFn(getCommunitySupport);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["community-support", days],
    queryFn: () => fn({ data: { days } }),
    staleTime: 30 * 60_000,
  });
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    try {
      qc.setQueryData(["community-support", days], await fn({ data: { days, force: true } }));
    } finally {
      setRefreshing(false);
    }
  }
  return { q, refresh, busy: refreshing || q.isFetching };
}

function RefreshBtn({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <Button size="sm" variant="outline" className="h-8" onClick={onClick} disabled={busy} title="Atualizar análise">
      <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} />
    </Button>
  );
}

function MoodBars({ s }: { s: CommunitySupport }) {
  return (
    <div className="space-y-2">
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
    </div>
  );
}

export function CriticalGroupsList({ s, limit = 6 }: { s: CommunitySupport; limit?: number }) {
  if (s.criticalGroups.length === 0) return <p className="text-xs text-muted-foreground">Nenhum grupo crítico no período.</p>;
  return (
    <div className="space-y-1.5">
      {s.criticalGroups.slice(0, limit).map((g) => (
        <Link
          key={g.group_id}
          to="/grupos/$groupId"
          params={{ groupId: g.group_id }}
          className="flex items-center justify-between gap-2 rounded-md border p-2 text-xs transition-colors hover:bg-muted/50"
        >
          <span className="min-w-0 truncate font-medium">{g.name}</span>
          <span className="flex shrink-0 items-center gap-1">
            <Badge variant="outline" className={cn("h-4 px-1 text-[9px]", g.mood === "Negativo" && "text-destructive")}>{g.negative}% neg.</Badge>
            <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.critical} críticos</Badge>
            <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.unanswered} sem resp.</Badge>
          </span>
        </Link>
      ))}
    </div>
  );
}

export function CriticalUsersList({ s, limit = 8 }: { s: CommunitySupport; limit?: number }) {
  if (s.criticalUsers.length === 0) return <p className="text-xs text-muted-foreground">Nenhum membro insatisfeito no período.</p>;
  return (
    <div className="space-y-1.5">
      {s.criticalUsers.slice(0, limit).map((u, i) => (
        <div key={i} className="flex items-start gap-2 rounded-md border p-2 text-xs">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
            {u.name?.[0]?.toUpperCase() ?? "?"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{u.name}</span>
              <Badge variant="outline" className={cn("h-4 px-1 text-[9px]", SEV_CLASS[u.severity])}>{u.severity}</Badge>
            </div>
            <Link to="/grupos/$groupId" params={{ groupId: u.group_id }} className="text-[10px] text-primary hover:underline">
              {u.group_name}
            </Link>
            <p className="text-muted-foreground">{u.reason}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CommunitySupportPanel({ days, onDays }: { days: number; onDays: (d: number) => void }) {
  const { q, refresh, busy } = useCommunitySupport(days);
  const s = q.data;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Smile className="h-4 w-4 text-primary" /> Suporte ao cliente — análise de humor (IA)
        </CardTitle>
        <div className="flex items-center gap-2">
          <PeriodTabs days={days} onChange={onDays} />
          <RefreshBtn onClick={refresh} busy={busy} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {q.isLoading && <Skeleton className="h-48 w-full" />}
        {s?.error && <p className="text-xs text-destructive">{s.error}</p>}
        {s && s.analyzed === 0 && !s.error && <p className="text-xs text-muted-foreground">Sem mensagens de membros no período.</p>}
        {s && s.analyzed > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Stat icon={<Smile className="h-3 w-3" />} label="Humor geral" value={s.mood} />
              <Stat icon={<AlertTriangle className="h-3 w-3" />} label="Usuários críticos" value={s.criticalUsers.length} />
              <Stat icon={<HelpCircle className="h-3 w-3" />} label="Perguntas sem resposta" value={s.unanswered} />
              <Stat icon={<UsersRound className="h-3 w-3" />} label="Grupos analisados" value={s.groupsAnalyzed} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Análise de sentimento</p>
                <MoodBars s={s} />
                <p className="pt-2 text-xs font-medium text-muted-foreground">Tópicos de atrito</p>
                {s.frictionTopics.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum atrito identificado.</p>
                ) : (
                  s.frictionTopics.map((t, i) => (
                    <div key={i} className="rounded-md border p-2">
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
                <p className="text-xs font-medium text-muted-foreground">Ações recomendadas</p>
                {s.actions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">—</p>
                ) : (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {s.actions.map((x, i) => <li key={i}>→ {x}</li>)}
                  </ul>
                )}
                {s.summary.length > 0 && (
                  <>
                    <p className="pt-2 text-xs font-medium text-muted-foreground">Resumo</p>
                    <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                      {s.summary.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// Para a Gestão de Comunidade: grupos críticos + usuários críticos.
export function CriticalPanels() {
  const [days, setDays] = useState(7);
  const { q, refresh, busy } = useCommunitySupport(days);
  const s = q.data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-destructive" /> Grupos críticos
          </CardTitle>
          <div className="flex items-center gap-2">
            <PeriodTabs days={days} onChange={setDays} />
            <RefreshBtn onClick={refresh} busy={busy} />
          </div>
        </CardHeader>
        <CardContent>
          {q.isLoading ? <Skeleton className="h-32 w-full" /> : s ? <CriticalGroupsList s={s} /> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 text-destructive" /> Usuários críticos
          </CardTitle>
        </CardHeader>
        <CardContent>
          {q.isLoading ? <Skeleton className="h-32 w-full" /> : s ? <CriticalUsersList s={s} limit={6} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}

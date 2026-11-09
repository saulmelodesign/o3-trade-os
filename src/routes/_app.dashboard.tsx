import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, BarChart3, Clock, Contact, Megaphone, MessageSquare, MousePointerClick, Users } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { PageHero } from "@/components/page-hero";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Bars, HeatGrid, PeriodTabs, Stat } from "@/components/insights-panels";
import { CommunitySupportPanel, CriticalGroupsList, CriticalUsersList, useCommunitySupport } from "@/components/community-support";
import { getCommunityInsights, getDashboardExtras } from "@/lib/group-insights.functions";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Azify Comunidades" },
      { name: "description", content: "Visão geral de humor, mensagens, membros, cliques, horários e campanhas dos grupos." },
      { property: "og:title", content: "Dashboard — Azify Comunidades" },
      { property: "og:description", content: "Visão geral de humor, mensagens, membros, cliques, horários e campanhas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

const STATUS: Record<string, string> = {
  sent: "Enviado", partial: "Parcial", failed: "Falhou", scheduled: "Agendado", sending: "Enviando", cancelled: "Cancelado",
};

function DashboardPage() {
  const [days, setDays] = useState(30);
  const [moodDays, setMoodDays] = useState(7);
  const insFn = useServerFn(getCommunityInsights);
  const extFn = useServerFn(getDashboardExtras);
  const ins = useQuery({ queryKey: ["community-insights", days], queryFn: () => insFn({ data: { days } }) });
  const ext = useQuery({ queryKey: ["dashboard-extras", days], queryFn: () => extFn({ data: { days } }) });
  const support = useCommunitySupport(moodDays);
  const d = ins.data;
  const e = ext.data;

  return (
    <>
      <AppHeader title="Dashboard" subtitle="Insights gerais da comunidade" />
      <PageHero
        eyebrow="Dashboard"
        title={d ? <>{d.messages} mensagens e {d.activeMembers} membros ativos<br />nos últimos {days} dias.</> : "Carregando insights…"}
        aside={<div className="rounded-lg bg-hero-foreground/10 p-1"><PeriodTabs days={days} onChange={setDays} /></div>}
      />
      <div className="relative -mt-12 space-y-6 px-6 pb-6">
        <Card>
          <CardContent className="grid grid-cols-2 gap-2 p-4 md:grid-cols-3 xl:grid-cols-6">
            {!d || !e ? (
              <Skeleton className="col-span-full h-16" />
            ) : (
              <>
                <Stat icon={<MessageSquare className="h-3 w-3" />} label="Mensagens" value={d.messages} />
                <Stat icon={<Contact className="h-3 w-3" />} label="Membros" value={e.members} />
                <Stat icon={<Users className="h-3 w-3" />} label="Membros ativos" value={d.activeMembers} />
                <Stat icon={<MousePointerClick className="h-3 w-3" />} label="Cliques em botões" value={d.buttonClicks} />
                <Stat icon={<Megaphone className="h-3 w-3" />} label="Campanhas enviadas" value={e.campaignsSent} />
                <Stat icon={<Clock className="h-3 w-3" />} label="Melhor horário" value={`${d.bestWeekday} · ${d.bestHour}`} />
              </>
            )}
          </CardContent>
        </Card>

        <CommunitySupportPanel days={moodDays} onDays={setMoodDays} />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Grupos críticos</CardTitle></CardHeader>
            <CardContent>{support.q.data ? <CriticalGroupsList s={support.q.data} /> : <Skeleton className="h-24" />}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Usuários críticos</CardTitle></CardHeader>
            <CardContent>{support.q.data ? <CriticalUsersList s={support.q.data} limit={6} /> : <Skeleton className="h-24" />}</CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-primary" /> Horários dos membros ativos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {d ? (
                <>
                  <HeatGrid heat={d.heat} />
                  <Bars items={d.byWeekday.map((w) => ({ label: w.label.slice(0, 3), count: w.count }))} />
                </>
              ) : <Skeleton className="h-48" />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><Megaphone className="h-4 w-4 text-primary" /> Campanhas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {!e && <Skeleton className="h-48" />}
              {e && e.campaigns.length === 0 && <p className="text-xs text-muted-foreground">Nenhum disparo no período.</p>}
              {e?.campaigns.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.body || "(mídia)"}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {new Date(c.scheduled_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {c.groups} grupo(s)
                    </p>
                  </div>
                  <Badge variant="outline" className="h-5 shrink-0 text-[10px]">
                    {STATUS[c.status] ?? c.status} {c.total_count > 0 && `${c.sent_count}/${c.total_count}`}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {d && d.topGroups.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><BarChart3 className="h-4 w-4 text-primary" /> Grupos mais ativos</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1.5 md:grid-cols-2">
              {d.topGroups.map((g) => (
                <Link key={g.group_id} to="/grupos/$groupId" params={{ groupId: g.group_id }} className="flex items-center justify-between gap-2 rounded-md border p-2 text-xs hover:bg-muted/50">
                  <span className="truncate">{g.name}</span>
                  <span className="flex shrink-0 gap-1">
                    <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.messages} msg</Badge>
                    <Badge variant="outline" className="h-4 px-1 text-[9px]">{g.clicks} cliques</Badge>
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}

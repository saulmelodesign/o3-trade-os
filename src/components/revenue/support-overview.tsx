// Indicadores consolidados dos grupos de suporte — mesma fonte no Suporte e na Visão geral.
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, HelpCircle, MessageSquareReply, RefreshCw, Smile } from "lucide-react";
import { getSupportOverview, type SupportOverview } from "@/lib/support.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import { Badge, Section, SOFT_BG } from "@/components/revenue/page";
import { Button } from "@/components/ui/button";
import { fmtDT } from "@/components/revenue/kit";
import { GaugeCard } from "@/components/revenue/gauge";
import { MoodGauge } from "@/components/revenue/mood-gauge";
import { moodOf } from "@/lib/gauge-core";

export function useSupportOverview() {
  const tenant = useActiveTenant();
  const fn = useServerFn(getSupportOverview);
  const q = useQuery({ queryKey: ["support-overview", tenant.id], queryFn: () => fn({ data: { tenantId: tenant.id } }), enabled: !!tenant.id, staleTime: 5 * 60_000 });
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try { qc.setQueryData(["support-overview", tenant.id], await fn({ data: { tenantId: tenant.id, refresh: true } })); toast.success("Insights de suporte atualizados"); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  return { q, refresh, busy };
}

const rate = (v: number | null) => (v == null ? "—" : `${v}%`);
const moodLabel = (s: SupportOverview["sentiment"]) => moodOf(s); // mesma regra da faixa e do humor salvo

export function SupportStatRow({ data, link }: { data: SupportOverview | undefined; link?: boolean }) {
  const items = [
    { label: "Média por grupo", value: data?.averageMessagesPerGroup == null ? "—" : data.averageMessagesPerGroup.toLocaleString("pt-BR"), hint: `${data?.messagesAnalyzed ?? 0} mensagens · ${data?.groupsAnalyzed ?? 0}/${data?.groups ?? 0} grupos`, icon: MessageSquareReply },
    { label: "Pendências", value: data?.pending.length ?? "—", hint: "perguntas sem resposta", icon: HelpCircle },
    { label: "Sentimento", value: moodLabel(data?.sentiment ?? null), hint: data?.sentiment ? `${data.sentiment.positive}% pos · ${data.sentiment.neutral}% neu · ${data.sentiment.negative}% neg` : "sem leitura", icon: Smile },
    { label: "Grupos com alerta", value: data?.alertGroups.length ?? "—", hint: `de ${data?.groups ?? 0} grupos de suporte`, icon: AlertTriangle },
    { label: "Taxa de resolução", value: rate(data?.resolutionRate ?? null), hint: "respondidas sem nova dúvida", icon: CheckCircle2 },
    { label: "Taxa de resposta", value: rate(data?.responseRate ?? null), hint: "perguntas respondidas", icon: MessageSquareReply },
  ];
  return (
    <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      {items.map((s, index) => {
        const body = (<>
          <div className="flex items-start justify-between text-[13px] text-muted-foreground"><span>{s.label}</span><s.icon className="h-4 w-4 text-primary" /></div>
          <p className="mt-2 font-display text-[24px] font-extrabold">{s.value}</p>
          <p className="truncate text-[11px] text-muted-foreground">{s.hint}</p>
        </>);
        const cls = `rounded-[14px] border border-white/70 p-5 ${SOFT_BG[index % SOFT_BG.length]}`;
        return link
          ? <Link key={s.label} to="/suporte" className={`${cls} transition-colors hover:border-primary/40`}>{body}</Link>
          : <div key={s.label} className={cls}>{body}</div>;
      })}
    </div>
  );
}

export function SupportInsightsPanel() {
  const { q, refresh, busy } = useSupportOverview();
  const d = q.data;
  const refreshBtn = <Button size="sm" variant="outline" onClick={refresh} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Atualizando…" : "Atualizar"}</Button>;
  return (
    <div className="space-y-4">
      <SupportStatRow data={d} />
      {d && <p className="text-xs text-muted-foreground">Últimos 7 dias · {d.groupsAnalyzed} de {d.groups} grupos com mensagens analisadas · sentimento médio ponderado pelo volume de mensagens. Novas mensagens atualizam a análise; grupos sem novidades reaproveitam a leitura.</p>}
      {q.isLoading && <p className="text-sm text-muted-foreground">Carregando insights…</p>}
      {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
      {d && (
        <div className="grid gap-4 lg:grid-cols-2">
          <GaugeCard title="Humor dos grupos" help="Índice de 0 a 100: positivo conta inteiro, neutro meio ponto, negativo zero. Ponderado pelo volume de mensagens." chips={["Últimos 7 dias", `${d.groupsAnalyzed} de ${d.groups} grupos`]} legend="Índice de humor">
            <MoodGauge sentiment={d.sentiment} />
          </GaugeCard>
          <Section title="Principais problemas" subtitle={`Atualizado ${fmtDT(d.updatedAt)}`} actions={refreshBtn}>
            {!d.problems.length ? <p className="text-sm text-muted-foreground">Sem problemas recorrentes ainda.</p> :
              <ul className="divide-y text-sm">{d.problems.map((p) => <li key={p.text} className="flex justify-between gap-3 py-2"><span>{p.text}</span><Badge tone="muted">{p.groups} grupo(s)</Badge></li>)}</ul>}
          </Section>
          <Section title="Soluções comuns" subtitle="Do playbook dos grupos">
            {!d.solutions.length ? <p className="text-sm text-muted-foreground">O playbook ainda não tem soluções aprendidas.</p> :
              <ul className="divide-y text-sm">{d.solutions.map((p) => <li key={p.text} className="py-2"><p className="font-semibold">{p.text}</p>{p.detail && <p className="line-clamp-2 text-[12px] text-muted-foreground">{p.detail}</p>}</li>)}</ul>}
          </Section>
          <Section title="Pendências" subtitle="Perguntas sem resposta, mais antigas primeiro" actions={<Badge tone="orange">{d.pending.length}</Badge>}>
            {!d.pending.length ? <p className="text-sm text-muted-foreground">Nenhuma pergunta sem resposta.</p> :
              <ul className="divide-y text-sm">{d.pending.map((p, i) => <li key={i} className="py-2"><p className="line-clamp-2">{p.text}</p><p className="text-[11px] text-muted-foreground">{p.group} · {p.sender ?? "membro"} · {fmtDT(p.at)}</p></li>)}</ul>}
          </Section>
          <Section title="Grupos com alerta" actions={<Badge tone="red">{d.alertGroups.length}</Badge>}>
            {!d.alertGroups.length ? <p className="text-sm text-muted-foreground">Nenhum grupo em alerta.</p> :
              <ul className="divide-y text-sm">{d.alertGroups.map((g) => <li key={g.id} className="flex justify-between gap-3 py-2"><span className="font-semibold">{g.name}</span><span className="text-[12px] text-muted-foreground">{g.reason}</span></li>)}</ul>}
          </Section>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronUp } from "lucide-react";
import { nativeGroupSupport } from "@/lib/native-group-support.functions";
import { gaugeAngle, moodIndex, moodTone } from "@/lib/gauge-core";
import { SupportMoodPanel } from "@/components/insights-panels";
import { Button } from "@/components/ui/button";

/** Mesma chave e carga do painel completo: abrir "Ver análise" não gera nova análise. */
export function useGroupSupportInsights(tenantId: string, groupId: string, days = 7) {
  const fn = useServerFn(nativeGroupSupport);
  return useQuery({
    queryKey: ["support-insights", tenantId, groupId, days],
    queryFn: async () => (await fn({ data: { tenantId, groupId, days, force: false } })).insights!,
    staleTime: 10 * 60_000,
  });
}

function MiniGauge({ index, color }: { index: number; color: string }) {
  const a = (gaugeAngle(index, 100) * Math.PI) / 180;
  const r = 22, cx = 29, cy = 29;
  const x = cx + r * Math.cos(a), y = cy - r * Math.sin(a);
  return (
    <svg width="58" height="34" viewBox="0 0 58 34" aria-hidden className="shrink-0">
      <path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" className="stroke-muted" strokeWidth="6" />
      {index > 0 && <path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} fill="none" stroke={color} strokeWidth="6" />}
      <text x={cx} y={cy + 2} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{index}</text>
    </svg>
  );
}

/** Faixa compacta acima da conversa: humor, pendências e principal atrito; a análise completa abre sob demanda. */
export function SupportHealthStrip({ tenantId, groupId }: { tenantId: string; groupId: string }) {
  const [open, setOpen] = useState(false);
  const q = useGroupSupportInsights(tenantId, groupId);
  const s = q.data;
  const idx = moodIndex(s?.sentiment);
  const tone = idx === null ? null : moodTone(idx);
  const top = s?.frictionTopics?.[0]?.topic;
  return (
    <div className="border-b bg-muted/30">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-xs" role="region" aria-label="Resumo do atendimento">
        {q.isLoading ? <span className="py-2 text-muted-foreground">Analisando o humor do grupo…</span>
          : !s || s.analyzed === 0 || s.error ? <span className="py-2 text-muted-foreground">{s?.error ? "Análise indisponível agora." : "Sem mensagens nos últimos 7 dias."}</span>
          : <>
            <span className="flex items-center gap-2">
              {idx !== null && tone && <MiniGauge index={idx} color={tone.color} />}
              <span><span className="block text-sm font-semibold" style={{ color: tone?.color }}>{tone?.label ?? s.mood}</span><span className="text-muted-foreground">humor · 7 dias</span></span>
            </span>
            <Kpi value={s.unanswered} label="sem resposta" warn={s.unanswered > 0} />
            <Kpi value={s.criticalUsers.length} label="críticos" warn={s.criticalUsers.length > 0} />
            {top && <span className="min-w-0 border-l pl-4"><span className="block max-w-[220px] truncate text-sm font-semibold" title={top}>{top}</span><span className="text-muted-foreground">principal atrito</span></span>}
          </>}
        <Button size="sm" variant="ghost" className="ml-auto h-8" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <><ChevronUp className="h-4 w-4" />Fechar análise</> : <><ChevronDown className="h-4 w-4" />Ver análise</>}
        </Button>
      </div>
      {open && <div className="max-h-[60vh] overflow-y-auto border-t p-3"><SupportMoodPanel groupId={groupId} tenantId={tenantId} /></div>}
    </div>
  );
}

function Kpi({ value, label, warn }: { value: number; label: string; warn?: boolean }) {
  return <span className="border-l pl-4"><span className={`block text-sm font-semibold tabular-nums ${warn ? "text-destructive" : ""}`}>{value}</span><span className="text-muted-foreground">{label}</span></span>;
}

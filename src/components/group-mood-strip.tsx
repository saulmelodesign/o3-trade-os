import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronUp, HelpCircle, Loader2, Smile, Sparkles, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getSupportInsights, suggestSupportReply } from "@/lib/group-insights.functions";
import { nativeGroupSupport } from "@/lib/native-group-support.functions";
import { SEV_CLASS } from "@/components/insights-panels";
import { moodOf } from "@/lib/gauge-core";

const MOOD_CLASS: Record<string, string> = {
  Positivo: "text-emerald-600 border-emerald-500/40",
  Neutro: "text-muted-foreground",
  Negativo: "text-destructive border-destructive/40",
};

// Faixa acima da conversa: humor atual, usuários críticos e sugestão de resposta.
// Com tenantId + nativeId lê as mensagens do app (tabela messages), não o espelho legado.
export function GroupMoodStrip({ groupId, onUseReply, tenantId, nativeId }: { groupId: string; onUseReply: (text: string) => void; tenantId?: string; nativeId?: string }) {
  const [open, setOpen] = useState(true);
  const fetchSupport = useServerFn(getSupportInsights);
  const suggestFn = useServerFn(suggestSupportReply);
  const native = useServerFn(nativeGroupSupport);
  const isNative = !!(tenantId && nativeId);
  const q = useQuery({
    queryKey: isNative ? ["support-insights", tenantId, nativeId, 7] : ["support-insights", groupId, 7],
    queryFn: async () => (isNative ? (await native({ data: { tenantId: tenantId!, groupId: nativeId!, days: 7 } })).insights! : fetchSupport({ data: { groupId, days: 7 } })),
    staleTime: 10 * 60_000,
  });
  const [reply, setReply] = useState<{ text: string; target: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const s = q.data;

  async function suggest() {
    setBusy(true);
    try {
      const r = isNative ? await native({ data: { tenantId: tenantId!, groupId: nativeId!, days: 7, reply: true } }) : await suggestFn({ data: { groupId } });
      if ("error" in r && r.error) toast.error(String(r.error));
      else if (!r.reply) toast.info("Sem mensagens para responder.");
      else setReply({ text: r.reply, target: r.target });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-md border bg-card">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
        <Smile className="h-4 w-4 text-primary" />
        <span className="font-medium">Humor (7 dias)</span>
        {q.isLoading ? (
          <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
        ) : s && s.analyzed > 0 && !s.error ? (
          <>
            <Badge variant="outline" className={cn("h-5 text-[10px]", MOOD_CLASS[moodOf(s.sentiment, s.mood)])}>{moodOf(s.sentiment, s.mood)}</Badge>
            <span className="text-muted-foreground">{s.sentiment.negative}% negativo</span>
            <span className="flex items-center gap-1 text-muted-foreground"><AlertTriangle className="h-3 w-3" />{s.criticalUsers.length} críticos</span>
            <span className="flex items-center gap-1 text-muted-foreground"><HelpCircle className="h-3 w-3" />{s.unanswered} sem resposta</span>
          </>
        ) : (
          <span className="text-muted-foreground">{s?.error ?? "Sem mensagens recentes."}</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={suggest} disabled={busy}>
            {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />}
            Sugerir resposta
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setOpen((o) => !o)} aria-label={open ? "Recolher" : "Expandir"}>
            {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {open && (reply || (s && s.criticalUsers.length > 0)) && (
        <div className="space-y-2 border-t px-3 py-2">
          {reply && (
            <div className="rounded-md bg-muted/50 p-2 text-xs">
              <p className="mb-1 font-medium">Sugestão de resposta{reply.target ? ` para ${reply.target}` : ""}</p>
              <p className="whitespace-pre-line text-muted-foreground">{reply.text}</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" className="h-7 text-xs" onClick={() => { onUseReply(reply.text); setReply(null); }}>
                  Usar na mensagem
                </Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setReply(null)}>Descartar</Button>
              </div>
            </div>
          )}
          {s && s.criticalUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {s.criticalUsers.slice(0, 6).map((u, i) => (
                <span key={i} title={u.reason} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]">
                  <span className="font-medium">{u.name}</span>
                  <span className={SEV_CLASS[u.severity]}>· {u.severity}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

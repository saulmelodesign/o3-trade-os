import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity } from "lucide-react";
import { leadEngagementFor } from "@/lib/lists.functions";
import { ENGAGEMENT_WEIGHTS } from "@/lib/engagement-core";
import { useActiveTenant } from "@/hooks/use-tenant";
import { fmtDT } from "./kit";

const TONE: Record<string, string> = { red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200", amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100", blue: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100" };

export function useLeadEngagement(ids: string[]) {
  const tenant = useActiveTenant();
  const fn = useServerFn(leadEngagementFor);
  return useQuery({ queryKey: ["lead-engagement", tenant.id, ids], enabled: ids.length > 0, queryFn: () => fn({ data: { tenantId: tenant.id, ids } }), staleTime: 5 * 60_000 });
}

export function EngagementBadge({ score, label, tone }: { score: number; label: string; tone: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${TONE[tone] ?? ""}`} title={`Engajamento ${score} de 100`}>{score}<span className="font-medium">· {label}</span></span>;
}

const PARTS: [keyof typeof ENGAGEMENT_WEIGHTS, string, string][] = [
  ["opens", "Aberturas de e-mail", "30 dias"], ["clicks", "Cliques em e-mail", "30 dias"], ["visits", "Visitas ao site", "30 dias"], ["forms", "Conversões em formulário", "90 dias"], ["whatsapp", "Mensagens no WhatsApp", "14 dias"],
];

/** Ficha do lead: de onde vem a nota de engajamento. */
export function LeadEngagementCard({ contactId }: { contactId: string }) {
  const q = useLeadEngagement([contactId]);
  const e = q.data?.[contactId];
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 className="flex items-center justify-between gap-2 font-semibold"><span className="flex items-center gap-2"><Activity className="h-4 w-4 text-primary" />Engajamento</span>{e && <EngagementBadge score={e.score} label={e.label} tone={e.tone} />}</h2>
      {q.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Calculando…</p> : !e ? <p className="mt-3 text-sm text-muted-foreground">Sem dados.</p> : (
        <div className="mt-3 space-y-2 text-sm">
          {PARTS.map(([k, label, period]) => { const [pts, cap] = ENGAGEMENT_WEIGHTS[k]; const got = Math.min(cap, (e.parts[k] ?? 0) * pts); return (
            <div key={k} className="flex items-center gap-2">
              <span className="w-44 shrink-0">{label} <span className="text-xs text-muted-foreground">({period})</span></span>
              <div className="h-1.5 flex-1 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(got / cap) * 100}%` }} /></div>
              <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">{e.parts[k] ?? 0} · +{got}</span>
            </div>); })}
          {(e.lastOpenAt || e.lastClickAt) && <p className="pt-1 text-xs text-muted-foreground">Último e-mail aberto {fmtDT(e.lastOpenAt)}{e.lastClickAt ? ` · último clique ${fmtDT(e.lastClickAt)}` : ""}</p>}
          {e.pages.length > 0 && <p className="text-xs text-muted-foreground">Páginas visitadas: {e.pages.map((p) => { try { return new URL(p).pathname; } catch { return p; } }).join(", ")}</p>}
          {e.forms.length > 0 && <p className="text-xs text-muted-foreground">Formulários: {e.forms.join(", ")}</p>}
        </div>
      )}
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { navCounts } from "@/lib/alerts.functions";

const LIVE_TABLES = new Set(["messages", "conversations"]);
/** Consultas de telas que mostram mensagens/conversas (Conversas, Suporte, Comunidade e contadores). */
function isLiveQuery(q: Query) {
  const k = q.queryKey as unknown[];
  if (k[0] === "rows")
    return LIVE_TABLES.has(String((k[2] as { table?: string } | undefined)?.table));
  // nav-counts fica fora: custa uma consulta pesada (atividade dos grupos de suporte) e
  // recalculá-lo a cada mensagem, em cada aba aberta, era o maior gasto do banco. Ele se atualiza a cada minuto.
  return ["ginsights", "support-group-activity"].includes(String(k[0]));
}

/**
 * Atualiza as telas ao vivo: assina mudanças de mensagens e conversas no Supabase (a RLS decide o que cada um recebe)
 * e, se o tempo real não conectar, revalida a cada 20s enquanto a aba está visível. Um único canal para o app inteiro.
 */
export function useLiveSync(tenantId: string | undefined) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!tenantId) return;
    const bump = () => {
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        qc.invalidateQueries({ predicate: isLiveQuery });
      }, 800);
    };
    const ch = supabase
      .channel(`live-${tenantId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `tenant_id=eq.${tenantId}` },
        bump,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversations",
          filter: `tenant_id=eq.${tenantId}`,
        },
        bump,
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      supabase.removeChannel(ch);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [tenantId, qc]);
  // reserva: sem tempo real (ex.: tabela fora da publicação), revalida periodicamente só com a aba visível
  useEffect(() => {
    if (!tenantId || live) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") qc.invalidateQueries({ predicate: isLiveQuery });
    }, 20000);
    return () => clearInterval(id);
  }, [tenantId, live, qc]);
  return live;
}

export function useNavCounts(tenantId: string | undefined) {
  const fn = useServerFn(navCounts);
  return useQuery({
    queryKey: ["nav-counts", tenantId],
    enabled: !!tenantId,
    queryFn: () => fn({ data: { tenantId: tenantId! } }),
    staleTime: 55_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

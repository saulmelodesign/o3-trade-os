import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { deleteRow, listRows, saveRow } from "@/lib/revenue.functions";
import { useActiveTenant } from "@/hooks/use-tenant";
import type { QueryClient } from "@tanstack/react-query";

type ListArgs = { table: string; select?: string; eq?: Record<string, string | boolean | null>; order?: string; asc?: boolean; limit?: number; gte?: Record<string, string>; count?: boolean };

/** Recarrega somente a tabela alterada e os painéis que derivam dela. */
function invalidateChanged(qc: QueryClient, tenantId: string, table: string) {
  void qc.invalidateQueries({ predicate: (q) =>
    q.queryKey[0] === "rows" && q.queryKey[1] === tenantId &&
    (q.queryKey[2] as ListArgs | undefined)?.table === table,
  });
  const derived: Record<string, string[]> = {
    contacts: ["leads", "dashboard", "dashboard-insights", "report", "forecast-board"],
    companies: ["companies", "company", "dashboard", "report"],
    deals: ["deals", "dashboard", "dashboard-insights", "report", "forecast-board"],
    appointments: ["dashboard-insights", "report", "forecast-board"],
    tasks: ["tasks"],
    campaigns: ["sdr-campaign-stats"],
    campaign_recipients: ["sdr-campaign-stats"],
    community_groups: ["support-overview", "nav-counts"],
    conversations: ["dashboard-insights", "nav-counts"],
    messages: ["dashboard-insights", "nav-counts"],
    integrations: ["integration", "nav-counts"],
  };
  for (const key of derived[table] ?? []) void qc.invalidateQueries({ queryKey: [key, tenantId] });
}

export function useRows(args: ListArgs, enabled = true) {
  const tenant = useActiveTenant();
  const fn = useServerFn(listRows);
  return useQuery({ queryKey: ["rows", tenant.id, args], enabled, queryFn: () => fn({ data: { tenantId: tenant.id, ...args } as never }) });
}

export function useSave() {
  const tenant = useActiveTenant();
  const save = useServerFn(saveRow);
  const del = useServerFn(deleteRow);
  const qc = useQueryClient();
  return {
    save: async (table: string, row: Record<string, unknown>, msg = "Salvo") => {
      try { const r = await save({ data: { tenantId: tenant.id, table: table as never, row } }); toast.success(msg); invalidateChanged(qc, tenant.id, table); return r; }
      catch (e) { toast.error((e as Error).message); throw e; }
    },
    remove: async (table: string, id: string) => {
      try { await del({ data: { tenantId: tenant.id, table: table as never, id } }); toast.success("Excluído"); invalidateChanged(qc, tenant.id, table); }
      catch (e) { toast.error((e as Error).message); }
    },
  };
}

// Executa uma ação de servidor com toast e atualização das listas.
export function useAction() {
  const qc = useQueryClient();
  return async function run<T>(p: Promise<T>, ok?: string | ((r: T) => string)): Promise<T | undefined> {
    try { const r = await p; if (ok) toast.success(typeof ok === "function" ? ok(r) : ok); qc.invalidateQueries(); return r; }
    catch (e) { toast.error((e as Error).message); return undefined; }
  };
}

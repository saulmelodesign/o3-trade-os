import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyTenants } from "@/lib/crm.functions";

export type Tenant = { id: string; name: string; slug: string; is_demo: boolean; role: string };
type Ctx = { tenant: Tenant | null; tenants: Tenant[]; setTenantId: (id: string) => void; loading: boolean; error: string | null };
const TenantCtx = createContext<Ctx | null>(null);
// Guarda apenas a preferência de qual empresa abrir; o acesso é sempre validado no servidor.
const PREF_KEY = "azify.activeTenant";

export function TenantProvider({ children }: { children: ReactNode }) {
  const fetchTenants = useServerFn(listMyTenants);
  const q = useQuery({ queryKey: ["my-tenants"], queryFn: () => fetchTenants() });
  const [activeId, setActiveId] = useState<string | null>(null);
  useEffect(() => setActiveId(localStorage.getItem(PREF_KEY)), []);
  const value = useMemo<Ctx>(() => {
    const tenants = (q.data ?? []) as Tenant[];
    const tenant = tenants.find((t) => t.id === activeId) ?? tenants.find((t) => !t.is_demo) ?? tenants[0] ?? null;
    return {
      tenant,
      tenants,
      loading: q.isLoading,
      error: q.error ? (q.error as Error).message : null,
      setTenantId: (id) => {
        localStorage.setItem(PREF_KEY, id);
        setActiveId(id);
      },
    };
  }, [q.data, q.isLoading, q.error, activeId]);
  return <TenantCtx.Provider value={value}>{children}</TenantCtx.Provider>;
}

export function useTenant() {
  const c = useContext(TenantCtx);
  if (!c) throw new Error("useTenant fora do TenantProvider");
  return c;
}

/** Empresa ativa garantida (as páginas só renderizam quando existe). */
export function useActiveTenant(): Tenant {
  const { tenant } = useTenant();
  if (!tenant) throw new Error("Sem empresa ativa");
  return tenant;
}

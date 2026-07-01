import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Role = "admin_master" | "analista";

export const ROLE_LABEL: Record<Role, string> = {
  admin_master: "Admin Master",
  analista: "Analista",
};

// Lê o papel do usuário autenticado a partir de public.user_roles.
// admin_master tem precedência sobre analista. Papéis legados são mapeados
// para o modelo novo. Fora de sessão, retorna analista como padrão neutro.
export function useRole(): [Role, (r: Role) => void, { authenticated: boolean; loading: boolean }] {
  const [role, setRole] = useState<Role>("analista");
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load(userId: string | null) {
      if (!userId) {
        if (!cancelled) {
          setRole("analista");
          setAuthenticated(false);
          setLoading(false);
        }
        return;
      }
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      if (cancelled) return;
      const roles = (data ?? []).map((r: { role: string }) => r.role);
      const isAdmin =
        roles.includes("admin_master") || roles.includes("admin") || roles.includes("gestor");
      setRole(isAdmin ? "admin_master" : "analista");
      setAuthenticated(true);
      setLoading(false);
    }

    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      load(session?.user.id ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // setRole é no-op — o papel é definido no backend via /usuarios.
  return [role, () => {}, { authenticated, loading }];
}

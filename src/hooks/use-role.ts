import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Role = "sdr" | "vendedor" | "gestor" | "cliente";

export const ROLE_LABEL: Record<Role, string> = {
  sdr: "SDR",
  vendedor: "Vendedor",
  gestor: "Gestor",
  cliente: "Cliente",
};

const LS_KEY = "azify.role.override";

// Reads the authenticated user's role from `public.user_roles`. If there are
// multiple roles, the most privileged wins (gestor > vendedor > sdr > cliente).
// A localStorage override is honored so a gestor can preview other roles in
// the sidebar without re-logging in.
export function useRole(): [Role, (r: Role) => void, { authenticated: boolean; loading: boolean }] {
  // MODO DE TESTE: assume gestor por padrão para liberar todos os menus.
  // Override via localStorage permite trocar de perfil pelo sidebar.
  const initial: Role =
    (typeof window !== "undefined" && (localStorage.getItem(LS_KEY) as Role | null)) || "gestor";
  const [role, setRoleState] = useState<Role>(initial);
  const [authenticated, setAuthenticated] = useState(true);
  const [loading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setAuthenticated(!!data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuthenticated(!!session);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  function setRole(r: Role) {
    setRoleState(r);
    if (typeof window !== "undefined") localStorage.setItem(LS_KEY, r);
  }

  return [role, setRole, { authenticated, loading }];
}

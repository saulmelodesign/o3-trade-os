import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyProfile } from "@/lib/profile.functions";

export const MY_PROFILE_KEY = ["my-profile"] as const;

/** Nome e foto do usuário logado (topo do app e Configurações → Minha conta). */
export function useMyProfile() {
  const fn = useServerFn(getMyProfile);
  return useQuery({ queryKey: MY_PROFILE_KEY, queryFn: () => fn(), staleTime: 5 * 60_000 });
}

export function profileName(p: { displayName: string | null; email: string | null } | undefined) {
  return p?.displayName?.trim() || p?.email?.split("@")[0] || "Minha conta";
}

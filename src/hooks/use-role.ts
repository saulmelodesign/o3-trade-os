export type Role = "sdr" | "vendedor" | "gestor" | "cliente";

export const ROLE_LABEL: Record<Role, string> = {
  sdr: "SDR",
  vendedor: "Vendedor",
  gestor: "Gestor",
  cliente: "Cliente",
};

// Preview em modo admin: role fixo em "gestor" para todos.
export function useRole(): [Role, (r: Role) => void, { authenticated: boolean; loading: boolean }] {
  return ["gestor", () => {}, { authenticated: true, loading: false }];
}

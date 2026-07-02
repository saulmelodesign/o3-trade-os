export type Role = "admin_master" | "analista";

export const ROLE_LABEL: Record<Role, string> = {
  admin_master: "Admin Master",
  analista: "Analista",
};

// MODO DE TESTE: força admin master no preview.
// Reativar leitura do backend antes de publicar com autenticação obrigatória.
export function useRole(): [Role, (r: Role) => void, { authenticated: boolean; loading: boolean }] {
  return ["admin_master", () => {}, { authenticated: true, loading: false }];
}

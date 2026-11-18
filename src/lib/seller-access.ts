// Regras do papel vendedor: só Conversas (com Meu WhatsApp). O servidor e o banco aplicam as mesmas regras.
export const SELLER_HOME = "/conversas";
export function isSellerRole(role: string | null | undefined) { return role === "vendedor"; }
export function sellerCanOpen(path: string) { return path === SELLER_HOME || path.startsWith(SELLER_HOME + "/"); }
/** Tabelas que o vendedor pode ler pela listagem genérica (o banco ainda filtra pela conexão dele). */
export const SELLER_TABLES = ["conversations", "messages", "appointments"] as const;
export function sellerMayList(table: string) { return (SELLER_TABLES as readonly string[]).includes(table); }
/** Gera QR no máximo a cada 15s por conexão. */
export const QR_MIN_INTERVAL_MS = 15_000;
export function qrRenewBlocked(lastQrAt: string | null | undefined, now: number) {
  return !!lastQrAt && now - new Date(lastQrAt).getTime() < QR_MIN_INTERVAL_MS;
}
/** Envio usa a conexão da conversa; sem ela, só a central. Nunca a central para conversa de vendedor. */
export function pickIntegration<T extends { id: string; is_central: boolean }>(list: T[], wantedId: string | null | undefined): T | null {
  if (wantedId) return list.find((i) => i.id === wantedId) ?? null;
  return list.find((i) => i.is_central) ?? null;
}

// Regras do suporte multicanal. Puras e testadas.
export type Destination = "whatsapp_group" | "conversation" | "email";
export type TicketLink = { kind: Destination; ref: string };

/** Resposta exige destino explícito e vinculado ao ticket. Nunca há "responder em todos". */
export function replyTargetError(dest: string | null | undefined, ref: string | null | undefined, links: TicketLink[]): string | null {
  if (!dest || !ref) return "Escolha o destino da resposta";
  if (!["whatsapp_group", "conversation", "email"].includes(dest)) return "Destino inválido";
  if (!links.some((l) => l.kind === dest && l.ref === ref)) return "Este destino não está vinculado ao ticket";
  return null;
}
export const DEST_LABEL: Record<Destination, string> = { whatsapp_group: "Grupo de WhatsApp", conversation: "Conversa privada", email: "E-mail" };
/** Prazo de SLA por prioridade (horas). */
export const SLA_HOURS: Record<string, number> = { urgente: 4, alta: 8, media: 24, baixa: 72 };

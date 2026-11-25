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

/** Comunicado urgente: texto de 1 a 4000 caracteres, grupos sem repetição (até 200),
 * envios espaçados para o número não ser bloqueado por rajada. */
export const URGENT_GAP_SECONDS = 8;
export function urgentNoticePlan(chatKeys: string[], text: string, now = Date.now()): { error: string } | { text: string; sends: { chatKey: string; runAt: string }[] } {
  const body = (text ?? "").trim();
  if (!body) return { error: "Escreva a mensagem do comunicado" };
  if (body.length > 4000) return { error: "Mensagem longa demais (máximo 4000 caracteres)" };
  const keys = [...new Set((chatKeys ?? []).map((k) => k.trim()).filter(Boolean))];
  if (!keys.length) return { error: "Selecione pelo menos um grupo" };
  if (keys.length > 200) return { error: "Selecione no máximo 200 grupos" };
  return { text: body, sends: keys.map((chatKey, i) => ({ chatKey, runAt: new Date(now + i * URGENT_GAP_SECONDS * 1000).toISOString() })) };
}

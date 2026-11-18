// Regras puras do e-mail de teste (Resend, modo teste). Sem segredos aqui.
export const EMAIL_TEST_FROM = "Azify <onboarding@resend.dev>";
export const EMAIL_TEST_TO = "azifymarketing@gmail.com";
export const EMAIL_TEST_SUBJECT = "Azify · teste de conexão Resend";
export const EMAIL_TEST_TEXT = "Sua conexão de teste de e-mail da Azify foi configurada. Este envio é apenas de validação.";
export const EMAIL_TEST_HTML = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111"><h2 style="margin:0 0 12px">Azify</h2><p>${EMAIL_TEST_TEXT}</p></div>`;
export const EMAIL_ADMIN_ROLES: ("admin")[] = ["admin"];
export const EMAIL_MIN_INTERVAL_MS = 60_000;
export const EMAIL_MAX_PER_HOUR = 5;

/** Só o destinatário fixo é aceito, qualquer outro é recusado. */
export function assertAllowedRecipient(to: unknown): string {
  const v = String(to ?? "").trim().toLowerCase();
  if (v !== EMAIL_TEST_TO) throw new Error("Destinatário não permitido no modo teste");
  return v;
}

export function validAttemptKey(k: unknown): string {
  const v = String(k ?? "");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(v)) throw new Error("Tentativa inválida");
  return v;
}

/** Recebe horários (ms) dos envios recentes e diz se pode enviar agora. */
export function rateLimitError(recent: number[], now: number): string | null {
  const lastHour = recent.filter((t) => now - t < 3_600_000);
  if (lastHour.some((t) => now - t < EMAIL_MIN_INTERVAL_MS)) return "Aguarde 1 minuto entre testes";
  if (lastHour.length >= EMAIL_MAX_PER_HOUR) return `Limite de ${EMAIL_MAX_PER_HOUR} testes por hora atingido`;
  return null;
}

import { describe, it, expect } from "vitest";
import { assertAllowedRecipient, rateLimitError, validAttemptKey, EMAIL_ADMIN_ROLES } from "../email-core";

describe("e-mail de teste", () => {
  it("aceita só azifymarketing@gmail.com", () => {
    expect(assertAllowedRecipient("AzifyMarketing@gmail.com ")).toBe("azifymarketing@gmail.com");
    expect(() => assertAllowedRecipient("outro@gmail.com")).toThrow();
    expect(() => assertAllowedRecipient(undefined)).toThrow();
  });
  it("só admin pode enviar", () => { expect(EMAIL_ADMIN_ROLES).toEqual(["admin"]); });
  it("exige chave de tentativa válida", () => {
    expect(validAttemptKey("123e4567-e89b-12d3-a456-426614174000")).toBeTruthy();
    expect(() => validAttemptKey("x")).toThrow();
  });
  it("limita 1 por minuto e 5 por hora", () => {
    const now = 10_000_000;
    expect(rateLimitError([], now)).toBeNull();
    expect(rateLimitError([now - 30_000], now)).toMatch(/1 minuto/);
    expect(rateLimitError([1, 2, 3, 4, 5].map((i) => now - i * 300_000), now)).toMatch(/5 testes/);
    expect(rateLimitError([now - 3_700_000, now - 120_000], now)).toBeNull();
  });
});

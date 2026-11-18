import { describe, it, expect } from "vitest";
import { emailEligibility, transactionalPromoError, sanitizeEmailHtml, renderVars, verifySvix, nextEmailStatus, sendBlockReason, mapResendEvent, suggestEmails } from "../email-core";

const optIn = [{ channel: "email", purpose: "marketing", status: "opt_in" }];
describe("elegibilidade", () => {
  it("marketing exige aceite explícito", () => {
    expect(emailEligibility({ kind: "marketing", email: "a@b.co", prefs: [], suppressed: null })).toEqual({ ok: false, reason: "sem aceite de marketing" });
    expect(emailEligibility({ kind: "marketing", email: "a@b.co", prefs: optIn, suppressed: null }).ok).toBe(true);
  });
  it("descadastrado, devolvido e reclamação ficam fora", () => {
    expect(emailEligibility({ kind: "marketing", email: "a@b.co", prefs: optIn, suppressed: "descadastro" }).ok).toBe(false);
    expect(emailEligibility({ kind: "transacional", email: "a@b.co", prefs: [], suppressed: "devolucao" }).ok).toBe(false);
    expect(emailEligibility({ kind: "transacional", email: "a@b.co", prefs: [], suppressed: "reclamacao" }).ok).toBe(false);
  });
  it("transacional vai para descadastrado de marketing, mas sem promoção", () => {
    expect(emailEligibility({ kind: "transacional", email: "a@b.co", prefs: [], suppressed: "descadastro" }).ok).toBe(true);
    expect(transactionalPromoError("Reunião confirmada", "Aproveite 30% de desconto")).not.toBeNull();
    expect(transactionalPromoError("Reunião confirmada", "Até amanhã")).toBeNull();
  });
});
describe("conteúdo", () => {
  it("remove scripts, handlers e javascript:", () => {
    const out = sanitizeEmailHtml('<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:alert(1)">b</a><form><input></form>');
    expect(out).not.toMatch(/script|onclick|javascript:|<form|<input/i);
  });
  it("só variáveis permitidas, escapadas", () => expect(renderVars("{{nome}} {{senha}}", { nome: "<b>Ana</b>" })).toBe("&lt;b&gt;Ana&lt;/b&gt; "));
});
describe("webhook", () => {
  it("assinatura svix válida passa e inválida falha", async () => {
    const secret = "whsec_" + btoa("chave-de-teste-123");
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("chave-de-teste-123"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("msg_1.1700000000.{}")))));
    expect(await verifySvix(secret, { id: "msg_1", timestamp: "1700000000", signature: `v1,${sig}` }, "{}", 1700000010)).toBe(true);
    expect(await verifySvix(secret, { id: "msg_1", timestamp: "1700000000", signature: "v1,errada" }, "{}", 1700000010)).toBe(false);
    expect(await verifySvix(secret, { id: "msg_1", timestamp: "1700000000", signature: `v1,${sig}` }, "{}", 1700009999)).toBe(false);
  });
  it("status não regride e devolução bloqueia", () => {
    expect(nextEmailStatus("entregue", "aceito")).toBe("entregue");
    expect(mapResendEvent("email.bounced")).toEqual({ status: "devolvido", suppress: "devolucao" });
  });
});
describe("domínio e sugestões", () => {
  it("sem domínio verificado, cliente real bloqueado e teste liberado", () => {
    expect(sendBlockReason({ domainVerified: false, to: "cliente@empresa.com" })).toMatch(/bloqueado/);
    expect(sendBlockReason({ domainVerified: false, to: "azifymarketing@gmail.com" })).toBeNull();
  });
  it("sugestões têm motivo e origem", () => {
    const s = suggestEmails([{ kind: "material", at: new Date().toISOString(), label: "Guia" }]);
    expect(s[0]).toMatchObject({ purpose: "material_solicitado", kind: "transacional", source: "Landing page" });
  });
});

import { replyTargetError } from "../support-core";
describe("suporte", () => {
  const links = [{ kind: "whatsapp_group" as const, ref: "g1" }, { kind: "email" as const, ref: "a@b.co" }];
  it("resposta sem destino é recusada", () => expect(replyTargetError(null, null, links)).toMatch(/destino/));
  it("destino não vinculado é recusado", () => expect(replyTargetError("conversation", "c9", links)).toMatch(/não está vinculado/));
  it("destino vinculado passa", () => expect(replyTargetError("email", "a@b.co", links)).toBeNull());
});

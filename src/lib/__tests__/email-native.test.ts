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

import { campaignMetrics, pct } from "../email-core";
describe("métricas de campanha", () => {
  it("conta abertura por clique, devolução, spam e descadastro; ignora suprimidos nas taxas", () => {
    const m = campaignMetrics([
      { campaign_id: "c", status: "entregue", opened_at: "x" },
      { campaign_id: "c", status: "entregue", clicked_at: "x" },
      { campaign_id: "c", status: "devolvido" },
      { campaign_id: "c", status: "reclamacao", opened_at: "x", unsubscribed_at: "x" },
      { campaign_id: "c", status: "suprimido" },
      { campaign_id: "c", status: "rascunho" },
      { campaign_id: null, status: "entregue" },
    ]).c;
    expect(m).toEqual({ recipients: 5, sent: 4, opened: 3, clicked: 1, bounced: 1, spam: 1, unsubscribed: 1, skipped: 1 });
    expect(pct(3, 4)).toBe("75%");
    expect(pct(0, 0)).toBe("—");
  });
});

import { cleanBrand, contrastRatio, renderSimpleEmail, DEFAULT_BRAND } from "../email-core";
describe("marca nos e-mails", () => {
  it("sem marca salva mantém o padrão; valores inválidos caem no padrão", () => {
    expect(cleanBrand(undefined)).toEqual(DEFAULT_BRAND);
    const b = cleanBrand({ primaryColor: "red", logoUrl: "http://x.com/a.png", siteUrl: "javascript:alert(1)", companyName: "  ACME  ", social: [{ label: "IG", url: "ftp://x" }, { label: "Site", url: "https://acme.com" }] });
    expect(b.primaryColor).toBe(DEFAULT_BRAND.primaryColor);
    expect(b.logoUrl).toBe(DEFAULT_BRAND.logoUrl);
    expect(b.siteUrl).toBe(DEFAULT_BRAND.siteUrl);
    expect(b.companyName).toBe("ACME");
    expect(b.social).toEqual([{ label: "Site", url: "https://acme.com" }]);
  });
  it("aplica cores e textos da marca e escapa HTML", () => {
    const h = renderSimpleEmail({ text: "oi" }, "", { brand: cleanBrand({ companyName: "<b>X</b>", primaryColor: "#112233", signature: "Time X", tagline: "" }) });
    expect(h).toContain('bgcolor="#112233"');
    expect(h).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(h).toContain("Time X");
    expect(h).not.toContain("grupo Azimut");
  });
  it("cor secundária pinta o título de ajuda; sem valor salvo usa o azul padrão", () => {
    expect(cleanBrand({ secondaryColor: "azul" }).secondaryColor).toBe("#183c8e");
    const h = renderSimpleEmail({ text: "oi" }, "", { brand: cleanBrand({ secondaryColor: "#0A3D91" }) });
    expect(h).toContain('color:#0a3d91">Precisa de ajuda?');
  });
  it("contraste", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBe(21);
    expect(contrastRatio("#ffffff", "#2859eb")).toBeGreaterThan(4.5);
    expect(contrastRatio("#ffffff", "#ffd400")).toBeLessThan(4.5);
  });
});

import { evaluateEmailDns, senderDomain, deliverabilityHeaders } from "../email-core";
describe("entregabilidade", () => {
  it("domínio completo fica verde; DMARC p=none vira aviso", () => {
    const r = evaluateEmailDns("o3trade.com", { rootTxt: ["v=spf1 include:_spf.google.com ~all"], sendTxt: ["v=spf1 include:amazonses.com ~all"], sendMx: ["10 feedback-smtp.sa-east-1.amazonses.com."], dkimTxt: ["p=MIGfMA0GCSq"], dmarcTxt: ["v=DMARC1; p=none; rua=mailto:x@o3trade.com"] });
    expect(r.map((c) => [c.key, c.state])).toEqual([["spf", "ok"], ["bounce", "ok"], ["dkim", "ok"], ["dmarc", "warn"]]);
  });
  it("reconhece envio e retorno autenticados pelo Resend Forge", () => {
    const r = evaluateEmailDns("o3trade.com", { rootTxt: [], sendTxt: [], sendMx: [], sendCname: ["send.forge.rmta.net."], rsendCname: ["rsend-sae1.forge.rmta.net."], dkimTxt: ["p=MIGfMA0GCSq"], dmarcTxt: ["v=DMARC1; p=quarantine"] });
    expect(r.map((c) => [c.key, c.state])).toEqual([["spf", "ok"], ["bounce", "ok"], ["dkim", "ok"], ["dmarc", "ok"]]);
    expect(r[0].label).toBe("Envio (Forge)");
  });
  it("faltando tudo, explica o que criar", () => {
    const r = evaluateEmailDns("x.com", { rootTxt: ["v=spf1 a ~all", "v=spf1 mx ~all"], sendTxt: [], sendMx: [], dkimTxt: [], dmarcTxt: [] });
    expect(r.every((c) => c.state === "fail")).toBe(true);
    expect(r[0].detail).toContain("2 registros SPF");
    expect(r.find((c) => c.key === "dmarc")?.fix).toContain("_dmarc.x.com");
  });
  it("lê o domínio do remetente e monta cabeçalhos", () => {
    expect(senderDomain("O3 Trade <noreply@o3trade.com>")).toBe("o3trade.com");
    expect(senderDomain("sem email")).toBeNull();
    expect(deliverabilityHeaders("transacional", "r1", "https://u")).toEqual({ "X-Entity-Ref-ID": "r1" });
    expect(deliverabilityHeaders("marketing", "r1", "https://u")["List-Unsubscribe"]).toBe("<https://u>");
  });
});

import { describe, it, expect, vi } from "vitest";
import { buildIcs, icsEscape, inviteActionKey, planDelivery, saoPauloToUtc, googleCalendarUrl } from "../ics";
import { isSellerRole, pickIntegration, qrRenewBlocked, sellerCanOpen, sellerMayList } from "../seller-access";

const central = { id: "central", is_central: true };
const sellerA = { id: "a", is_central: false };
const sellerB = { id: "b", is_central: false };

describe("(a) vendedor A não chega em B nem na Gabi", () => {
  it("envio usa só a conexão da conversa", () => {
    expect(pickIntegration([central, sellerA, sellerB], "a")?.id).toBe("a");
    expect(pickIntegration([central, sellerA, sellerB], "b")?.id).toBe("b");
  });
  it("listagem genérica só libera conversas, mensagens e agendamentos", () => {
    for (const t of ["contacts", "deals", "outbox", "webhook_events", "campaigns"]) expect(sellerMayList(t)).toBe(false);
    for (const t of ["conversations", "messages", "appointments"]) expect(sellerMayList(t)).toBe(true);
  });
});

describe("(b) só Conversas para o vendedor; admin preservado", () => {
  it("rotas", () => {
    expect(sellerCanOpen("/conversas")).toBe(true);
    for (const p of ["/visao-geral", "/crm", "/agenda", "/configuracoes", "/comunidade", "/conversas-x"]) expect(sellerCanOpen(p)).toBe(false);
    expect(isSellerRole("vendedor")).toBe(true);
    expect(isSellerRole("admin")).toBe(false);
  });
});

describe("(c) QR e instância ausente", () => {
  it("instância ausente não cai na central", () => {
    expect(pickIntegration([central, sellerA], "inexistente")).toBeNull();
  });
  it("renovação do QR limitada a 15s", () => {
    const now = Date.now();
    expect(qrRenewBlocked(new Date(now - 5000).toISOString(), now)).toBe(true);
    expect(qrRenewBlocked(new Date(now - 20000).toISOString(), now)).toBe(false);
    expect(qrRenewBlocked(null, now)).toBe(false);
  });
});

const base = { uid: "11111111-2222-3333-4444-555555555555@o3-trade-os", sequence: 0, start: new Date("2026-11-20T17:00:00Z"), end: new Date("2026-11-20T17:30:00Z"), stamp: new Date("2026-11-18T12:00:00Z"), title: "Reunião" };

describe("(d) nenhuma chamada de calendário externo", () => {
  it("gerar convite não faz requisição", () => {
    const spy = vi.spyOn(globalThis, "fetch");
    buildIcs(base); googleCalendarUrl(base);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("(e) .ics válido, mesmo UID, versão sobe, sem injeção", () => {
  it("estrutura", () => {
    const ics = buildIcs(base);
    expect(ics).toContain("METHOD:PUBLISH\r\n");
    expect(ics).toContain("DTSTART:20261120T170000Z");
    expect(ics).toContain("DTEND:20261120T173000Z");
    expect(ics).not.toMatch(/ORGANIZER|ATTENDEE|RSVP/);
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("remarcação mantém UID e sobe SEQUENCE", () => {
    const v2 = buildIcs({ ...base, sequence: 1, start: new Date("2026-11-21T17:00:00Z"), end: new Date("2026-11-21T18:00:00Z") });
    expect(v2).toContain(`UID:${base.uid}`);
    expect(v2).toContain("SEQUENCE:1");
  });
  it("bloqueia injeção de propriedades", () => {
    const ics = buildIcs({ ...base, title: "Oi\r\nATTENDEE:mailto:x@y.com", description: "a;b,c\nBEGIN:VALARM" });
    expect(ics).not.toMatch(/\r\nATTENDEE:/);
    expect(ics).not.toMatch(/\r\nBEGIN:VALARM/);
    expect(icsEscape("a;b,c\\")).toBe("a\\;b\\,c\\\\");
  });
  it("duração positiva obrigatória", () => {
    expect(() => buildIcs({ ...base, end: base.start })).toThrow();
  });
  it("fuso de São Paulo vira UTC", () => {
    expect(saoPauloToUtc("2026-11-20", "14:00").toISOString()).toBe("2026-11-20T17:00:00.000Z");
  });
});

describe("(f) idempotência por versão/destinatário/canal/tipo", () => {
  it("chaves", () => {
    const k = inviteActionKey("ap", 1, "cliente", "whatsapp", "convite");
    expect(inviteActionKey("ap", 1, "cliente", "whatsapp", "convite")).toBe(k);
    expect(inviteActionKey("ap", 2, "cliente", "whatsapp", "remarcacao")).not.toBe(k);
    expect(inviteActionKey("ap", 1, "vendedor", "whatsapp", "convite")).not.toBe(k);
  });
});

describe("(g) e-mail bloqueado não derruba WhatsApp", () => {
  const opts = { allowedEmail: "azifymarketing@gmail.com", whatsappAvailable: true };
  it("cliente real fica bloqueado", () => {
    expect(planDelivery("email", "cliente@empresa.com", opts).status).toBe("bloqueado");
    expect(planDelivery("email", "azifymarketing@gmail.com", opts).status).toBe("pendente");
    expect(planDelivery("whatsapp", "5511999990001", opts).status).toBe("pendente");
    expect(planDelivery("email", null, opts).status).toBe("pendencia");
  });
});

describe("(h) Gabi central preservada", () => {
  it("sem conversa definida, usa a central", () => {
    expect(pickIntegration([sellerA, central], null)?.id).toBe("central");
  });
});

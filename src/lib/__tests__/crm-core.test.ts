import { describe, it, expect } from "vitest";
import { normalizePhone, normalizeEmail, isAddressComplete, missingAddressFields, periodSince } from "../crm-core";

describe("identidades sem duplicar", () => {
  it("telefones formatados diferentes viram o mesmo valor", () => {
    expect(normalizePhone("(11) 90000-1001")).toBe("5511900001001");
    expect(normalizePhone("+55 11 90000-1001")).toBe("5511900001001");
  });
  it("e-mail é comparado sem maiúsculas", () => {
    expect(normalizeEmail(" Mariana@Example.com ")).toBe("mariana@example.com");
    expect(normalizeEmail("invalido")).toBeNull();
  });
});

describe("endereço de entrega", () => {
  const full = { recipient: "Ana", postal_code: "01310-100", street: "Av. Paulista", number: "1000", district: "Bela Vista", city: "São Paulo", state: "SP", country: "Brasil" };
  it("só confirma completo", () => {
    expect(isAddressComplete(full)).toBe(true);
    expect(isAddressComplete({ ...full, number: "" })).toBe(false);
    expect(missingAddressFields({ ...full, city: " " })).toEqual(["city"]);
  });
  it("complemento e instruções são opcionais", () => {
    expect(isAddressComplete({ ...full, complement: "", instructions: "" })).toBe(true);
  });
});

describe("período", () => {
  it("30 dias volta 30 dias", () => {
    const now = new Date("2026-11-17T12:00:00Z");
    expect(periodSince("30d", now)).toBe("2026-10-18T12:00:00.000Z");
    expect(periodSince("all", now)).toBeNull();
  });
});

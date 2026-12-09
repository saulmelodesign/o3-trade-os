import { describe, expect, it } from "vitest";
import {
  NATIVE_PROPERTIES, PRESET_PROPERTIES, cleanPropertyValue, displayPropertyValue, domainFrom, lifecycleKey,
  missingForStage, parseDateTimeLoose, parseNumberBR, slugKey, ufFrom, validCnpj,
} from "../crm-properties-core";

const opts = (xs: string[]) => xs.map((x, i) => ({ internal_name: `o${i}`, label: x }));

describe("catálogo da planilha", () => {
  it("catálogo padrão: 19 campos de contato, 25 de negócio e 3 de empresa, sem campos de integração externa", () => {
    const count = (e: "contact" | "deal" | "company") => PRESET_PROPERTIES.filter((p) => p.entity === e).length;
    expect(count("contact")).toBe(19);
    expect(count("deal")).toBe(25);
    expect(count("company")).toBe(3);
    const keys = [...PRESET_PROPERTIES.map((p) => p.key), ...Object.values(NATIVE_PROPERTIES).flat().map((n) => n.key)];
    expect(keys.filter((k) => k.startsWith("hs_") || k === "hubspot_id")).toEqual([]);
  });
  it("chaves únicas por objeto e listas com opções", () => {
    for (const e of ["contact", "deal", "company"]) {
      const keys = PRESET_PROPERTIES.filter((p) => p.entity === e).map((p) => p.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
    for (const p of PRESET_PROPERTIES) if (p.type === "select" || p.type === "multiselect") expect(p.options?.length).toBeGreaterThan(0);
    // limites do banco: rótulo do campo e da opção até 120 caracteres, chave até 64
    for (const p of PRESET_PROPERTIES) { expect(p.label.length).toBeLessThanOrEqual(120); expect(p.key.length).toBeLessThanOrEqual(64); for (const o of p.options ?? []) expect(o.length).toBeLessThanOrEqual(120); }
  });
});

describe("cleanPropertyValue", () => {
  it("normaliza números, moeda, datas e sim/não", () => {
    expect(cleanPropertyValue({ label: "V", type: "currency" }, "R$ 25.000,50")).toEqual(["25000.5"]);
    expect(cleanPropertyValue({ label: "V", type: "number" }, "1000")).toEqual(["1000"]);
    expect(cleanPropertyValue({ label: "D", type: "date" }, "2027-02-01 00:00:00")).toEqual(["2027-02-01"]);
    expect(cleanPropertyValue({ label: "D", type: "date" }, "18/11/2026")).toEqual(["2026-11-18"]);
    expect(cleanPropertyValue({ label: "B", type: "boolean" }, "Sim")).toEqual(["true"]);
    expect(cleanPropertyValue({ label: "B", type: "boolean" }, "false")).toEqual(["false"]);
    expect(cleanPropertyValue({ label: "T", type: "text" }, "  ")).toEqual([]);
  });
  it("casa opções sem acento, caixa ou espaço duplo, e separa múltiplas por ;", () => {
    const f = { label: "P", type: "multiselect" as const, options: opts(["Banking Core | BaaS - Conta e Pix", "Cartão Pré-pago"]) };
    expect(cleanPropertyValue(f, "Banking Core |  BaaS  - Conta e Pix; cartao pre-pago")).toEqual(["o0", "o1"]);
    expect(() => cleanPropertyValue({ ...f, type: "select" }, "Outro")).toThrow(/não existe/);
  });
  it("valida CNPJ e telefone", () => {
    expect(validCnpj("11.222.333/0001-81")).toBe(true);
    expect(validCnpj("00000000000000")).toBe(false);
    expect(() => cleanPropertyValue({ label: "C", type: "cnpj" }, "000")).toThrow();
    expect(cleanPropertyValue({ label: "C", type: "cnpj" }, "11222333000181")).toEqual(["11222333000181"]);
    expect(cleanPropertyValue({ label: "W", type: "phone" }, " +5511925107744")).toEqual(["+5511925107744"]);
    expect(cleanPropertyValue({ label: "W", type: "phone" }, "(11) 92510-7744")).toEqual(["+5511925107744"]);
  });
});

describe("apoio à importação", () => {
  it("datas sem fuso em hora de São Paulo", () => {
    expect(parseDateTimeLoose("2026-11-28 18:33:00")).toBe("2026-11-28T21:33:00.000Z");
  });
  it("números no formato brasileiro e americano", () => {
    expect(parseNumberBR("1.500.000")).toBe(1500000);
    expect(parseNumberBR("3.24")).toBe(3.24);
    expect(parseNumberBR("abc")).toBeNull();
  });
  it("UF, domínio, fase do ciclo e chave interna", () => {
    expect(ufFrom("Sao Paulo")).toBe("SP");
    expect(ufFrom("rs")).toBe("RS");
    expect(ufFrom("Distrito de Santarem")).toBeNull();
    expect(domainFrom("https://www.banj.com.br/get-started/?x=1")).toBe("banj.com.br");
    expect(lifecycleKey("Oportunidade")).toBe("oportunidade");
    expect(lifecycleKey("SQL")).toBe("sql");
    expect(slugKey("Projeção de TPV mensal")).toBe("projecao_de_tpv_mensal");
  });
  it("exibe valores e aponta campos exigidos na etapa", () => {
    expect(displayPropertyValue({ label: "C", type: "cnpj" }, ["11222333000181"])).toBe("11.222.333/0001-81");
    expect(displayPropertyValue({ label: "B", type: "boolean" }, ["true"])).toBe("Sim");
    expect(displayPropertyValue({ label: "T", type: "text" }, [])).toBe("--");
    const fields = [{ id: "a", label: "CNPJ", required_stage_ids: ["s1"], archived: false }, { id: "b", label: "X", required_stage_ids: [], archived: false }];
    expect(missingForStage(fields, {}, "s1").map((f) => f.id)).toEqual(["a"]);
    expect(missingForStage(fields, { a: ["1"] }, "s1")).toEqual([]);
  });
});

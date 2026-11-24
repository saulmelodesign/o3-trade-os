import { describe, it, expect } from "vitest";
import { fieldError, missingRequirements, numberOrNull, type ProcessField } from "../process-core";
import { formatBRL } from "../crm-core";
import {
  weightedForecast,
  periodRange,
  dealInPeriod,
  partialSum,
  type FDeal,
} from "../forecast-core";
const field = (p: Partial<ProcessField> = {}): ProcessField => ({
  id: "a",
  key: "campo",
  label: "Campo",
  type: "text",
  options: [],
  required_create: false,
  required_stages: ["analise"],
  validation: {},
  archived: false,
  position: 0,
  ...p,
});
describe("validação de processos", () => {
  it("rascunho pode ser incompleto, mas a entrada na etapa exige o campo", () => {
    expect(missingRequirements([field()], {}, "inicio", [], [])).toEqual([]);
    expect(missingRequirements([field()], {}, "analise", [], [])).toEqual(["Campo"]);
  });
  it("campos exigidos na criação são independentes dos de etapa", () => {
    expect(
      missingRequirements([field({ required_create: true })], {}, "inicio", [], [], true),
    ).toEqual(["Campo"]);
    expect(missingRequirements([field()], {}, "analise", [], [], true)).toEqual([]);
  });
  it("false e zero são preenchidos", () => {
    expect(
      missingRequirements([field({ type: "boolean" })], { campo: false }, "analise", [], []),
    ).toEqual([]);
    expect(
      missingRequirements([field({ type: "money" })], { campo: 0 }, "analise", [], []),
    ).toEqual([]);
  });
  it("arquivo obrigatório e tarefa impedem avanço até conclusão", () => {
    const f = field({ type: "document" });
    const task = { title: "Revisar", done: false, required_stages: ["analise"] };
    expect(missingRequirements([f], {}, "analise", [], [task])).toEqual([
      "Campo",
      "Tarefa: Revisar",
    ]);
    expect(
      missingRequirements([f], {}, "analise", [{ field_id: "a" }], [{ ...task, done: true }]),
    ).toEqual([]);
  });
  it("condição não correspondida e campo arquivado não bloqueiam", () => {
    const f = field({ validation: { when: { key: "tipo", equals: "PJ" } } });
    expect(missingRequirements([f], {}, "analise", [], [])).toEqual([]);
    expect(missingRequirements([f], { tipo: "PJ" }, "analise", [], [])).toEqual(["Campo"]);
    expect(missingRequirements([field({ archived: true })], {}, "analise", [], [])).toEqual([]);
  });
  it("rejeita opção inexistente, números fora dos limites e e-mail inválido", () => {
    expect(fieldError(field({ type: "select", options: ["Sim"] }), "Talvez")).toMatch(/opção/);
    expect(fieldError(field({ type: "number", validation: { min: 1, max: 5 } }), 0)).toMatch(
      /mínimo/,
    );
    expect(fieldError(field({ type: "email" }), "x")).toMatch(/e-mail/);
  });
  it("rejeita data inexistente e número como texto", () => {
    expect(fieldError(field({ type: "date" }), "2026-02-30")).toMatch(/data/);
    expect(fieldError(field({ type: "number" }), "0")).toMatch(/número/);
  });
  it("múltipla seleção exige opções conhecidas", () => {
    expect(fieldError(field({ type: "multiselect", options: ["A", "B"] }), ["A", "B"])).toBeNull();
    expect(fieldError(field({ type: "multiselect", options: ["A"] }), ["C"])).toMatch(/opção/);
  });
});
describe("valores financeiros ausentes", () => {
  it("preserva zero; limpar um campo produz null", () => {
    expect(numberOrNull("")).toBeNull();
    expect(numberOrNull("  ")).toBeNull();
    expect(numberOrNull(0)).toBe(0);
    expect(numberOrNull("0")).toBe(0);
    expect(() => numberOrNull(false)).toThrow();
    expect(() => numberOrNull(-1)).toThrow();
    expect(() => numberOrNull("abc")).toThrow();
  });
  it("exibe traço para não informado, e moeda para zero", () => {
    expect(formatBRL(null)).toBe("—");
    expect(formatBRL(undefined)).toBe("—");
    expect(formatBRL(0)).toContain("0");
  });
  it("forecast indica valores e probabilidades ausentes sem inventar zero", () => {
    const base: FDeal = {
      id: "1",
      status: "aberto",
      amount: null,
      setup: null,
      mrr: null,
      probability: 50,
      expected: "2026-11-24",
      closed: null,
    };
    expect(weightedForecast([base], periodRange("quarter", "2026-11-24"))).toMatchObject({
      sum: 0,
      missingAmount: 1,
      filled: 0,
    });
    expect(
      weightedForecast([{ ...base, amount: 0 }], periodRange("quarter", "2026-11-24")),
    ).toMatchObject({ sum: 0, missingAmount: 0, filled: 1 });
  });
  it("fechamentos no fim do mês e trimestre têm limite exclusivo", () => {
    const base: FDeal = {
      id: "1",
      status: "aberto",
      amount: 0,
      setup: null,
      mrr: null,
      probability: 50,
      expected: "2026-12-31",
      closed: null,
    };
    expect(dealInPeriod(base, periodRange("month", "2026-11-24"))).toBe(false);
    expect(dealInPeriod(base, periodRange("quarter", "2026-11-24"))).toBe(true);
    expect(
      dealInPeriod({ ...base, expected: "2027-01-01" }, periodRange("quarter", "2026-11-24")),
    ).toBe(false);
    expect(partialSum([null, 0])).toMatchObject({ filled: 1, partial: true });
  });
});

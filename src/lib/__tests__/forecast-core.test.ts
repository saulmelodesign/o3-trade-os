import { describe, it, expect } from "vitest";
import { todayInTz, periodRange, partialSum, weightedForecast, goalStats, dealInPeriod, dealAlerts, memberChangeError, type FDeal } from "../forecast-core";

const d = (o: Partial<FDeal>): FDeal => ({ id: "x", status: "aberto", amount: 100, setup: null, mrr: null, probability: 50, expected: "2026-11-20", closed: null, ...o });

describe("trimestres no fuso da empresa", () => {
  it("31/12 23h em São Paulo ainda é 4º tri; próximo é 1º tri do ano seguinte", () => {
    const today = todayInTz("America/Sao_Paulo", new Date("2027-01-01T02:00:00Z"));
    expect(today).toBe("2026-12-31");
    expect(periodRange("quarter", today)).toMatchObject({ start: "2026-10-01", end: "2027-01-01", quarter: 4 });
    expect(periodRange("next_quarter", today)).toMatchObject({ start: "2027-01-01", end: "2027-04-01", year: 2027, quarter: 1 });
  });
  it("mês de dezembro termina em 1º de janeiro", () => {
    expect(periodRange("month", "2026-12-10")).toMatchObject({ start: "2026-12-01", end: "2027-01-01" });
  });
});

describe("somas", () => {
  it("vazio não é zero", () => {
    expect(partialSum([10, null, 0])).toEqual({ sum: 10, filled: 2, total: 3, partial: true });
    expect(partialSum([0, 0])).toMatchObject({ filled: 2, partial: false });
  });
  it("ponderado só de abertos no período", () => {
    const r = { start: "2026-10-01", end: "2027-01-01" };
    const res = weightedForecast([d({ amount: 1000, probability: 30 }), d({ status: "ganho", closed: "2026-11-01" }), d({ expected: "2027-02-01" }), d({ probability: null })], r);
    expect(res).toEqual({ sum: 300, missingProb: 1, missingAmount:0, filled:1 });
  });
});

describe("meta", () => {
  it("sem meta, sem divisão", () => expect(goalStats(null, 10, 50)).toEqual({ gap: null, pct: null, coverage: null }));
  it("meta atingida não tem cobertura", () => expect(goalStats(100, 150, 50)).toEqual({ gap: 0, pct: 150, coverage: null }));
  it("lacuna e cobertura", () => expect(goalStats(100, 40, 120)).toEqual({ gap: 60, pct: 40, coverage: 2 }));
});

describe("período e pendências", () => {
  const r = { start: "2026-10-01", end: "2027-01-01" };
  it("ganho sem data efetiva fica fora do trimestre e vira alerta", () => {
    const g = d({ status: "ganho", closed: null });
    expect(dealInPeriod(g, r)).toBe(false);
    expect(dealAlerts({ ...g, nextStep: null, contactsCount: 1, source: null }, "2026-11-18")).toEqual(["fechado_sem_data"]);
  });
  it("perdido conta pela data efetiva", () => expect(dealInPeriod(d({ status: "perdido", closed: "2026-12-31", expected: "2026-01-01" }), r)).toBe(true));
});

describe("último administrador", () => {
  const ms = [{ id: "a", user_id: "u1", role: "admin", status: "active" }, { id: "b", user_id: "u2", role: "gestor", status: "active" }];
  it("não rebaixa o último admin", () => expect(memberChangeError(ms, "a", { role: "gestor" }, "u2")).toMatch(/pelo menos um/));
  it("não suspende a si mesmo", () => expect(memberChangeError([...ms, { id: "c", user_id: "u3", role: "admin", status: "active" }], "a", { status: "disabled" }, "u1")).toMatch(/próprio/));
  it("com outro admin, pode", () => expect(memberChangeError([...ms, { id: "c", user_id: "u3", role: "admin", status: "active" }], "a", { role: "gestor" }, "u3")).toBeNull());
});

import { generatePassword, PASSWORD_ALPHABET } from "../forecast-core";
describe("senha automática", () => {
  it("14 caracteres do alfabeto sem ambíguos e diferentes a cada chamada", () => {
    const a = generatePassword(), b = generatePassword();
    expect(a).toHaveLength(14);
    expect([...a].every((c) => PASSWORD_ALPHABET.includes(c))).toBe(true);
    expect(a).not.toMatch(/[0O1lI]/);
    expect(a).not.toBe(b);
  });
});

import { describe, expect, it } from "vitest";
import { gaugeAngle, gaugeTicks, goalPct, niceStep, shortMoney } from "../gauge-core";
describe("medidor de meta", () => {
  it("marcas redondas como no print (meta 480 mil → 0..500 mil de 100 em 100)", () => {
    expect(niceStep(480000)).toBe(200000);
    expect(gaugeTicks(480000, 102000, 5)).toEqual([0, 100000, 200000, 300000, 400000, 500000]);
    expect(gaugeTicks(240000, 55000, 5)).toEqual([0, 50000, 100000, 150000, 200000, 250000]);
    expect(gaugeTicks(0, 0)).toEqual([0]);
  });
  it("realizado acima da meta amplia a escala", () => {
    const t = gaugeTicks(100, 180, 4);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(180);
  });
  it("ângulo e percentual", () => {
    expect(gaugeAngle(0, 100)).toBe(180);
    expect(gaugeAngle(50, 100)).toBe(90);
    expect(gaugeAngle(500, 100)).toBe(0);
    expect(goalPct(102000, 480000)).toBe(21.3);
    expect(goalPct(55000, 240000)).toBe(22.9);
    expect(goalPct(10, null)).toBeNull();
  });
  it("rótulo curto", () => {
    expect(shortMoney(102000)).toBe("R$ 102 mil");
    expect(shortMoney(480000)).toBe("R$ 480 mil");
    expect(shortMoney(1250000)).toBe("R$ 1,3 mi");
    expect(shortMoney(0)).toBe("R$ 0");
  });
});

import { moodIndex, moodTone } from "../gauge-core";
describe("medidor de humor", () => {
  it("índice 0–100 e faixa", () => {
    expect(moodIndex({ positive: 60, neutral: 30, negative: 10 })).toBe(75);
    expect(moodIndex({ positive: 0, neutral: 0, negative: 100 })).toBe(0);
    expect(moodIndex({ positive: 0, neutral: 0, negative: 0 })).toBeNull();
    expect(moodTone(75).label).toBe("Positivo");
    expect(moodTone(50).label).toBe("Neutro");
    expect(moodTone(20).label).toBe("Negativo");
  });
});

import { moodOf } from "../gauge-core";
describe("rótulo único de humor", () => {
  it("o mesmo para faixa e humor geral", () => {
    expect(moodOf({ positive: 50, neutral: 40, negative: 10 })).toBe("Positivo");
    expect(moodOf({ positive: 20, neutral: 50, negative: 30 })).toBe("Neutro");
    expect(moodOf(null, "Neutro")).toBe("Neutro");
  });
});

import { describe, expect, it } from "vitest";
import { contactFunnel, dailySeries, sdrQuickAddError, workWeek } from "../mvp-insights";

describe("telas no padrão do MVP", () => {
  it("série de 7 dias conta por dia local de São Paulo", () => {
    const now = new Date("2026-11-19T15:00:00Z"); // quinta
    const s = dailySeries({ c: ["2026-11-19T02:00:00Z", "2026-11-19T12:00:00Z", "2026-11-13T12:00:00Z"] }, 7, now);
    expect(s).toHaveLength(7);
    expect(s[6].label).toBe("Qui");
    expect(s[6].values.c).toBe(1); // 02h UTC = 23h do dia 18 em SP
    expect(s[5].values.c).toBe(1);
    expect(s[0].values.c).toBe(1);
  });
  it("funil nunca passa da base", () => {
    expect(contactFunnel({ base: 5, fit: 9, meeting: 2, client: 1 }).map((x) => x.value)).toEqual([5, 5, 2, 1]);
  });
  it("número novo no SDR exige autorização; lead existente não", () => {
    expect(sdrQuickAddError({ existing: false, consent: false, hasPhone: true })).toMatch(/autorização/);
    expect(sdrQuickAddError({ existing: false, consent: true, hasPhone: true })).toBeNull();
    expect(sdrQuickAddError({ existing: true, consent: false, hasPhone: false })).toBeNull();
    expect(sdrQuickAddError({ existing: false, consent: true, hasPhone: false })).toMatch(/número/);
  });
  it("semana útil começa na segunda", () => {
    expect(workWeek("2026-11-19")).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]);
  });
});

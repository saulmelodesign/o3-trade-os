import { describe, expect, it } from "vitest";
import { abSplit, abWinner, cleanAb, cleanSavedList, engagementLabel, engagementScore, matchesSavedList, type ContactFacts } from "../engagement-core";

const now = Date.parse("2026-11-26T12:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 86400000).toISOString();

describe("engajamento", () => {
  it("soma com teto por sinal", () => {
    expect(engagementScore({ opens: 0, clicks: 0, visits: 0, forms: 0, whatsapp: 0 })).toBe(0);
    expect(engagementScore({ opens: 2, clicks: 1, visits: 3, forms: 1, whatsapp: 0 })).toBe(6 + 8 + 6 + 15);
    expect(engagementScore({ opens: 99, clicks: 99, visits: 99, forms: 99, whatsapp: 99 })).toBe(100);
    expect(engagementLabel(70).label).toBe("Quente");
    expect(engagementLabel(30).label).toBe("Morno");
    expect(engagementLabel(5).label).toBe("Frio");
  });
});

describe("listas salvas", () => {
  const f: ContactFacts = { id: "a", lifecycle: "mql", source: "Site", segment: "Varejo", createdAt: daysAgo(3), score: 40, lastOpenAt: daysAgo(10), lastClickAt: null, forms: ["lp-o3-cambio"], pages: ["https://o3trade.com/produtos/pix"] };
  it("todas / qualquer condição", () => {
    const l = cleanSavedList({ name: "MQL engajado", match: "all", conditions: [{ type: "list", ref: "lifecycle:mql" }, { type: "engagement_gte", value: 30 }] })!;
    expect(matchesSavedList(f, l, now)).toBe(true);
    expect(matchesSavedList({ ...f, score: 10 }, l, now)).toBe(false);
    expect(matchesSavedList({ ...f, score: 10 }, { ...l, match: "any" }, now)).toBe(true);
  });
  it("e-mail, formulário, página e data de criação", () => {
    const one = (c: unknown) => matchesSavedList(f, cleanSavedList({ name: "x", conditions: [c] })!, now);
    expect(one({ type: "opened_days", value: 30 })).toBe(true);
    expect(one({ type: "opened_days", value: 7 })).toBe(false);
    expect(one({ type: "clicked_days", value: 30 })).toBe(false);
    expect(one({ type: "form", value: "CAMBIO" })).toBe(true);
    expect(one({ type: "visited", value: "/produtos/pix" })).toBe(true);
    expect(one({ type: "created_days", value: 7 })).toBe(true);
  });
  it("limpa entrada e lista sem condição não traz ninguém", () => {
    expect(cleanSavedList({ name: "" })).toBeNull();
    const l = cleanSavedList({ name: "Vazia", conditions: [{ type: "list", ref: "hack:x" }, { type: "engagement_gte", value: 500 }] })!;
    expect(l.conditions).toEqual([{ type: "engagement_gte", value: 100 }]);
    expect(matchesSavedList(f, { ...l, conditions: [] }, now)).toBe(false);
  });
});

describe("teste A/B", () => {
  it("divide o teste e guarda o resto para o vencedor", () => {
    expect(abSplit(100, 20)).toEqual({ a: 10, b: 10, rest: 80 });
    expect(abSplit(10, 20)).toEqual({ a: 2, b: 2, rest: 6 });
    expect(abSplit(3, 20)).toEqual({ a: 3, b: 0, rest: 0 });
    expect(abSplit(50, 100)).toEqual({ a: 25, b: 25, rest: 0 });
  });
  it("vencedor pela taxa; sem dados fica A", () => {
    expect(abWinner({ sent: 10, opened: 2, clicked: 0 }, { sent: 10, opened: 5, clicked: 0 }, "opens").winner).toBe("B");
    expect(abWinner({ sent: 10, opened: 0, clicked: 0 }, { sent: 10, opened: 0, clicked: 0 }, "opens")).toMatchObject({ winner: "A", reason: "sem aberturas registradas: ficou o assunto A" });
    expect(abWinner({ sent: 10, opened: 3, clicked: 1 }, { sent: 10, opened: 3, clicked: 1 }, "clicks").reason).toBe("empate em cliques: ficou o assunto A");
    expect(cleanAb({ subjectB: " Novo ", testPct: 5, waitHours: 99 })).toEqual({ subjectB: "Novo", testPct: 10, waitHours: 48, metric: "opens" });
    expect(cleanAb({ subjectB: "" })).toBeNull();
  });
});

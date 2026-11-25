import { describe, expect, it } from "vitest";
import { cleanAlertSettings, digestText, slaBreaches, slaText, waitLabel } from "../alerts-core";

const now = Date.parse("2026-11-26T12:00:00Z");
const ago = (min: number) => new Date(now - min * 60000).toISOString();

describe("alertas", () => {
  it("configuração com padrão e limites", () => {
    expect(cleanAlertSettings(undefined)).toEqual({ slaEnabled: true, slaMinutes: 30, digestEnabled: true, digestHour: 8 });
    expect(cleanAlertSettings({ slaEnabled: false, slaMinutes: 1, digestHour: 99 })).toMatchObject({ slaEnabled: false, slaMinutes: 5, digestHour: 23 });
  });
  it("SLA pega quem passou do prazo e ainda está na janela de 24h", () => {
    const items = [
      { id: "a", name: "Ana", kind: "conversa" as const, since: ago(10) },
      { id: "b", name: "Bia", kind: "conversa" as const, since: ago(45) },
      { id: "c", name: "Grupo X", kind: "grupo" as const, since: ago(60 * 30) },
    ];
    expect(slaBreaches(items, now, 30).map((x) => x.id)).toEqual(["b"]);
    expect(waitLabel(ago(45), now)).toBe("45 min");
    expect(waitLabel(ago(180), now)).toBe("3 h");
    expect(slaText([items[1]], 30, now).subject).toBe("Sem resposta há 45 min: Bia");
  });
  it("resumo com metas, pendências e humor", () => {
    const r = digestText({ company: "Azify", quarter: "4º tri 2026", currency: "BRL", goals: [{ metric: "Setup", goal: 480000, won: 102000 }, { metric: "MRR", goal: null, won: 0 }], waiting: [{ id: "a", name: "Saul", kind: "conversa", since: ago(90) }], moodNegative: [{ name: "Banco Alfa", index: 30 }], meetingsToday: 2 }, now);
    expect(r.subject).toBe("Resumo do dia · Azify · 1 esperando resposta");
    expect(r.text).toContain("Setup: R$");
    expect(r.text).toContain("(21,3%)");
    expect(r.text).not.toContain("MRR");
    expect(r.text).toContain("Saul · há 2 h");
    expect(r.text).toContain("Banco Alfa · índice 30");
    expect(r.text).toContain("Reuniões hoje: 2.");
  });
});

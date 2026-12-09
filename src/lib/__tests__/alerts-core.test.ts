import { describe, expect, it } from "vitest";
import { cleanNotificationSettings, overdue, resolveRecipients, waitLabel, weeklyDue, weeklyText, DEFAULT_NOTIFICATIONS } from "../alerts-core";

const now = Date.parse("2026-11-27T20:00:00Z");
const ago = (min: number) => new Date(now - min * 60000).toISOString();

describe("configuração de notificações", () => {
  it("padrão: semanal na sexta às 17h, para todos os admins e gestores", () => {
    expect(cleanNotificationSettings(undefined)).toEqual(DEFAULT_NOTIFICATIONS);
  });
  it("aproveita a configuração antiga e limpa entradas", () => {
    const c = cleanNotificationSettings({ alerts: { digestEnabled: false, slaMinutes: 45 } });
    expect(c.weeklyEnabled).toBe(false);
    expect(c.slaMinutes).toBe(45);
    const d = cleanNotificationSettings({ notifications: { weekday: 9, hour: -3, extraEmails: ["A@b.com", "x@teste.local", "lixo"], recipients: ["saul@o3trade.com"] } });
    expect(d).toMatchObject({ weekday: 6, hour: 0, extraEmails: ["a@b.com"], recipients: ["saul@o3trade.com"] });
  });
  it("destinatários: escolhidos da equipe + extras, sem domínio de teste", () => {
    const staff = ["saul@o3trade.com", "marketing@o3trade.com", "teste@o3-preview.local"];
    expect(resolveRecipients(DEFAULT_NOTIFICATIONS, staff)).toEqual(["saul@o3trade.com", "marketing@o3trade.com"]);
    expect(resolveRecipients({ ...DEFAULT_NOTIFICATIONS, recipients: ["saul@o3trade.com"], extraEmails: ["ceo@o3trade.com"] }, staff)).toEqual(["saul@o3trade.com", "ceo@o3trade.com"]);
  });
  it("envia só no dia e depois da hora", () => {
    expect(weeklyDue(5, 17, DEFAULT_NOTIFICATIONS)).toBe(true);
    expect(weeklyDue(5, 16, DEFAULT_NOTIFICATIONS)).toBe(false);
    expect(weeklyDue(4, 20, DEFAULT_NOTIFICATIONS)).toBe(false);
    expect(weeklyDue(5, 18, { ...DEFAULT_NOTIFICATIONS, weeklyEnabled: false })).toBe(false);
  });
});

describe("resumo semanal", () => {
  const data = {
    company: "O3 Trade", quarter: "4º tri 2026", currency: "BRL", periodLabel: "21/11 a 27/11",
    goals: [{ metric: "Setup" as const, goal: 480000, won: 102000 }, { metric: "MRR" as const, goal: null, won: 0 }],
    waiting: [{ id: "a", name: "Saul", kind: "conversa" as const, since: ago(90) }, { id: "b", name: "Ana", kind: "conversa" as const, since: ago(10) }, { id: "g", name: "Banco Alfa", kind: "grupo" as const, since: ago(3 * 1440) }],
    slaMinutes: 30, moodNegative: [{ name: "Banco Alfa", index: 30 }], meetingsNextWeek: 2,
    week: { newLeads: 5, dealsWon: 1, wonSetup: 20000, wonMrr: 3000 },
  };
  it("consolida tudo em um e-mail e lista só quem passou do prazo", () => {
    const r = weeklyText(data, DEFAULT_NOTIFICATIONS.include, now);
    expect(r.subject).toBe("Resumo da semana · O3 Trade · 2 sem resposta");
    expect(r.text).toContain("5 leads novos");
    expect(r.text).toContain("(21,3%)");
    expect(r.text).toContain("Saul · há 2 h");
    expect(r.text).not.toContain("Ana");
    expect(r.text).toContain("Banco Alfa · há 3 d");
    expect(r.text).toContain("Banco Alfa · índice 30");
    expect(r.text).toContain("Reuniões nos próximos 7 dias: 2.");
  });
  it("respeita as partes desligadas", () => {
    const r = weeklyText(data, { goals: false, waiting: false, mood: false, meetings: false, week: true }, now);
    expect(r.subject).toBe("Resumo da semana · O3 Trade");
    expect(r.text).not.toContain("Metas");
    expect(r.text).not.toContain("sem resposta");
    expect(overdue(data.waiting, now, 30).map((w) => w.id)).toEqual(["a", "g"]);
    expect(waitLabel(ago(45), now)).toBe("45 min");
  });
});

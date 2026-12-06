import { describe, it, expect } from "vitest";
import { isSupportTeamMessage, supportThreadStats, pct, supportGroupAlert, mergeCommon } from "../mvp-insights";

const m = (from_me: boolean, body: string, sender_phone: string | null, min: number) => ({ from_me, body, sender_phone, sent_at: new Date(2026, 0, 1, 10, min).toISOString() });

describe("indicadores de suporte", () => {
  it("conta respondidas, resolvidas e pendentes", () => {
    const s = supportThreadStats([
      m(false, "Como emito boleto?", "a", 0),
      m(true, "Pelo menu Financeiro", null, 1),
      m(false, "Não funcionou?", "b", 2),
      m(true, "Vou checar", null, 3),
      m(false, "E agora?", "b", 4),
    ]);
    expect(s).toMatchObject({ questions: 3, answered: 2, resolved: 1 });
    expect(s.pending).toHaveLength(1);
  });
  it("reconhece respostas de outro número conectado da equipe", () => {
    const teamReply = m(false, "Vamos resolver hoje", "5511998888777", 1);
    expect(isSupportTeamMessage(teamReply, ["+55 (11) 99888-8777"])).toBe(true);
    expect(isSupportTeamMessage(m(false, "Preciso de ajuda?", "5511998888666", 0), ["5511998888777"])).toBe(false);
    const s = supportThreadStats([
      m(false, "Preciso de ajuda?", "5511998888666", 0),
      { ...teamReply, from_team: true },
    ]);
    expect(s).toMatchObject({ questions: 1, answered: 1, resolved: 1 });
  });
  it("sem base mostra vazio, não 0%", () => {
    expect(pct(0, 0)).toBeNull();
    expect(pct(2, 3)).toBe(67);
  });
  it("alerta por humor, crítico ou pendência > 4h", () => {
    const now = new Date("2026-01-01T15:00:00Z");
    expect(supportGroupAlert({ negative: 30, critical: 0, oldestPendingAt: null }, now)).toBe(true);
    expect(supportGroupAlert({ negative: 10, critical: 0, oldestPendingAt: "2026-01-01T12:00:00Z" }, now)).toBe(false);
    expect(supportGroupAlert({ negative: 10, critical: 0, oldestPendingAt: "2026-01-01T10:00:00Z" }, now)).toBe(true);
  });
  it("agrupa problemas iguais entre grupos", () => {
    const r = mergeCommon([{ text: "Boleto não gera", group: "g1" }, { text: "boleto nao gera!", group: "g2" }, { text: "Login", group: "g1" }]);
    expect(r[0]).toMatchObject({ groups: 2, count: 2 });
  });
});

import { urgentNoticePlan } from "../support-core";
describe("comunicado urgente", () => {
  it("valida texto e grupos e espaça os envios", () => {
    expect(urgentNoticePlan(["a"], "  ")).toEqual({ error: "Escreva a mensagem do comunicado" });
    expect(urgentNoticePlan([], "oi")).toEqual({ error: "Selecione pelo menos um grupo" });
    const r = urgentNoticePlan(["g1", "g2", "g1"], " Instabilidade no Pix ", 0);
    expect(r).toEqual({ text: "Instabilidade no Pix", sends: [{ chatKey: "g1", runAt: new Date(0).toISOString() }, { chatKey: "g2", runAt: new Date(8000).toISOString() }] });
  });
});

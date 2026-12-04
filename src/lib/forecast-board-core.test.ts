import { describe, expect, it } from "vitest";
import {
  buildBoard,
  lastWeeks,
  quarterCompare,
  sourceGroup,
  weekOf,
  weeklyStack,
  type BoardDeal,
} from "./forecast-board-core";

const deal = (p: Partial<BoardDeal>): BoardDeal => ({
  id: p.id ?? "d1",
  title: "Negócio",
  created_at: "2026-11-24T15:00:00Z",
  status: "aberto",
  closed_at: null,
  expected_close_at: null,
  owner_name: "Gustavo",
  pipeline_id: "p1",
  pipeline_name: "Azify - Pipeline de vendas",
  stage_name: "Reunião Agendada",
  stage_probability: 10,
  stage_is_won: false,
  stage_is_lost: false,
  source: "Inbound",
  priority: null,
  action_plan: null,
  setup_amount: null,
  mrr_amount: null,
  company_name: null,
  loss_reason: null,
  contact_created_at: null,
  qualified: null,
  no_show: null,
  ...p,
});

describe("forecast board", () => {
  it("semana começa na segunda", () => {
    expect(weekOf("2026-12-04")).toBe("2026-11-30");
    expect(weekOf("2026-11-30")).toBe("2026-11-30");
    expect(lastWeeks("2026-12-04", 3)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
  });
  it("agrupa origens do HubSpot", () => {
    expect(sourceGroup("Inbound")).toBe("inbound");
    expect(sourceGroup("lp-azify-baas")).toBe("inbound");
    expect(sourceGroup("Parcerias")).toBe("parcerias");
    expect(sourceGroup("Eventos")).toBe("eventos");
    expect(sourceGroup(null)).toBe("outro");
  });
  it("empilha por semana e dobra o excedente em Outros", () => {
    const weeks = lastWeeks("2026-12-04", 2);
    const r = weeklyStack(
      [
        { day: "2026-12-01", group: "A" },
        { day: "2026-12-02", group: "B" },
        { day: "2026-11-24", group: "A" },
        { day: "2026-01-01", group: "A" },
      ],
      weeks,
      1,
    );
    expect(r.total).toBe(3);
    expect(r.series.map((s) => s.label)).toEqual(["A", "Outros"]);
    expect(r.rows[1]).toMatchObject({ s0: 1, other: 1, total: 2 });
  });
  it("compara mês a mês com o trimestre anterior", () => {
    const r = quarterCompare(
      ["2026-10-05", "2026-11-10", "2026-07-01", "2026-08-02", "2026-08-03"],
      "2026-12-04",
    );
    expect(r.rows[0]).toMatchObject({ atual: 1, anterior: 1 });
    expect(r.rows[1]).toMatchObject({ atual: 1, anterior: 2 });
    expect(r.current).toBe(2);
    expect(r.previous).toBe(3);
  });
  it("monta forecast, propostas e no-show da mesma população", () => {
    const deals = [
      deal({
        id: "a",
        stage_name: "Negociação",
        expected_close_at: "2026-12-20",
        setup_amount: 50000,
        mrr_amount: 20000,
        qualified: true,
        no_show: true,
      }),
      deal({
        id: "b",
        stage_name: "Compliance",
        source: "Parcerias",
        expected_close_at: "2026-12-31",
        setup_amount: 10000,
        mrr_amount: 5000,
      }),
      deal({ id: "c", expected_close_at: "2027-02-01", setup_amount: 999 }),
      deal({
        id: "d",
        stage_name: "Proposta enviada",
        expected_close_at: "2026-12-10",
        setup_amount: 777,
      }),
    ];
    const moves = [
      {
        deal_id: "a",
        stage_name: "Reunião Agendada",
        is_lost: false,
        changed_at: "2026-11-24T15:00:00Z",
      },
      {
        deal_id: "a",
        stage_name: "Proposta enviada",
        is_lost: false,
        changed_at: "2026-11-26T15:00:00Z",
      },
    ];
    const b = buildBoard({
      tz: "America/Sao_Paulo",
      now: new Date("2026-12-04T15:00:00Z"),
      deals,
      moves,
      contacts: [],
      onboarding: [],
      goals: { setup: 100000, mrr: null, proposals: 10, partnerSetup: null, partnerMrr: null },
    });
    expect(b.forecast.count).toBe(2);
    expect(b.forecast.setup).toBe(60000);
    expect(b.forecast.partner.count).toBe(1);
    expect(b.inbound.proposals.total).toBe(1);
    expect(b.inbound.proposalGoal).toEqual({ value: 1, goal: 10 });
    // agendou e foi direto para proposta, sem passar por "Reunião realizada": conta como no-show no cálculo do HubSpot
    expect(b.inbound.noShow).toMatchObject({ num: 1, den: 1, value: 100 });
    expect(b.inbound.sqlRate).toMatchObject({ num: 1, den: 1, value: 100 });
  });
});

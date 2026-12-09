import { describe, expect, it } from "vitest";
import { chooseCrmPipeline } from "./crm-pipeline";

const pipelines = [
  { id: "comercial", name: "Comercial", is_default: true },
  { id: "o3", name: "O3 Trade - Pipeline de vendas", is_default: false },
  { id: "parceiros", name: "Parceiros O3 Trade", is_default: false },
];

describe("pipeline inicial do CRM", () => {
  it("abre o pipeline O3 Trade quando ainda não há escolha", () => {
    expect(chooseCrmPipeline(pipelines)).toBe("o3");
  });
  it("respeita a última escolha e a visão de todos os pipelines", () => {
    expect(chooseCrmPipeline(pipelines, "parceiros")).toBe("parceiros");
    expect(chooseCrmPipeline(pipelines, "all")).toBeNull();
  });
  it("recupera uma preferência removida sem quebrar a lista", () => {
    expect(chooseCrmPipeline(pipelines, "removido")).toBe("o3");
  });
});

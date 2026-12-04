import { describe, expect, it } from "vitest";
import { chooseCrmPipeline } from "./crm-pipeline";

const pipelines = [
  { id: "comercial", name: "Comercial", is_default: true },
  { id: "azify", name: "Azify - Pipeline de vendas", is_default: false },
  { id: "parceiros", name: "Parceiros Azify", is_default: false },
];

describe("pipeline inicial do CRM", () => {
  it("abre o pipeline Azify quando ainda não há escolha", () => {
    expect(chooseCrmPipeline(pipelines)).toBe("azify");
  });
  it("respeita a última escolha e a visão de todos os pipelines", () => {
    expect(chooseCrmPipeline(pipelines, "parceiros")).toBe("parceiros");
    expect(chooseCrmPipeline(pipelines, "all")).toBeNull();
  });
  it("recupera uma preferência removida sem quebrar a lista", () => {
    expect(chooseCrmPipeline(pipelines, "removido")).toBe("azify");
  });
});

import { describe, expect, it } from "vitest";
import { AUTOMATION_MODELS, blankFlow, cleanFlow, entryLabel, fillVars, flowProblems, insertFlowStep, modelFlow, moveFlowStep, stepSummary } from "../automations-core";

describe("fluxos de automação", () => {
  it("encaixa blocos nas extremidades e reordena sem perder o conteúdo", () => {
    const original = modelFlow(AUTOMATION_MODELS[0]).steps;
    const moved = moveFlowStep(original, original[0].id, 3);
    expect(moved.map((s) => s.type)).toEqual(["wait", "whatsapp", "email"]);
    expect(moved[2]).toBe(original[0]);
    expect(moveFlowStep(original, original[0].id, 1)).toBe(original);
    expect(moveFlowStep(original, original[2].id, 0).map((s) => s.type)).toEqual(["whatsapp", "email", "wait"]);
    const inserted = insertFlowStep(original, { id: "s-new", type: "wait", amount: 2, unit: "dias úteis" }, 1);
    expect(inserted.map((s) => s.id)).toEqual([original[0].id, "s-new", original[1].id, original[2].id]);
    expect(original).toHaveLength(3);
  });
  it("modelos viram fluxos válidos com entradas e etapas", () => {
    for (const m of AUTOMATION_MODELS.filter((x) => x.key !== "pix")) {
      const f = modelFlow(m);
      expect(f.entries.length).toBeGreaterThan(0);
      expect(flowProblems(f)).toEqual([]);
    }
    const site = modelFlow(AUTOMATION_MODELS[0]);
    expect(site.steps.map((s) => s.type)).toEqual(["email", "wait", "whatsapp"]);
  });
  it("Pix depende de integração e não vai para revisão", () => {
    expect(flowProblems(modelFlow(AUTOMATION_MODELS.find((m) => m.key === "pix")!))).toContain('A entrada "Cliente alcança X Pix no mês" depende de uma integração pendente.');
  });
  it("aponta o que falta", () => {
    const f = { ...blankFlow(), entries: [], steps: [{ id: "s-aaaa", type: "wait" as const, amount: 2, unit: "horas" as const }] };
    const p = flowProblems(f);
    expect(p).toContain("Adicione ao menos uma entrada.");
    expect(p).toContain("Adicione ao menos uma etapa de e-mail ou WhatsApp.");
    expect(p.some((x) => x.startsWith("O fluxo termina em uma espera"))).toBe(true);
    const e = { ...blankFlow(), steps: [{ id: "s-bbbb", type: "email" as const, kind: "transacional" as const, subject: "", preheader: "", blocks: { text: "oi", buttonLabel: "Ver" } }] };
    expect(flowProblems(e)).toEqual(["Etapa 1: escreva o assunto do e-mail.", "Etapa 1: o botão precisa de um link https."]);
  });
  it("limpa entrada vinda do navegador", () => {
    const f = cleanFlow({ id: "fluxo-abc123", name: " X ", entries: [{ trigger: "hack" }, { trigger: "deal_stage", param: "Proposta" }], steps: [
      { id: "s-1x", type: "wait", amount: 999, unit: "anos" },
      { type: "email", subject: "Oi", blocks: { text: "t", buttonUrl: "javascript:alert(1)", headerImage: "https://x.com/a.png" } },
      { type: "whatsapp", text: "Olá", buttons: ["a", "b", "c", "d"] },
      { type: "sms" },
    ] })!;
    expect(f.name).toBe("X");
    expect(f.entries).toEqual([{ trigger: "deal_stage", param: "Proposta" }]);
    expect(f.steps[0]).toMatchObject({ type: "wait", amount: 365, unit: "dias corridos" });
    expect(f.steps[1]).toMatchObject({ type: "email", blocks: { text: "t", headerImage: "https://x.com/a.png" } });
    expect((f.steps[1] as { blocks: { buttonUrl?: string } }).blocks.buttonUrl).toBeUndefined();
    expect((f.steps[2] as { buttons: string[] }).buttons).toHaveLength(3);
    expect(f.steps).toHaveLength(3);
    expect(cleanFlow({ id: "../x", steps: [] })).toBeNull();
  });
  it("rascunho antigo vira fluxo com espera e e-mail", () => {
    const f = cleanFlow({ id: "modelo-proposal", modelKey: "proposal", name: "Retomar", delay: 3, unit: "dias úteis", subject: "Oi {{nome}}", body: "Olá, {{nome}}!\n\nTexto.\n\nEquipe O3 Trade", threshold: null, status: "rascunho", updatedAt: "" })!;
    expect(f.entries).toEqual([{ trigger: "deal_stage", param: "Proposta enviada" }]);
    expect(f.steps.map((s) => s.type)).toEqual(["wait", "email"]);
    expect(stepSummary(f.steps[1])).toBe("Oi {{primeiro_nome}}");
    expect((f.steps[1] as { blocks: { text: string } }).blocks.text).toBe("Olá, {{primeiro_nome}}!\n\nTexto.");
  });
  it("rótulos e variáveis", () => {
    expect(entryLabel({ trigger: "pix_milestone", param: "500" })).toBe("Cliente alcança X Pix no mês: 500 Pix");
    expect(fillVars("Oi {{primeiro_nome}}, {{limite_pix}} {{x}}", { primeiro_nome: "Ana", limite_pix: "1.000" })).toBe("Oi Ana, 1.000 {{x}}");
  });
});

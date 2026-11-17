import { describe, expect, it } from "vitest";
import { SEQUENCE_PRESETS, TEMPLATE_PRESETS, missingPresets } from "../revenue-presets";
import { mapSiteFormFields, shouldOpenDealForConversion } from "../revenue-core";

describe("presets do pack", () => {
  it("traz as 4 cadências do MVP", () => {
    expect(SEQUENCE_PRESETS.map((s) => s.name)).toEqual(["Qualificação interrompida", "Confirmação e show-up", "Recuperação de inscrição", "Boas-vindas e ativação"]);
  });
  it("traz os 10 modelos de mensagem do MVP", () => {
    expect(TEMPLATE_PRESETS.filter((t) => t.scope === "mensagem")).toHaveLength(10);
  });
  it("não reinstala preset existente", () => {
    expect(missingPresets(SEQUENCE_PRESETS, ["seq-qualificacao", "seq-show-up"]).map((p) => p.key)).toEqual(["seq-inscricao", "seq-boas-vindas"]);
  });
});

describe("conversão do site", () => {
  it("mapeia formulário HubSpot (nome + sobrenome, prefixo 0-1/)", () => {
    const l = mapSiteFormFields({ "0-1/firstname": "Ana", "0-1/lastname": "Souza", "0-1/email": "ana@x.com", "0-1/phone": "+55 11 99999-0000", "0-1/company": "Atlas", "0-1/cargo_atual": "CFO" });
    expect(l).toEqual({ name: "Ana Souza", email: "ana@x.com", phone: "+55 11 99999-0000", company: "Atlas", role: "CFO" });
  });
  it("cria oportunidade só sem outra em aberto", () => {
    expect(shouldOpenDealForConversion(0)).toBe(true);
    expect(shouldOpenDealForConversion(1)).toBe(false);
  });
});

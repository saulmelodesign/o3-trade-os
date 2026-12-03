import { describe, expect, it } from "vitest";
import { combineSelectValues } from "../select-fields-core";

describe("unificação de leads com campos de seleção", () => {
  it("mantém a escolha do cadastro preservado em campos de escolha única", () => {
    expect(combineSelectValues(["qualificando"], ["novo"], false)).toEqual(["qualificando"]);
    expect(combineSelectValues([], ["novo"], false)).toEqual(["novo"]);
  });
  it("reúne escolhas múltiplas sem repetição", () => {
    expect(combineSelectValues(["pix", "cartao"], ["pix", "boleto"], true)).toEqual(["pix", "cartao", "boleto"]);
  });
});

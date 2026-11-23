import { describe, expect, it } from "vitest";
import { withGabiHeart } from "./revenue-core";

describe("assinatura 💙 da Gabi", () => {
  it("adiciona 💙 ao fim da resposta", () => expect(withGabiHeart("Oi, Saul!")).toBe("Oi, Saul! 💙"));
  it("não repete quando já tem 💙", () => expect(withGabiHeart("Oi 💙 tudo bem?")).toBe("Oi 💙 tudo bem?"));
  it("resposta vazia continua vazia", () => expect(withGabiHeart("  ")).toBe(""));
});

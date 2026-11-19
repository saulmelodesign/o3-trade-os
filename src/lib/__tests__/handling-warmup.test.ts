import { describe, expect, it } from "vitest";
import { autoHandling, fillFirstName, warmupButtonAction } from "../revenue-core";

describe("modo Assistente persiste até troca manual", () => {
  it("mensagem pelo aparelho não tira do Assistente", () => expect(autoHandling("ia", "device_message", { humanOnDevice: true })).toBeNull());
  it("pedido de humano não tira do Assistente", () => expect(autoHandling("ia", "asks_human")).toBeNull());
  it("transferência sugerida pela IA não tira do Assistente", () => expect(autoHandling("ia", "ai_handoff")).toBeNull());
  it("resposta do operador não tira do Assistente", () => expect(autoHandling("ia", "operator_message")).toBeNull());
  it("fora do Assistente, resposta do operador assume como humano", () => expect(autoHandling("espera", "operator_message")).toBe("humano"));
});

describe("botões de aquecimento", () => {
  it("Parar mensagens = descadastro", () => expect(warmupButtonAction("warm_stop")).toBe("optout"));
  it("Receber informações = interesse", () => expect(warmupButtonAction(null, "Receber informações")).toBe("interest"));
  it("{nome} vira primeiro nome", () => expect(fillFirstName("Olá {nome}!", "Saul Melo")).toBe("Olá Saul!"));
});

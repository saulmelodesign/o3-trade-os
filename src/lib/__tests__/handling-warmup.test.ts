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

import { cleanChatButtons, buttonEchoText } from "../revenue-core";
describe("botões editáveis em Conversas", () => {
  it("limita a 3, corta em 20 caracteres, remove vazios e repetidos", () => {
    const r = cleanChatButtons([{ label: " Quero saber mais sobre isso " }, { label: "" }, { label: "quero saber mais sobre isso" }, { label: "A" }, { label: "B" }, { label: "C" }]);
    expect(r).toEqual([{ id: "btn_1", label: "Quero saber mais sob" }, { id: "btn_2", label: "A" }, { id: "btn_3", label: "B" }]);
  });
  it("botão de aquecimento editado continua valendo como interesse/parar", () => {
    expect(cleanChatButtons([{ id: "btn_9", label: "Parar mensagens" }, { id: "warm_info", label: "Tenho interesse" }]))
      .toEqual([{ id: "warm_stop", label: "Parar mensagens" }, { id: "warm_info", label: "Tenho interesse" }]);
  });
  it("lê o texto da cópia de mensagem com botões", () => {
    expect(buttonEchoText({ buttonsMessage: { message: "Olá!", buttons: [] } })).toBe("Olá!");
    expect(buttonEchoText({ text: { message: "x" } })).toBeNull();
  });
});

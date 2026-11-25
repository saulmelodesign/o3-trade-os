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

import { deliveryFailure, buttonsAsText } from "../revenue-core";
describe("falha de entrega avisada pela Z-API", () => {
  it("reconhece recusa de botões e outros erros; ignora callback sem erro", () => {
    expect(deliveryFailure({ type: "DeliveryCallback", messageId: "M1", error: "You must accept buttons message terms in panel to send this message." })).toEqual({ messageId: "M1", error: "You must accept buttons message terms in panel to send this message.", buttonsTerms: true });
    expect(deliveryFailure({ type: "DeliveryCallback", messageId: "M2", error: "number not on whatsapp" })?.buttonsTerms).toBe(false);
    expect(deliveryFailure({ type: "DeliveryCallback", messageId: "M3" })).toBeNull();
    expect(deliveryFailure({ type: "ReceivedCallback", messageId: "M4", error: "x" })).toBeNull();
  });
  it("monta o texto com opções numeradas", () => {
    expect(buttonsAsText("Oi", [{ label: "Sim" }, { label: "Não" }])).toBe("Oi\n\n1) Sim\n2) Não");
    expect(buttonsAsText("Oi", [])).toBe("Oi");
  });
});

import { handoffAction } from "../revenue-core";
describe("humano → assistente", () => {
  it("responde na hora quando o contato espera resposta", () => {
    expect(handoffAction({ from: "humano", to: "ia", awaitingReply: true, aiEnabled: true })).toBe("responder");
    expect(handoffAction({ from: "espera", to: "ia", awaitingReply: false, aiEnabled: true })).toBe("sem_pendencia");
    expect(handoffAction({ from: "humano", to: "ia", awaitingReply: true, aiEnabled: false })).toBe("assistente_desligado");
    expect(handoffAction({ from: "ia", to: "ia", awaitingReply: true, aiEnabled: true })).toBeNull();
    expect(handoffAction({ from: "ia", to: "humano", awaitingReply: true, aiEnabled: true })).toBeNull();
  });
});

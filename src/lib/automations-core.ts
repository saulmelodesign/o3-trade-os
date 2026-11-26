export type AutomationModel = {
  key: string;
  name: string;
  area: string;
  trigger: string;
  detail: string;
  delay: number;
  unit: string;
  kind: "transacional" | "marketing";
  subject: string;
  body: string;
  guard: string;
  exit: string;
  source: string;
  ready: boolean;
};

export const AUTOMATION_MODELS: AutomationModel[] = [
  { key: "site", name: "Recebemos seu contato", area: "Captação", trigger: "Formulário do site enviado", detail: "Novo envio válido, vinculado ao lead e à origem do formulário.", delay: 0, unit: "minutos", kind: "transacional", subject: "Recebemos sua mensagem, {{nome}}", body: "Olá, {{nome}}!\n\nRecebemos suas informações. Um de nossos consultores vai analisar seu pedido e retornar o contato.\n\nSe quiser acrescentar algum detalhe, responda a este e-mail.\n\nEquipe Azify", guard: "E-mail válido; uma confirmação por envio do formulário; não duplicar o lead.", exit: "Não repetir o mesmo evento de formulário.", source: "Formulários do site", ready: true },
  { key: "proposal", name: "Retomar proposta enviada", area: "Vendas", trigger: "Oportunidade entra em Proposta enviada", detail: "Mudança real de etapa do negócio com contato principal definido.", delay: 3, unit: "dias úteis", kind: "transacional", subject: "Podemos conversar sobre a proposta, {{nome}}?", body: "Olá, {{nome}}!\n\nPassando para saber se você conseguiu avaliar a proposta que enviamos para {{empresa}}. Se houver alguma dúvida ou ajuste, podemos conversar.\n\nEquipe Azify", guard: "Só se a proposta ainda estiver nessa etapa, sem resposta, reunião ou contato recente do responsável.", exit: "Resposta, reunião, mudança de etapa, ganho ou perda.", source: "Etapas do CRM", ready: true },
  { key: "lost", name: "Reconectar após perda", area: "Relacionamento", trigger: "Oportunidade marcada como Perdida", detail: "Data de perda registrada no histórico do negócio.", delay: 30, unit: "dias corridos", kind: "marketing", subject: "O que mudou desde nossa última conversa?", body: "Olá, {{nome}}!\n\nHá algum tempo conversamos sobre os desafios da {{empresa}}. Se o contexto mudou, podemos retomar a conversa e mostrar novidades relevantes para você.\n\nEquipe Azify", guard: "Somente com autorização de marketing; respeitar descadastro, bloqueios, frequência e motivo da perda.", exit: "Negócio reaberto, nova oportunidade, resposta, descadastro ou bloqueio.", source: "Histórico de negócios", ready: true },
  { key: "homolog", name: "Parabéns pela homologação", area: "Operações", trigger: "Cliente homologado", detail: "Marco de homologação concluído no card de Operações.", delay: 0, unit: "minutos", kind: "transacional", subject: "Sua homologação foi concluída, {{nome}}", body: "Olá, {{nome}}!\n\nParabéns! A homologação da {{empresa}} foi concluída. Nossa equipe segue por perto para apoiar os próximos passos da operação.\n\nEquipe Azify", guard: "Só depois de confirmação da homologação, uma vez por marco, ao contato principal.", exit: "Etapa em revisão ou homologação revertida.", source: "Operações", ready: true },
  { key: "pix", name: "Marco de transações Pix", area: "Relacionamento", trigger: "Cliente alcança X Pix no mês", detail: "Transações Pix aprovadas no mês por cliente.", delay: 0, unit: "minutos", kind: "transacional", subject: "Um marco para a {{empresa}}", body: "Olá, {{nome}}!\n\nParabéns! A {{empresa}} alcançou {{limite_pix}} transações Pix aprovadas neste mês. É um prazer acompanhar o crescimento da sua operação.\n\nEquipe Azify", guard: "Exige fonte confiável de transações; apenas Pix aprovados; uma mensagem por cliente, limiar e mês.", exit: "Sem evento validado ou contato sem e-mail.", source: "Eventos de Pix · integração pendente", ready: false },
];

export type AutomationDraft = { id: string; modelKey: string; name: string; delay: number; unit: string; subject: string; body: string; threshold: number | null; status: "rascunho" | "em_revisao"; updatedAt: string };

export function modelDraft(model: AutomationModel): AutomationDraft {
  return { id: `modelo-${model.key}`, modelKey: model.key, name: model.name, delay: model.delay, unit: model.unit, subject: model.subject, body: model.body, threshold: model.key === "pix" ? 1000 : null, status: "rascunho", updatedAt: "" };
}

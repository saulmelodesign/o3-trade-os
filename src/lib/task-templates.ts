/** Modelos iniciais derivados dos títulos recorrentes das tarefas da Azify no HubSpot. */
export type TaskTemplate = { id: string; title: string; group: string; dueDays: number };

export const TASK_TEMPLATES: TaskTemplate[] = [
  { id: "contato-1", title: "1ª tentativa de contato", group: "Prospecção", dueDays: 0 },
  { id: "contato-2", title: "2ª tentativa de contato", group: "Prospecção", dueDays: 2 },
  { id: "contato-3", title: "3ª tentativa de contato", group: "Prospecção", dueDays: 4 },
  { id: "inbound", title: "Enviar mensagem ao cliente inbound", group: "Prospecção", dueDays: 0 },
  { id: "reconversao", title: "Lead reconvertido — fazer contato", group: "Prospecção", dueDays: 0 },
  { id: "conexoes", title: "Acompanhar conexões e iniciar contatos", group: "Prospecção", dueDays: 1 },
  { id: "proposta-enviar", title: "Enviar proposta comercial", group: "Proposta", dueDays: 1 },
  { id: "proposta-retorno", title: "Follow-up — retorno da proposta", group: "Proposta", dueDays: 3 },
  { id: "proximos-passos", title: "Verificar próximos passos", group: "Proposta", dueDays: 2 },
  { id: "retorno-mensagem", title: "Follow-up — retorno da mensagem", group: "Proposta", dueDays: 2 },
  { id: "agenda-confirmar", title: "Confirmar agenda", group: "Reunião", dueDays: 0 },
  { id: "agenda-formalizar", title: "Formalizar agenda", group: "Reunião", dueDays: 0 },
  { id: "reuniao-realizada", title: "Confirmar se a reunião foi realizada", group: "Reunião", dueDays: 0 },
  { id: "no-show-1", title: "1ª mensagem de no-show", group: "Reunião", dueDays: 0 },
  { id: "no-show-2", title: "2ª mensagem de no-show", group: "Reunião", dueDays: 2 },
  { id: "docs", title: "Follow-up — documentação", group: "Operações", dueDays: 2 },
  { id: "compliance", title: "Follow-up — compliance", group: "Operações", dueDays: 2 },
  { id: "juridico", title: "Follow-up — jurídico", group: "Operações", dueDays: 2 },
  { id: "testemunha", title: "Informar testemunha do contrato", group: "Operações", dueDays: 1 },
  { id: "onboarding", title: "Follow-up — status do onboarding", group: "Operações", dueDays: 2 },
];

export function taskTemplateDate(days: number, now = new Date()) {
  const date = new Date(now.getTime() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

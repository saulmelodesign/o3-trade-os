// Modelos prontos do pack/MVP O3 Trade. Cada item tem uma chave fixa: instalar de novo não duplica.
export type SequencePreset = { key: string; name: string; trigger: string; description: string; steps: { bizDays: number; text: string }[] };
export type TemplatePreset = { key: string; scope: "mensagem" | "abm"; name: string; category: string; body: string; cta: string | null };

export const SEQUENCE_PRESETS: SequencePreset[] = [
  { key: "seq-qualificacao", name: "Qualificação interrompida", trigger: "qualificacao_interrompida", description: "Retome a conversa com leads que ainda não concluíram a qualificação.", steps: [
    { bizDays: 1, text: "Oi, {{nome}}! Você comentou sobre melhorar {{interesse}}. Ainda faz sentido conversarmos sobre isso?" },
    { bizDays: 2, text: "{{nome}}, posso te ajudar por aqui ou encontrar um horário com a equipe. O que fica melhor para você?" },
    { bizDays: 4, text: "{{nome}}, vou encerrar por aqui para não incomodar. Se quiser retomar, é só me responder." },
  ] },
  { key: "seq-show-up", name: "Confirmação e show-up", trigger: "confirmacao_show_up", description: "Confirmação de presença e lembrete 30 minutos antes do encontro.", steps: [
    { bizDays: 0, text: "Olá, {{nome}}! Sua conversa com {{responsavel}} está agendada para {{data}}, às {{horario}}, no horário de Brasília. Posso contar com sua presença?" },
    { bizDays: 1, text: "{{nome}}, passando para confirmar nossa conversa. Se precisar, você pode remarcar sem problema." },
    { bizDays: 1, text: "Olá, {{nome}}! Nossa conversa começa em 30 minutos. Você encontra o acesso no seu agendamento. Até já!" },
  ] },
  { key: "seq-inscricao", name: "Recuperação de inscrição", trigger: "recuperacao_inscricao", description: "Ajude quem começou uma inscrição e não conseguiu concluir.", steps: [
    { bizDays: 1, text: "Olá, {{nome}}! Você começou sua inscrição, mas ela ainda não foi concluída. Aconteceu alguma dificuldade?" },
    { bizDays: 2, text: "{{nome}}, as vagas estão acabando. Posso te ajudar a concluir a inscrição por aqui?" },
  ] },
  { key: "seq-boas-vindas", name: "Boas-vindas e ativação", trigger: "boas_vindas_ativacao", description: "Apresente o próximo passo, entregue o material e acompanhe a ativação.", steps: [
    { bizDays: 0, text: "Olá, {{nome}}! Que bom ter você por aqui. O próximo passo é nossa conversa de boas-vindas para alinhar objetivos." },
    { bizDays: 1, text: "{{nome}}, separei o material inicial para você. Qualquer dúvida, me chame por aqui." },
    { bizDays: 3, text: "{{nome}}, como está a ativação? Posso ajudar em algum ponto?" },
    { bizDays: 5, text: "{{nome}}, passando para saber se já conseguiu dar os primeiros passos. Estamos à disposição." },
  ] },
];

const msg = (key: string, name: string, category: string, body: string, cta: string | null): TemplatePreset => ({ key, scope: "mensagem", name, category, body, cta });
const abm = (key: string, name: string, category: string, body: string, cta: string | null): TemplatePreset => ({ key, scope: "abm", name, category, body, cta });

export const TEMPLATE_PRESETS: TemplatePreset[] = [
  msg("tp1", "Convite para agendamento", "Agendamento", "Olá, {{nome}}! Sou a {{assistente}}, assistente inteligente da {{empresa}}.\n\nVamos entender seu cenário e definir os próximos passos em uma conversa de {{duracao}} minutos.\n\nEscolha o melhor horário no botão abaixo.", "Escolher horário"),
  msg("tp2", "Agendamento pendente", "Agendamento", "Olá, {{nome}}! Seu horário ainda não foi reservado.\n\nSe quiser seguir com a conversa, você pode escolher uma opção disponível abaixo. Se precisar de ajuda, é só me responder.", "Agendar reunião"),
  msg("tp3", "Confirmação de presença", "Confirmação", "Olá, {{nome}}! Sua conversa com {{responsavel}} está agendada para {{data}}, às {{horario}}, no horário de Brasília.\n\nPosso contar com sua presença? Você também pode remarcar se precisar.", "Confirmar presença"),
  msg("tp4", "Lembrete de 30 minutos", "Lembrete", "Olá, {{nome}}! Nossa conversa começa em 30 minutos.\n\nVocê encontra o acesso e os detalhes no seu agendamento. Até já!", "Ver meu agendamento"),
  msg("tp5", "Retomada de qualificação", "Vendas", "Oi, {{nome}}! Você comentou sobre melhorar {{interesse}}.\n\nAinda faz sentido conversarmos sobre isso? Posso te ajudar por aqui ou encontrar um horário com a equipe.", "Continuar conversa"),
  msg("tp6", "Convite para evento", "Eventos", "Olá, {{nome}}! Vamos reunir líderes para conversar sobre {{evento}}.\n\nO encontro será em {{data_evento}}, às {{hora_evento}}, no horário de Brasília. Você pode conferir a programação e se inscrever abaixo.", "Ver programação"),
  msg("tp7", "Inscrição recebida", "Eventos", "Olá, {{nome}}! Recebemos sua inscrição para {{evento}}.\n\nPosso confirmar algumas informações para te ajudar a aproveitar o encontro?", "Claro, vamos lá"),
  msg("tp8", "Recuperação de inscrição", "Conversão", "Olá, {{nome}}! Você começou sua inscrição, mas ela ainda não foi concluída.\n\nAconteceu alguma dificuldade? Posso ajudar ou você pode continuar pelo botão abaixo.", "Continuar inscrição"),
  msg("tp9", "Boas-vindas com próximo passo", "Relacionamento", "Olá, {{nome}}! Sou a {{assistente}}, assistente inteligente da {{empresa}}. Que bom ter você por aqui.\n\nO próximo passo é nossa conversa de boas-vindas: vamos alinhar objetivos, apresentar o processo e combinar como a equipe vai te acompanhar.", "Agendar boas-vindas"),
  msg("tp10", "Reagendamento sem pressão", "Confirmação", "Olá, {{nome}}! Se o horário combinado não funcionar mais, tudo bem.\n\nVocê pode escolher uma nova opção, e os lembretes anteriores serão substituídos pelo novo agendamento.", "Escolher outro horário"),
  abm("abm1", "Heads-up de entrega", "Entrega e heads-up", "Olá, {{nome}}! Enviamos algo especial para você na {{empresa_conta}}. Deve chegar nos próximos dias. Me conta quando receber?", null),
  abm("abm2", "Vídeo personalizado", "Vídeo personalizado", "{{nome}}, gravei um vídeo rápido pensando no momento da {{empresa_conta}}: {{gatilho}}. Vale 2 minutos do seu dia.", "Assistir vídeo"),
  abm("abm3", "Material de ROI", "Material de ROI", "{{nome}}, preparei uma estimativa de ganho para a {{empresa_conta}} com base no que conversamos. Posso te enviar?", "Ver estimativa"),
  abm("abm4", "Convite discovery", "Convite discovery", "{{nome}}, que tal uma conversa de 30 minutos para entender as prioridades da {{empresa_conta}} e ver se faz sentido avançar?", "Escolher horário"),
  abm("abm5", "Caso financeiro", "Caso financeiro", "{{nome}}, separei um caso de uma empresa parecida com a {{empresa_conta}} que reduziu atividades manuais. Quer dar uma olhada?", "Ver caso"),
  abm("abm6", "Último contato", "Último contato", "{{nome}}, vou encerrar por aqui para não incomodar. Se em algum momento fizer sentido, é só me responder.", null),
];

/** Retorna só os presets que ainda não existem (por chave). */
export function missingPresets<T extends { key: string }>(presets: T[], existingKeys: (string | null)[]): T[] {
  const have = new Set(existingKeys.filter(Boolean));
  return presets.filter((p) => !have.has(p.key));
}

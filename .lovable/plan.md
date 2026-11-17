# Assistente seguir respondendo sem travar

## O que aconteceu (confirmado no banco)
- A última mensagem do Saul ("até o fim deste mês", 16:40) chegou, mas nenhuma resposta foi agendada.
- Logo antes, a cópia da resposta da assistente voltou do WhatsApp e foi gravada como escrita "no celular" (balão duplicado). Isso mostra que o endereço público que recebe mensagens ainda rodava a versão antiga, que passava a conversa para humano. Com a conversa em "humano" naquele instante, a mensagem seguinte foi ignorada.
- Há também uma tarefa de resposta presa como "executando" desde 16:39.

## O que vou fazer
1. **Responder agora o Saul**: apagar o balão duplicado e agendar a resposta para "até o fim deste mês".
2. **Rede de segurança automática**: a cada minuto o processador procura conversas com a assistente ativa cuja última mensagem é do cliente e ficou sem resposta há mais de 30s, e agenda a resposta (sem duplicar). Assim, mesmo que algo falhe, ela retoma sozinha.
3. **Destravar tarefas presas**: tarefas "executando" com prazo vencido voltam para a fila.
4. **Proteção extra contra a cópia**: se a cópia do WhatsApp chegar antes do registro da resposta ser confirmado, reconhecer pelo mesmo texto enviado pela assistente nos últimos minutos, e nunca passar para humano por isso.
5. **Confirmar a versão publicada** do endereço que recebe mensagens, simulando uma cópia e uma nova mensagem do cliente.

## Detalhes técnicos
- `revenue.server.ts`: função `sweepPendingAiReplies` chamada em `/api/public/hooks/revenue-worker` e no processamento inline do webhook; exec_key `ai:<conv>:sweep:<lastInboundId>`.
- `claim_jobs`: reclamar também jobs `executando` com `lease_until < now()`.
- Eco: casar por `body` com mensagens `sent_by='assistente'` (com ou sem provider_message_id) dos últimos 5 min antes de inserir como "aparelho".
- Teste em `revenue-core` para a regra "última mensagem do cliente sem resposta → precisa responder".

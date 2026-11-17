# Assistente seguir respondendo sem travar

## O que aconteceu (confirmado no banco)
- A última mensagem do Saul ("até o fim deste mês", 16:40) chegou, mas nenhuma resposta foi agendada.
- Logo antes, a cópia da resposta da assistente voltou do WhatsApp e foi gravada como escrita "no celular" (balão duplicado). Isso mostra que o endereço público que recebe mensagens ainda rodava a versão antiga, que passava a conversa para humano. Com a conversa em "humano" naquele instante, a mensagem seguinte foi ignorada.
- Há também uma tarefa de resposta presa como "executando" desde 16:39.

## O que vou fazer
1. **Responder agora o Saul**: apagar o balão duplicado e agendar a resposta para "até o fim deste mês".
2. **Rede de segurança leve**: em vez de varrer todas as conversas, a verificação olha só as conversas com a assistente ativa que tiveram mensagem nos últimos 10 minutos (uma única consulta pequena, com índice). Se a última mensagem for do cliente e estiver sem resposta há mais de 30s, agenda a resposta sem duplicar. Sem consultas extras quando não há conversa recente.
3. **Destravar tarefas presas**: tarefas "executando" com prazo vencido voltam para a fila.
4. **Proteção extra contra a cópia**: se a cópia do WhatsApp chegar antes do registro da resposta ser confirmado, reconhecer pelo mesmo texto enviado pela assistente nos últimos minutos, e nunca passar para humano por isso.
5. **Confirmar a versão publicada** do endereço que recebe mensagens, simulando uma cópia e uma nova mensagem do cliente.

## Detalhes técnicos
- `revenue.server.ts`: `sweepPendingAiReplies` só no worker (não no webhook). Uma consulta: `conversations` com `handling='ia'`, `is_group=false`, `last_message_at` entre now()-10min e now()-30s, limite 50; usa um campo novo `last_inbound_at`/`last_from_me` gravado no próprio update que o webhook já faz (zero consulta extra). Índice parcial `(last_message_at) where handling='ia' and not is_group`. exec_key `ai:<conv>:sweep:<last_message_at>`.
- Também remover leituras desnecessárias no webhook (reaproveitar a conversa já carregada).
- `claim_jobs`: reclamar também jobs `executando` com `lease_until < now()`.
- Eco: casar por `body` com mensagens `sent_by='assistente'` (com ou sem provider_message_id) dos últimos 5 min antes de inserir como "aparelho".
- Teste em `revenue-core` para a regra "última mensagem do cliente sem resposta → precisa responder".

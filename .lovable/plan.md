# Assistente que não respondeu + vários números no aviso de conversão

## O que aconteceu com a mensagem do Saul
- A mensagem chegou e a conversa está com a assistente (modo IA).
- A IA chegou a escrever a resposta, mas a tarefa ficou travada em "executando" e nunca foi enviada (duas tarefas assim: 16:01 e 16:19).
- Motivo provável: a resposta é gerada dentro do próprio aviso que a Z-API manda. Antes dela roda o processamento antigo dos grupos (nomes, fotos, humor), e tudo junto passa do tempo que a Z-API espera; a requisição é cortada no meio. Como o agendador de cada minuto só roda no app publicado, ninguém retoma a tarefa no ambiente de teste.

## Correções
1. **Responder primeiro:** no aviso da Z-API, gerar e enviar a resposta da assistente antes do processamento dos grupos.
2. **Retomar tarefas travadas também no teste:** adicionar um agendamento a cada minuto que chama o mesmo processador de tarefas no endereço público de teste (o mesmo que a Z-API já usa). Assim, se algo for cortado, a resposta sai no minuto seguinte.
3. **Destravar as duas tarefas do Saul** (sem reenviar em dobro: a mais antiga é cancelada, a mais recente é processada).
4. **Testar de verdade:** simular uma mensagem do Saul e conferir que a resposta da assistente aparece em Conversas e sai pela Z-API.

## Aviso de conversão com vários números
- Em Configurações → Formulários do site, trocar o campo único por uma lista: adicionar e remover números (com DDD), até 5.
- Cada conversão manda o aviso para todos os números da lista, um envio por número, sem duplicar se o formulário for reenviado.
- O número já salvo hoje é mantido como primeiro da lista.
- Teste para a regra de limpar/validar e remover números repetidos.

## Detalhes técnicos
- `src/routes/api/public/revenue/webhook/$secret.ts`: mover `processJobs(3)`/`processOutbox(5)` para antes de `processLegacyZapi`.
- Novo agendamento HTTP (cron 1 min) para `/api/public/hooks/revenue-worker` no domínio `project--<id>-dev.lovable.app`, com o mesmo segredo do cron atual.
- `tenants.settings.conversion_notify_phones: string[]` (lê `conversion_notify_phone` antigo como fallback); `saveConversionNotify` aceita array; `notifyConversion` faz um enqueue por número com `action_key` `conv-notify:<submissionId>:<telefone>`.
- Função pura `normalizeNotifyPhones` em `revenue-core.ts` com testes.

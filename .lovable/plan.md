# Resposta da assistente sair rápido, sem ficar em "enviando…"

## O que aconteceu (confirmado)
- A resposta para "sim sou" foi criada pela IA às 17:10:24 e ficou travada em "enviando" na fila de envio.
- O registro mostra que o WhatsApp desistiu de esperar o app (pedido cancelado após ~8s). O app gera a resposta da IA dentro desse mesmo pedido; quando ele é cancelado, o envio é cortado no meio.
- Envios presos em "enviando" nunca voltam para a fila, e a conferência por minuto só roda no app publicado.

## O que vou fazer
1. **Responder ao WhatsApp na hora** e continuar o trabalho (IA + envio) em segundo plano, para o pedido não ser cortado. A resposta deve sair em poucos segundos.
2. **Retomar envios presos**: se um envio ficar em "enviando" além do prazo e o WhatsApp não tiver confirmado, ele volta para a fila uma única vez. Se a cópia da mensagem já tiver chegado, é marcado como enviado (não duplica).
3. **Ao abrir a conversa**, se houver resposta presa há mais de 1 min, a tela pede para reprocessar (consulta leve, só daquela conversa) — funciona também antes de publicar.
4. **Várias camadas para sempre funcionar**: (a) envio em segundo plano logo que a mensagem chega; (b) a cada nova mensagem que chega, o app também tenta enviar o que estiver atrasado; (c) a conferência por minuto (ativa ao publicar) retoma qualquer resposta que faltou; (d) a tela de Conversas reprocessa ao abrir. Se mesmo assim um envio falhar 3 vezes, a conversa mostra "falhou" com botão "Reenviar" em vez de ficar parada.
5. **Testes automáticos** para as regras: retomar envio preso, não duplicar quando a cópia já chegou, responder cliente sem resposta.
6. **Liberar agora** a resposta presa do Saul.

## Detalhes técnicos
- Webhook `$secret.ts`: usar o `waitUntil` do contexto de execução do Worker (confirmar disponibilidade no TanStack Start/Cloudflare) para `processJobs`/`processOutbox`/legado; resposta 200 imediata. Se `waitUntil` não estiver disponível, processar antes só a gravação e deixar o envio para o passo 3 + cron.
- `claim_outbox`: incluir `status='enviando' AND lease_until<now() AND provider_id IS NULL AND attempts<2`; antes de reenviar, checar se a mensagem ligada já tem `provider_message_id` (eco recebido) → marcar `enviado`.
- Server function `retryStuckConversation(conversationId)` com checagem de tenant, chamada pela tela de Conversas.

# Assistente em piloto automático até um operador assumir

## O que aconteceu
- A assistente enviou a resposta ao Saul. Segundos depois, o WhatsApp devolveu a cópia dessa mesma mensagem ("enviada pelo celular conectado").
- O app não reconheceu a cópia como sendo da assistente: gravou a mensagem duas vezes (aparece "aparelho" + "assistente") e, pela regra "mensagem enviada pelo celular = atendimento humano", passou a conversa para humano.
- Quando o cliente mandou "um gateway de pagamento", a conversa estava como humano, então nenhuma resposta foi criada.

## Correções
1. **Reconhecer as mensagens da própria assistente:** quando a cópia de uma mensagem que o app enviou voltar do WhatsApp, ela é ligada à mensagem original (sem duplicar o balão) e não muda o atendimento.
2. **Só operador muda para humano:** a conversa sai do piloto automático apenas quando um operador clica para assumir, responde pela tela ou escreve de verdade pelo celular (mensagem que não foi enviada pelo app). Pedido do cliente por humano continua colocando na fila de espera.
3. **Limpar a conversa do Saul:** remover o balão duplicado, manter em piloto automático e responder à mensagem "um gateway de pagamento" que ficou sem resposta.
4. **Testar:** simular a cópia vinda do WhatsApp e uma nova mensagem do cliente, conferindo que a conversa continua com a assistente e que ela responde. Adicionar teste para a regra "cópia da própria mensagem não vira atendimento humano".

## Detalhes técnicos
- `revenue.server.ts` `processOutbox`: ao enviar, gravar também `integration_id` na mensagem (hoje só grava `provider_message_id`, por isso a busca de duplicado por integração não encontra).
- `handleWebhook`: buscar mensagem existente por `tenant_id + provider_message_id` (com ou sem `integration_id`); se existir, apenas completa o vínculo e retorna, sem aplicar `human_on_device`.
- Regra pura em `revenue-core.ts` (ex.: `deviceMessageMeansHuman(existingSentBy)`) com teste.
- Ajuste de dados: apagar a mensagem duplicada `sent_by='aparelho'` com o mesmo `provider_message_id` e enfileirar `ai_reply` para a conversa.

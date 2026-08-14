# Respostas de botões: corrigir "(unknown)" e registrar no CRM

## O problema confirmado

Nos eventos recebidos, a resposta de um botão chega assim (evento real capturado agora):

```text
buttonsResponseMessage: { buttonId: "sim_1", message: "Sim" }
referenceMessageId: DE3D39ACCF217E4B1C25
```

O normalizador de mensagens (`extractBody`) não conhece esse formato: não há `text`, `image`, etc.,
então a mensagem é salva sem corpo e com tipo `unknown` — é por isso que aparece "(unknown)" no histórico.

## O que vou fazer

### 1. Exibir corretamente a resposta do botão

- Reconhecer `buttonsResponseMessage`, `listResponseMessage` e variantes (`hydratedButton`, `templateButtonReply`)
  no normalizador, gravando o rótulo clicado como corpo da mensagem (ex.: "Sim") e o tipo `button_reply`.
- Vincular a resposta à mensagem original usando `referenceMessageId`, para o histórico mostrar
  a qual pergunta o membro respondeu.
- No chat do grupo, respostas de botão ganham um selo discreto "resposta de botão" com o rótulo.

### 2. Registrar a interação no CRM

Nova tabela de eventos de botão, com um registro por clique:
telefone do membro, grupo (quando houver), rótulo e ID do botão, ID da mensagem original,
e a data/hora do clique. Gravada em tempo real pelo webhook, sem duplicar (mesmo clique reprocessado
não gera dois registros).

Também atualizo a "última interação" do membro nesse momento, então quem clica em botão passa a
contar como ativo.

### 3. Seção de insights do membro

Na aba **Membros**, cada linha ganha um botão "Insights" que abre um painel lateral com:

- Cabeçalho: foto, nome, telefone, grupos e aniversário.
- **Interações com botões**: linha do tempo com o botão clicado, a mensagem que originou,
  o grupo e quando aconteceu (data/hora + "há 2 dias").
- Contadores: total de cliques, último clique, botão mais clicado.
- **Últimas mensagens** do membro (texto curto, tipo e data), para contexto.

Painel vazio mostra "Nenhuma interação registrada ainda" em vez de tabela vazia.

## Detalhes técnicos

- `src/lib/whatsapp-normalize.server.ts`: `extractBody` passa a tratar `buttonsResponseMessage` /
  `listResponseMessage` / `templateButtonReplyMessage`, retornando `{ body: label, type: "button_reply" }`;
  `normalizeMessage` usa `referenceMessageId` como `reply_to_message_id` quando não há `referencedMessage`.
- Migração: `public.whatsapp_button_events` (`id`, `message_id` unique, `reference_message_id`, `chat_id`,
  `group_id`, `phone`, `lid`, `button_id`, `button_label`, `clicked_at`, `created_at`) + índices por
  `phone` e `clicked_at`, `GRANT SELECT` para `authenticated`, `GRANT ALL` para `service_role`,
  RLS habilitado com leitura para usuários autenticados (escrita apenas pelo webhook via service role).
- `src/routes/api/public/zapi-webhook.ts`: após o upsert da mensagem, detecta a resposta de botão e faz
  upsert em `whatsapp_button_events` por `message_id`; mantém a captura de identidade já existente.
- `src/lib/gcom.functions.ts`: nova server fn `getMemberInsights({ phone })` retornando eventos de botão
  (com o corpo da mensagem original resolvido) + últimas mensagens + agregados.
- `src/components/member-insights-sheet.tsx`: novo `Sheet` consumido por `src/routes/_app.membros.tsx`.

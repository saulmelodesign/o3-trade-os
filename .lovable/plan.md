# Nomes via API + CRM de botões interativos

## Situação medida agora

- `whatsapp_contact_identity`: 438 contatos, **15 com nome** e 238 com foto.
- No histórico (`whatsapp_messages`) existem apenas **15 remetentes distintos** — ou seja, hoje o nome só chega para quem já mandou mensagem. Os outros 423 nunca produziram evento com nome.
- O pipeline já tenta várias fontes (`/contacts`, `/contacts/{phone}`, metadata de grupo, histórico). **Não está confirmado** se a API está devolvendo nome para esses 423 e o app descarta, ou se a API realmente não devolve nada. Isso será medido antes de mudar a estratégia.
- Não existe nenhum registro de clique em botão: nenhuma tabela/coluna de eventos de botão, e o normalizador não reconhece `buttonsResponseMessage` (por isso a resposta aparece como "unknown").

## Etapa 1 — Diagnóstico dos nomes via API (primeiro passo, obrigatório)

Rodar um probe de leitura sobre uma amostra (~30) de participantes sem nome, registrando por telefone o que cada endpoint devolve (`/contacts` paginado, `/contacts/{phone}`, `/chats/{phone}`, `group-metadata`), com o campo bruto retornado.

Resultado possível A — a API devolve nome e estamos descartando: corrigir a leitura/prioridade de campos e reprocessar tudo em lote.
Resultado possível B — a API não devolve nome (privacidade/`@lid`): a Etapa 2 passa a ser o caminho oficial e o app deixa isso explícito na tela, sem prometer o impossível.

## Etapa 2 — Nome garantido na tela

- Prioridade final: nome original da API (`vname` > `notify`/`pushname` > `senderName` do webhook) > **nome alternativo manual** > `Participante • 6880`.
- Botão “Buscar nomes ausentes” passa a mostrar um relatório real: quantos consultados, quantos resolvidos, e quantos bloqueados por privacidade — com a fonte de cada nome.
- Edição de nome manual direto na lista de Membros e na aba do grupo, gravando com a fonte `manual` (nunca sobrescrita pela API).

## Etapa 3 — CRM: registro dos cliques em botões

- Reconhecer no webhook as respostas de botão (`buttonsResponseMessage`, `listResponseMessage`, `templateButtonReplyMessage`): a mensagem passa a exibir o rótulo do botão em vez de “unknown”.
- Nova tabela de interações de botão guardando: telefone, grupo/chat, id e rótulo do botão, mensagem de origem, e **horário exato do clique**.
- Cada clique também atualiza a “última interação” do membro.

## Etapa 4 — Insights do membro

Nova seção de insights ao abrir um membro em **Membros**:

- Histórico cronológico de cliques (rótulo do botão, grupo/chat, data e hora).
- Filtro por período: 7 dias, 30 dias, 90 dias e intervalo personalizado.
- Contadores: total de cliques, botão mais clicado, último clique.
- Contexto: últimas mensagens do membro ao lado do histórico de botões.

## Detalhes técnicos

- Probe da Etapa 1 como server fn de diagnóstico (somente leitura), reaproveitando `src/lib/zapi.server.ts`; saída consolidada por telefone/endpoint/campo.
- Escrita de nome continua exclusivamente por `recordContactIdentity` em `src/lib/contact-identity.server.ts` (regra de confiança já existente, `manual` = 100).
- `extractBody` em `src/lib/whatsapp-normalize.server.ts` ganha os tipos de resposta de botão → `message_type = 'button_reply'`, `body` = rótulo, vínculo com a mensagem original via `referenceMessageId`.
- Migração cria `public.whatsapp_button_events` (phone, chat_id, group_id, button_id, button_label, source_message_id, clicked_at) com índices por telefone/data, RLS habilitada, GRANTs para `authenticated`/`service_role` e escrita apenas pelo webhook (service role).
- Gravação do evento em `src/routes/api/public/zapi-webhook.ts`, idempotente por `message_id`.
- Leitura dos insights por server fn nova em `src/lib/gcom.functions.ts` (agregados + lista paginada por período); UI em `src/routes/_app.membros.tsx`.

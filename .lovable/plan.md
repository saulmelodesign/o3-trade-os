# Botões no histórico, insights de grupo e comunidade, fotos e membros

## O que foi verificado agora

- No histórico, 18 mensagens estão salvas como tipo `unknown` sem texto. Os eventos correspondentes mostram que são mensagens de botão: o payload traz `buttonsMessage` (envio, com a lista de botões) e `buttonsResponseMessage` (resposta, com `message` e `buttonId`). A normalização atual não trata nenhum dos dois, então cai no fallback `unknown`.
- Exemplo real capturado: envio "Gostou do conteúdo? ..." com botões `Sim` / `Não`, e a resposta `Sim` (`buttonId: entrar-grupo`) do participante 5511999227272 no grupo Teste Cami.
- Fotos: a mesma imagem de perfil está atribuída a 11 telefones diferentes (um único arquivo repetido 5+2+2+2 vezes, e outro em 4). No recebimento do webhook, quando não há foto do remetente o código usa `payload.photo`, que é a foto do **chat** (a foto do grupo) — é essa a origem da imagem de grupo aparecendo como avatar de pessoa.
- Membros em grupo errado: dois grupos ainda têm mais participantes salvos do que o WhatsApp informa — Azify News (34 oficiais / 36 salvos) e Azify Partners (34 / 35). A reconciliação já existe no código, mas esses grupos não foram sincronizados depois dela (última sincronização 17/08 18:11-18:12; o grupo sincronizado às 20:24 está correto). Também existem grupos com nomes repetidos (dois "Azify News", dois "Azify Partners"), que confundem a leitura na tela.

## Correções e novidades

### 1. Mensagens de botão no histórico

- Passar a interpretar `buttonsMessage` (mostra o texto da mensagem + os botões oferecidos) e `buttonsResponseMessage` (mostra a resposta escolhida).
- No histórico do grupo, a resposta aparece como "respondeu: Sim" ligada à mensagem original, em vez de "(unknown)".
- Corrigir retroativamente as 18 mensagens já salvas, reprocessando os eventos guardados.

### 2. Registro e insights de botões no grupo

- Guardar cada clique em botão: quem clicou, qual botão, texto, mensagem de origem, grupo e horário exato.
- Nova aba **Insights** na página do grupo, com:
  - engajamento: mensagens recebidas, participantes ativos, taxa de resposta;
  - desempenho de cada campanha de botões (quantos clicaram em cada opção, % de resposta);
  - quem clicou, com nome e horário;
  - filtro por período (7 / 30 / 90 dias).

### 3. Insights na Gestão de Comunidade

Na página de grupos, acima/à esquerda: bloco de insights consolidado com melhores horários (mapa hora x dia), melhores dias da semana, evolução de engajamento e grupos mais ativos, com filtro de período. A **Agenda de Posts** passa a ficar à direita desse bloco de insights (duas colunas no desktop, empilhado no mobile).

### 4. Fotos de perfil erradas

- Parar de usar a foto do chat como avatar da pessoa: só a foto do próprio remetente é aceita.
- Limpeza: remover os avatares que estão repetidos entre telefones diferentes (foto de grupo aplicada a pessoas) e buscar novamente a foto individual de cada um; quem não tiver foto pública fica com as iniciais.

### 5. Membros aparecendo em grupo errado

- Rodar a reconciliação em todos os grupos para eliminar as sobras (2 em Azify News, 1 em Azify Partners) e confirmar contagem salva = contagem oficial.
- Nas listas, quando dois grupos tiverem o mesmo nome, mostrar um sufixo distintivo para não parecer que o membro está no grupo errado.

## Detalhes técnicos

- `src/lib/whatsapp-normalize.server.ts`: `extractBody` ganha ramos para `buttonsMessage` (tipo `buttons`, corpo = texto + opções) e `buttonsResponseMessage` (tipo `button_reply`, corpo = texto escolhido); expor `button_id`/`button_text` no retorno normalizado.
- Migração: tabela `public.whatsapp_button_events` (`group_id`, `chat_id`, `phone`, `message_id`, `source_message_id`, `button_id`, `button_text`, `clicked_at`) com GRANTs (`authenticated` leitura, `service_role` total), RLS habilitada e política de leitura para autenticados; índices por `group_id`/`clicked_at`.
- `src/routes/api/public/zapi-webhook.ts`: gravar o evento de botão na nova tabela; trocar `asString(payload.senderPhoto) ?? asString(payload.photo)` por apenas `senderPhoto` (o `photo` é do chat).
- Backfill: rota interna que relê `whatsapp_events` com `buttonsResponseMessage`/`buttonsMessage` e regrava `whatsapp_messages` + `whatsapp_button_events`; e limpeza dos `avatar_url` duplicados em `whatsapp_contact_identity`/`whatsapp_contact_aliases` seguida de `syncProfilePhotos({ refresh: true })`.
- Novas server fns em `src/lib/group-insights.functions.ts` (+ `.server.ts`): `getGroupInsights({ groupId, days })` e `getCommunityInsights({ days })` agregando `whatsapp_messages` e `whatsapp_button_events`.
- UI: nova `TabsContent value="insights"` em `src/routes/_app.grupos.$groupId.tsx`; em `src/routes/_app.grupos.index.tsx`, grid de duas colunas com insights à esquerda e a Agenda de Posts à direita.
- Reconciliação: acionar `revalidateGroupMembers` para cada grupo (já implementado) e verificar as contagens depois.

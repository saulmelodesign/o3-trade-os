# Sincronização confiável de nomes originais do WhatsApp

## Diagnóstico confirmado

A documentação oficial e os dados atuais mostram dois pontos distintos:

- Existem **435 participantes**, mas somente **3 identidades têm nome original** no cadastro canônico (2 `pushname`, 1 `vname`); 433 estão marcadas como `missing`.
- Nos eventos recentes já há nomes que não chegaram ao cadastro canônico: o webhook recebeu, por exemplo, `senderName: "Joice Mendonça"`, `"Eliane Silva"`, `"VaneG"`, `"Saul"` e `"Cami"`.
- O código possui pipelines concorrentes, lendo e gravando nomes em três tabelas diferentes. As telas de Grupo e Membros não usam consistentemente a identidade canônica.
- O job automático consulta listas de contatos e chats, mas **não consulta o endpoint individual `contacts/{phone}` para cada participante pendente**, onde a documentação informa o campo `notify` (nome configurado pelo próprio usuário no WhatsApp).

A documentação oficial confirma:

- `notify`: nome informado nas configurações do WhatsApp — melhor fonte automática para o nome original.
- `senderName`: nome exibido do remetente, recebido quando a pessoa envia uma mensagem.
- `name`, `short` e normalmente `vname`: podem refletir agenda/vCard e não serão usados como nome original.
- Metadata de grupo não garante nome: frequentemente entrega apenas telefone/LID.
- Para participantes expostos somente como `@lid`, silenciosos e sem número conhecido, o WhatsApp bloqueia a conversão por privacidade. Nenhuma API pode garantir o nome nesses casos.

Portanto, “infalível” no sentido de descobrir 100% dos nomes originais não é tecnicamente possível. A solução será infalível no comportamento: aproveitar todas as fontes legítimas, nunca substituir um nome original por agenda, nunca perder um nome já descoberto e usar o **nome alternativo manual** escolhido como fallback.

## Implementação

### 1. Uma única identidade canônica

- Tornar `whatsapp_contact_identity` a única fonte de verdade para nome original, LID, telefone, foto, origem, confiança e datas de tentativa/confirmação.
- Fazer Grupo, Membros, histórico e disparos lerem a mesma resolução.
- Preservar `community_member_profile.display_name` como nome alternativo manual separado; ele nunca será promovido a “original”.
- Parar os sincronizadores legados de escrever diretamente em aliases e participantes; todos passarão por `recordContactIdentity`, que impede fontes fracas de sobrescrever `notify`/`senderName`.

### 2. Corrigir a captura em tempo real

- No webhook, aceitar `senderName`, `notifyName`, `notify`, `pushName`, `pushname` e `chatName` somente quando associados ao remetente da mensagem.
- Associar corretamente `participantPhone` + `participantLid` nos grupos.
- Corrigir a persistência para que cada `ReceivedCallback` com nome atualize a identidade canônica e todos os grupos daquele telefone.
- Reprocessar os eventos já armazenados para recuperar retroativamente nomes como os cinco encontrados na auditoria.

### 3. Backfill ativo de cada participante

Para cada participante sem nome original:

1. Procurar o telefone/LID no histórico local de mensagens e eventos.
2. Consultar **Metadata do contato** individualmente e aceitar `notify` como nome original.
3. Consultar a lista paginada de contatos e aceitar `notify`.
4. Consultar chats e aceitar apenas campos comprovadamente ligados ao perfil, não o nome salvo no dispositivo.
5. Atualizar metadata dos grupos para obter novos vínculos telefone ↔ LID.
6. Manter o participante pendente quando nenhuma fonte legítima responder; não inventar nome.

O job será paginado, retomável, com limite de chamadas, retry com backoff e `last_attempt_at`, para alcançar todos os 435 participantes sem travar a API.

### 4. Reconciliação e automação verificável

- Criar um único job `syncCanonicalContactNames`, usado pelo botão manual e pela rotina automática.
- Registrar cada execução: examinados, nomes encontrados por fonte, erros da API, pendentes e próxima página.
- Executar automaticamente em lotes e priorizar: eventos com nome ainda não aplicados → nunca tentados → tentativa mais antiga.
- Adicionar ação “Sincronizar nomes” com progresso real e relatório final, sem informar sucesso quando zero nomes foram retornados.

### 5. Exibição consistente e fallback manual

Ordem de exibição em todas as telas:

1. Nome original confirmado (`notify`/`senderName`/`pushName`).
2. Nome alternativo manual do CRM, marcado como “alternativo”.
3. `Participante • 6880`, marcado como “aguardando nome original”.

O nome da agenda do aparelho conectado não será usado como original. Quando o webhook descobrir o nome depois, a tela troca automaticamente para o original, mas mantém o alternativo salvo no CRM.

### 6. Testes e validação

- Testes para precedência: original nunca é sobrescrito por agenda, metadata fraco ou fallback manual.
- Testes de payloads de grupo com telefone, somente LID e telefone + LID.
- Teste de webhook com os formatos reais observados no banco.
- Teste de reprocessamento idempotente dos eventos existentes.
- Validação final no banco: comparar participantes, identidades, nomes por fonte e pendentes; validar visualmente Grupo e Membros com o mesmo contato.

## Detalhes técnicos

- Refatorar `contact-identity.server.ts`, `contact-autofill.server.ts`, `community.functions.ts`, `gcom.functions.ts`, `whatsapp-groups.server.ts` e `zapi-webhook.ts` para o pipeline único.
- Adicionar ao cliente Z-API a chamada individual documentada de metadata do contato e tratar resposta/erro por participante.
- Migração apenas se necessária para guardar diagnóstico do job e campos de tentativa; toda tabela nova terá `GRANT`, RLS e políticas no mesmo SQL.
- Não usar nome de agenda (`name`/`short`) como fonte original, conforme requisito.

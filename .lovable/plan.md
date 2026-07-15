## Objetivo

1. Garantir, via testes automatizados, que a listagem de membros do grupo sempre priorize o nome original do WhatsApp (`vname` → `pushname`/`notify`) e nunca o nome salvo no aparelho (`name` da agenda).
2. Implementar um fallback claro para quando nenhum nome “original” estiver disponível, evitando exibir número cru ou nome do aparelho como se fosse pushname.

---

## 1. Refatorar a resolução de nome para função pura testável

Hoje a lógica de escolha do nome vive dentro de dois handlers (`syncGroupMemberNames` e `getCommunityGroupDetail` em `src/lib/community.functions.ts`), o que impede testar sem tocar Supabase/Z-API.

- Criar `src/lib/community-name.ts` (client-safe, sem imports server-only) exportando:
  - `resolveOriginalName(contact, groupMetaName)` → aplica prioridade `vname → pushname → notify → short → groupMetaName`. Retorna `null` se cair só no `name` da agenda.
  - `resolveDisplayName({ profileDisplayName, aliasName, participantName, phone, fallbackLabel })` → prioridade `profile.display_name → alias (se não placeholder) → participant.name (se não placeholder) → fallbackLabel → "+<phone>"`.
  - `looksLikePlaceholder(name)` (movido do arquivo atual).
  - `formatPhoneFallback(phone)` → gera algo mais legível que `+5511999999999` (ex.: `+55 11 9 9999-9999`) para o fallback final.
- Atualizar `syncGroupMemberNames` e `getCommunityGroupDetail` para consumir estas funções puras — comportamento inalterado, só extração.

## 2. Fallback quando não há pushname/vname

Regra do fallback ao abrir o grupo (aplicada em `getCommunityGroupDetail`):

```text
1. community_member_profile.display_name (edição manual do admin)
2. whatsapp_contact_aliases.alias      (pushname sincronizado — origem confiável)
3. whatsapp_group_participants.name    (se NÃO for placeholder e NÃO for igual ao "name" da agenda conhecido)
4. Primeiro nome do e-mail/telefone formatado: formatPhoneFallback(phone)
5. "Membro <últimos 4 dígitos>"        (fallback final legível)
```

- Marcar cada membro com `name_source: "profile" | "pushname" | "participant" | "phone" | "generic"` para o front poder exibir um badge discreto quando `name_source !== "pushname" && name_source !== "profile"` (ex.: ícone/tooltip “Nome original indisponível”).
- Ajustar `CommunityMember` type e o card de membro em `src/routes/_app.grupos.$groupId.tsx` para mostrar esse indicador quando aplicável — sem alterar layout base.

## 3. Testes de integração

Adicionar Vitest (já compatível com o projeto) e criar `src/lib/__tests__/community-name.test.ts` cobrindo os cenários abaixo com fixtures inline (sem rede):

Prioridade de nome original (`resolveOriginalName`):
- retorna `vname` quando presente, ignorando `name` de agenda.
- cai para `pushname` quando `vname` ausente.
- cai para `notify` quando `pushname` ausente.
- cai para `short`.
- NUNCA retorna `name` (agenda) quando existe qualquer campo original.
- retorna `null` quando só existe `name` da agenda → sinaliza que fallback deve entrar.

Fallback de exibição (`resolveDisplayName`):
- prefere `profile.display_name` sobre alias.
- ignora alias/participant quando começa com `+` ou é só dígitos.
- retorna `formatPhoneFallback` quando nada útil existe.
- retorna “Membro 9999” quando telefone é curto/desconhecido.

Contrato do handler (mockando `zapi.server` e o client admin):
- `src/lib/__tests__/community-sync.test.ts`: monta um mock que devolve `{ name: "João Casa", pushname: "Jo", vname: null, short: null }` e verifica que o participant é atualizado para `"Jo"`, não `"João Casa"`.
- Verifica que quando Z-API só devolve `{ name: "João Casa" }`, o participant NÃO é sobrescrito e `name_source` do resultado final é `"participant"` ou `"phone"`, nunca `"pushname"`.
- Verifica idempotência: rodar duas vezes com o mesmo payload não muda a linha.

Ferramenta:
- Adicionar `vitest` como devDependency + script `test`.
- Mockar `@/integrations/supabase/client.server` e `./zapi.server` com `vi.mock` — os testes rodam 100% em memória, sem tocar Cloud.

## 4. Validação

- `bun run test` verde localmente.
- Abrir `/grupos/<id>` no preview: membros sem pushname aparecem com nome de fallback + indicador; membros com pushname continuam iguais.
- Nenhuma alteração em endpoints públicos, RLS ou schema — apenas código de aplicação e testes.

---

## Detalhes técnicos

- Nenhum arquivo `.server.ts` é importado por `community-name.ts`, então pode ser usado em client e server sem quebrar o guard de import.
- `name_source` é derivado no server e enviado no payload de `getCommunityGroupDetail` — o front não recalcula.
- Testes ficam em `src/lib/__tests__/` para respeitar a convenção do template (não usar `src/server/`).
- Sem mudanças em migrations, RLS, GRANTs, secrets ou middlewares.

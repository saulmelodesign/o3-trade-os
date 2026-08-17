# Corrigir membros aparecendo em grupos onde não participam

## O que foi medido agora

Comparando a contagem oficial do WhatsApp com o que está salvo:

| Grupo | WhatsApp diz | Salvo no app |
|---|---|---|
| Azify News | 34 | **36** |
| Azify Partners | 34 | **35** |
| Fintech Community Brazil | 355 | 355 |
| Azify Team | 27 | 27 |

Ou seja: existem participantes salvos a mais em pelo menos dois grupos. Todas as linhas de participantes foram criadas na importação inicial (24/07) e nunca foram removidas depois.

Causa confirmada na sincronização: ela apenas **insere/atualiza** participantes vindos do WhatsApp e **nunca apaga** quem saiu ou nunca deveria estar ali. Então quem sai do grupo continua listado para sempre, e qualquer linha inserida errado no passado permanece.

Risco adicional identificado no mesmo trecho: quando o WhatsApp entrega um participante apenas com identificador interno (`@lid`, sem telefone), o app procura esse identificador em **qualquer** grupo para descobrir o telefone. Se essa busca errar, um telefone de outro grupo entra no grupo atual.

## Correções

### 1. Sincronização passa a reconciliar a lista (não só somar)

- Ao sincronizar um grupo, montar a lista de telefones que o WhatsApp devolveu e **remover** do app os participantes daquele grupo que não estão nessa lista.
- Trava de segurança: a remoção só acontece quando a consulta ao grupo devolveu uma lista de participantes válida e coerente (nunca apaga tudo por causa de resposta vazia, erro ou lista suspeita muito menor que a contagem oficial do grupo).
- O resultado da sincronização passa a informar quantos participantes foram adicionados e **quantos foram removidos por não pertencerem mais ao grupo**.

### 2. Limpeza única do estado atual

Rodar a reconciliação em todos os grupos para eliminar as sobras existentes (as 3 linhas extras hoje e o que mais aparecer), e conferir depois que contagem salva = contagem do WhatsApp em cada grupo.

### 3. Impedir contaminação por identificador interno

- A conversão de `@lid` para telefone passa a considerar primeiro o próprio grupo; só usa a identidade global quando ela é única e confirmada.
- Participante que vem apenas com `@lid` e sem telefone confiável deixa de gerar linha em outro grupo.

### 4. Sinal na tela

- Na aba do grupo, mostrar a contagem oficial do WhatsApp junto da contagem listada e, quando divergirem, um aviso com o botão "Revalidar membros" (dispara a reconciliação só daquele grupo).
- Em **Membros**, a origem de cada membro continua sendo os grupos reais, então a lista unificada corrige junto.

## Detalhes técnicos

- `src/lib/whatsapp-groups.server.ts` (`syncGroupsFromZapiImpl`): acumular `seenPhones` por grupo e, após o loop de participantes, apagar de `whatsapp_group_participants` as linhas daquele `group_id` fora do conjunto — condicionado a `parts.length > 0` e a um piso de segurança em relação a `participants_count`. `SyncResult` ganha `removed`.
- Ajustar `resolvePhoneFromLid` em `src/lib/contact-identity.server.ts` para aceitar um `groupId` preferencial e só cair no lookup global quando houver exatamente um vínculo conhecido.
- Nova server fn `revalidateGroupMembers({ groupId })` em `src/lib/whatsapp-groups.functions.ts` reaproveitando a mesma reconciliação de um único grupo.
- UI: aviso + botão em `src/routes/_app.grupos.$groupId.tsx`; `getCommunityGroupDetail` passa a devolver `participants_count` oficial junto de `members`.

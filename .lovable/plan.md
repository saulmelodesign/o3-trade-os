## Problema

1. **Redireciona para /auth ao abrir /grupos** — o gate em `src/routes/_app.tsx` chama `supabase.auth.getUser()` dentro de `beforeLoad`. Em recarregamentos com `ssr: false`, essa chamada pode ser resolvida antes do cliente terminar de restaurar a sessão do `localStorage`, então retorna `null` e redireciona mesmo com usuário logado.

2. **Nome exibido é o salvo no aparelho, não o original** — hoje `syncGroupMemberNames` prioriza `meta.name` (que na Z-API é o nome que o dono da instância salvou na agenda) sobre `notify` (que é o pushname que o próprio contato definiu no WhatsApp). O consolidador em `getCommunityGroupDetail` também usa `p.name` do metadata do grupo antes do alias com pushname.

## O que muda

### 1. Gate de autenticação sem race

`src/routes/_app.tsx`:
- Trocar `getUser()` por `getSession()` no `beforeLoad`. `getSession()` lê do storage do cliente sem ida ao servidor, então não sofre o race de hidratação; se não houver sessão, redireciona para `/auth`. O bearer middleware (`attachSupabaseAuth`) e o `requireSupabaseAuth` continuam validando o token nas server functions.

### 2. Nome original do WhatsApp (pushname)

`src/lib/zapi.server.ts`:
- Expandir tipo `ZContact` com o campo `pushname` (alguns payloads Z-API usam essa chave em vez de `notify`).

`src/lib/community.functions.ts` — `syncGroupMemberNames`:
- Nova ordem de prioridade ao resolver nome de cada participante: `vname` (verificado) → `pushname`/`notify` (nome original definido pelo contato) → `short` → só como último recurso `name` (nome salvo no dispositivo).
- Ignorar `metaNames` do `getGroupMetadata` quando o valor é igual ao número (`+55...`) ou vazio; forçar chamada `getContactMetadata` para todo participante quando o nome atual em `whatsapp_group_participants` for vazio, começar com `+` ou for igual ao próprio `metaNames` (que costuma ser o salvo no dispositivo). Isso garante que sincronizações antigas com nome "salvo no aparelho" sejam sobrescritas.
- Persistir o pushname resolvido em `whatsapp_group_participants.name` e em `whatsapp_contact_aliases.alias` (upsert), sempre sobrescrevendo o valor anterior quando o novo é diferente e não é um placeholder.

`src/lib/community.functions.ts` — `getCommunityGroupDetail`:
- Reordenar prioridade em `members.map`: `prof?.display_name` (edição manual do admin) → `alias?.alias` (pushname sincronizado da Z-API) → `p.name` → `+phone`. Já é quase isso, mas remover fallbacks que devolvem o número quando existe alias.

### 3. Forçar re-sync na abertura do grupo

`src/routes/_app.grupos.$groupId.tsx`:
- Ajustar o auto-sync (bloco `autoSyncedRef`) para disparar `syncGroupMemberNames` também quando algum membro tem nome que parece salvo no dispositivo — heurística: nome começando com apelido curto do próprio dono ("Pai", "Mãe", iniciais de 1-2 letras) é difícil detectar; adotar critério simples: rodar 1x por sessão para qualquer grupo, não só quando >40% estão sem nome, para que os nomes antigos (salvos no aparelho) sejam substituídos pelo pushname mais recente.
- Manter o botão "Atualizar nomes" já existente para re-sync manual sob demanda.

## Detalhes técnicos

- Z-API `/contacts/{phone}` retorna `{ name, short, notify, vname, pushname? }`. `notify`/`pushname` é o nome que o contato definiu no próprio perfil do WhatsApp (o "nome original"). `name` é o que a agenda da instância conectada salvou.
- Não altero webhook (`whatsapp_messages.sender_name`) — ele já grava o `senderName` bruto do evento; a exibição usa alias, que passará a refletir o pushname assim que o sync rodar.
- Não mexo em RLS/policies nem em outras telas.

## Arquivos alterados

- `src/routes/_app.tsx`
- `src/lib/zapi.server.ts`
- `src/lib/community.functions.ts`
- `src/routes/_app.grupos.$groupId.tsx`

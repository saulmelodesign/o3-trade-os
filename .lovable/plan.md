
## Problema

O membro `+55 11 9861-6880` aparece como `~ Enzo`. O prefixo `~` é a convenção do WhatsApp para o pushname de participantes que **não estão** na agenda do dono da instância — a Z-API entrega esse valor cru em `group-metadata.participants[].name` e, quando `/contacts/{phone}` volta vazio (contato sem pushname consultável), esse `~ Enzo` acaba sendo persistido em `whatsapp_group_participants.name` e replicado no alias.

Além disso, a foto de perfil só é buscada quando o alias ainda não tem `avatar_url` — se o primeiro sync falhou (rede/instância desconectada), a foto nunca é revisitada.

## Mudanças

### 1) Higienização de nome — `src/lib/community-name.ts`

- Novo helper puro `stripTildePrefix(s)` que remove um único `~` inicial e espaços/nbsp adjacentes (ex.: `"~ Enzo"` → `"Enzo"`, `"~\u00a0Ana"` → `"Ana"`).
- `clean()` passa a aplicar `stripTildePrefix` antes de retornar; assim `resolveOriginalName` e `resolveDisplayName` nunca propagam nome com `~`.
- `looksLikePlaceholder` continua tratando `+55…` e dígitos crus como placeholder — o `~ Enzo` **não** é placeholder (é um nome real), só precisa ter o til removido.

### 2) Sync mais robusto — `src/lib/community.functions.ts`

Em `syncGroupMemberNames`:

- Ao ler `group-metadata`, aplicar `stripTildePrefix` em `p.name`/`p.short` antes de guardar no `metaNames`.
- **Consulta obrigatória a `/contacts/{phone}` para todos os participantes**, ignorando o cache; o retorno (vname/pushname/notify/short) já vem sem `~` na Z-API. Só usa `metaNames` como último recurso.
- Comparar o nome atual salvo já com o til removido, para forçar UPDATE de linhas antigas que ficaram como `~ Enzo`.
- **Foto de perfil**: revisitar `getProfilePicture(phone)` sempre que `avatar_url` for `null` no alias **ou** quando o parâmetro opcional `refreshAvatars: true` for enviado (usado pelo botão "Sincronizar nomes"). Log de erros vira `console.warn` para aparecer em `server-function-logs`.
- Retorno inclui `avatars_refreshed` e `names_cleaned` para exibir no toast.

### 3) UI — `src/routes/_app.grupos.$groupId.tsx`

- O botão **"Sincronizar nomes"** passa `{ refreshAvatars: true }` para forçar novo fetch de fotos.
- Toast mostra: `X nomes atualizados · Y fotos novas`.

### 4) Testes — `src/lib/__tests__/community-name.test.ts`

Adicionar casos:

- `stripTildePrefix` isolado: `"~ Enzo"`, `"~Enzo"`, `"~\u00a0Ana Paula"`, `" ~ João "`, `"Sem til"`, `""`.
- `resolveOriginalName({ pushname: "~ Enzo" })` → `"Enzo"`.
- `resolveOriginalName({}, "~ Grupo X")` → `"Grupo X"`.
- `resolveDisplayName({ participantName: "~ Enzo", phone })` → `{ name: "Enzo", source: "participant" }`.
- Regressão: nomes sem til continuam intocados.

### 5) Sem mudanças

- Schema, RLS, migrações, webhooks, endpoints públicos.
- Middleware / auth (segue no modo preview admin).
- Prioridade `vname → pushname → notify → short → group meta` — só ganha limpeza extra.

## Validação

1. `bunx vitest run src/lib/__tests__/community-name.test.ts` — todos os 20+ casos verdes.
2. Em `/grupos/<id>`, clicar **Sincronizar nomes** → toast reporta atualização.
3. Recarregar: `+55 11 9861-6880` aparece como `Enzo` (sem `~`) e a foto de perfil é buscada se estiver faltando.
4. Verificar via `server-function-logs` (procurar `syncGroupMemberNames`) que não há mais erros silenciosos de `getProfilePicture`.


# Nomes de participantes — solução definitiva

## Problema atual

`syncGroupMemberNames` já tenta `/contacts/{phone}` + `sender_name` do webhook + `/group-metadata`. Mesmo assim muitos membros continuam sem nome porque:

1. `/contacts/{phone}` na Z-API retorna **apenas** o nome da agenda do dono da instância quando o contato está salvo — não expõe `pushname` para números não salvos.
2. `/group-metadata` traz nomes prefixados com `~` (que já limpamos) — mas só existe quando o participante enviou algo no grupo.
3. `sender_name` do webhook só cobre quem falou depois da instância estar conectada.
4. Não usamos hoje o endpoint de histórico do grupo (`/chat-messages/{groupPhone}`) — ele carrega `senderName` (pushname real) de mensagens antigas.

## Endpoints Z-API que resolvem o gap (pesquisados em developer.z-api.io)

| Endpoint | Retorna | Uso |
|---|---|---|
| `GET /chat-messages/{groupId}?amount=1000` | array de mensagens com `senderName` (pushname do autor) | **fonte primária nova** — colhe pushname de todo participante que já mandou msg |
| `GET /contacts/{phone}` | `vname`, `pushname`, `notify`, `short`, `name` | fallback quando participante nunca mandou msg |
| `GET /profile-picture?phone=` | `link` da foto | já usamos; incluído no fluxo |
| `GET /chats/{phone}` | `name` do chat 1:1 | último recurso |
| `POST /phone-exists-batch` | valida se número existe no WhatsApp | filtra números fantasma antes de gastar chamadas |

Modo multi-device NÃO bloqueia `/chat-messages` para grupos (só bloqueia `/chat-messages` de chats 1:1) — confirmado na doc.

## Solução

### 1. Nova função `harvestGroupPushnames` (server, `community.functions.ts`)

Para cada grupo:
1. `fetchChatMessages(groupId, 1000)` — máximo permitido pela Z-API.
2. Percorre mensagens, extrai `{ senderPhone → senderName }`, aplica `stripTildePrefix` + `looksLikePlaceholder`.
3. Faz upsert em `whatsapp_contact_aliases` com `alias=pushname` **apenas** quando:
   - o phone ainda não tem alias, OU
   - o alias atual é placeholder / começa com `~` / é igual ao `name` da agenda.
4. Nunca sobrescreve `community_member_profile.display_name` (manual admin).

### 2. Refatorar `syncGroupMemberNames` para cascata unificada

Nova ordem (mais confiável primeiro):
1. **Histórico do grupo** (`/chat-messages/{groupId}` — chamada 1x no início da função, cache em memória).
2. **sender_name histórico** no banco (já feito).
3. **`/contacts/{phone}`** — só para quem ainda não tem nome após 1+2.
4. **`/group-metadata`** — fallback com strip de `~`.
5. **`/chats/{phone}`** — último recurso.

Vantagem: reduz chamadas HTTP (1 para o grupo inteiro vs N para cada telefone) e captura pushname de participantes silenciosos que outra pessoa mencionou.

### 3. Coluna `name_source` em `whatsapp_contact_aliases`

Migração adicionando:
```sql
ALTER TABLE public.whatsapp_contact_aliases
  ADD COLUMN IF NOT EXISTS name_source text
  CHECK (name_source IN ('manual','pushname','contact_api','group_meta','chat_meta','phone_fallback'));
```

`syncGroupMemberNames` só sobrescreve alias existente se o novo `name_source` for de prioridade igual ou maior. Isso impede regressão (ex.: um `group_meta` com "~" sobrescrever um `pushname` já bom).

### 4. Fallback de exibição garantido

`resolveDisplayName` já retorna `formatPhoneFallback` como último recurso. Adicionar:
- Se `name_source === "phone"` e o telefone existe em `phone-exists-batch`, o card mostra "Membro" + telefone formatado + badge "sem pushname" (já existe).
- Novo botão no cabeçalho do grupo: **"Buscar nomes ausentes"** — chama `harvestGroupPushnames` isoladamente sem tocar em avatares (rápido, uma chamada).

### 5. Job periódico opcional

O endpoint `/api/public/hooks/run-broadcasts.ts` já existe. Adiciono `/api/public/hooks/refresh-names.ts` que roda `harvestGroupPushnames` em todos os grupos ativos — para você configurar pg_cron a cada 6h se quiser deixar rodando.

## Testes

Adiciono em `src/lib/__tests__/community-name.test.ts`:
- Prioridade de `name_source` (pushname > contact_api > group_meta > chat_meta > phone_fallback).
- Não regressão: alias com `name_source=pushname` não é sobrescrito por `group_meta`.
- Harvest ignora `senderName` vazio, `~` puro, e igual ao número.

## Arquivos alterados

- `src/lib/zapi.server.ts` — export `fetchChatMessages` já existe; nenhum novo endpoint HTTP necessário.
- `src/lib/community.functions.ts` — nova `harvestGroupPushnames`, refactor de `syncGroupMemberNames`.
- `src/routes/_app.grupos.$groupId.tsx` — botão "Buscar nomes ausentes" + auto-run do harvest no primeiro load do grupo.
- `supabase/migrations/*` — adiciona coluna `name_source`.
- `src/lib/__tests__/community-name.test.ts` — novos casos.
- `src/routes/api/public/hooks/refresh-names.ts` — endpoint opcional para cron.

## Escopo fora

- Integração com HubSpot (mencionada em pedidos anteriores — segue como próximo passo).
- Migração retroativa dos dados antigos: a primeira execução do novo `syncGroupMemberNames` já cobre.

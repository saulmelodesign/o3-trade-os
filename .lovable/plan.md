# Plataforma de Gestão de Comunidade WhatsApp — plano final

Novo produto derivado deste projeto, focado em **Conversas WhatsApp**, **Playbook de IA**, **Gestão de Comunidade**, **Configurações** e **Créditos**. Z-API como canal único. IA só roda em ação explícita do usuário, com cache e registro de consumo.

## Decisões confirmadas
- **Single-tenant, multiusuário** — uma organização, vários usuários com papéis.
- **Membro pode estar em várias comunidades** — relação N:N via `community_members`.
- **Senha do novo usuário exibida uma vez** no modal ao Admin Master; compartilhamento manual. Nada de e-mail automático no MVP.
- **Créditos** = saldo real do workspace Lovable (`credits--get_credit_balance`) + `credit_usage` interno por ação.

## 1. Hierarquia e guardas
Enum `app_role`: `admin_master`, `analista`. Tabela `user_roles` + função `has_role`.

- **Admin Master**: acesso total (Conversas, Playbooks, Z-API, usuários, créditos, comunidades, envio).
- **Analista**: Gestão de Comunidade + Playbooks autorizados + rodapé de créditos (se flag global ligada). **Bloqueado** de Configurações, Conversas WhatsApp, criar/remover usuários, Z-API e cobrança.

Guardas:
- `src/routes/_authenticated/route.tsx` (managed) protege tudo autenticado.
- `_authenticated/_admin/route.tsx` chama `has_role('admin_master')` no `beforeLoad` (client-side) e re-valida em toda server function.
- `/conversas` também sob `_admin` (PRD §7 exige).
- Sidebar filtra itens por papel.

## 2. Menu e telas

**Admin Master**: Conversas WhatsApp · Playbook de IA · Gestão de Comunidade · Configurações
**Analista**: Playbook de IA · Gestão de Comunidade
**Rodapé** (ambos, conforme flag): saldo Run Credits + link "detalhes" (somente admin).

### 2.1 Conversas WhatsApp
Lista paginada por cursor (`last_message_at desc`) com foto/nome/telefone/status/não-lidas. Busca por nome/telefone, filtros por status e responsável. Thread paginada, envio de texto via Z-API, atribuição de responsável, atualização por webhook + Realtime só na conversa aberta. Botões manuais de IA: "Gerar resposta", "Resumir conversa", "Sugerir próximo passo".

### 2.2 Playbook de IA
CRUD com escopo (global / comunidade / conversa), flags `authorized_for_analysts` e `analyst_can_edit`, campos: objetivo, instruções, tom, regras, respostas padrão (jsonb), contexto de uso, status.

### 2.3 Gestão de Comunidade
- Lista de comunidades (CRUD).
- **Membros** por comunidade: foto, nome, telefone (chave), tags, última interação, status. Busca, filtros, CRUD de tags, histórico. Um membro (`phone` único global) pode pertencer a N comunidades via `community_members`.
- **Mensagens/broadcast**: manual ou "Criar com IA" (tipos: Post, Enquete, Notícia, Aviso, CTA). Ideia inicial → IA gera (com cache) → usuário edita → confirma envio manual. Segmentação por tag/comunidade. Nunca envia sozinho.

### 2.4 Configurações (Admin Master)
Abas:
- **Usuários**: criar (email + hierarquia), senha gerada no servidor (`crypto.randomBytes`), exibida uma única vez no modal, hash gerenciado pelo Supabase Auth. Editar, desativar, hierarquia, último acesso.
- **Z-API**: metadados + status/webhook URL. Tokens ficam em secrets (`ZAPI_INSTANCE_ID`, `ZAPI_TOKEN`, `ZAPI_CLIENT_TOKEN`) — nunca no cliente. Botão "testar conexão", logs recentes.
- **Créditos**: saldo do workspace, consumo por usuário e por ação, histórico, flag "Analista vê rodapé".
- **Permissões**: flags por playbook.
- **Globais**: nome, comunidade padrão.

## 3. Créditos e Run Credits
Helper único server-side para toda chamada de IA:
1. Calcula `prompt_hash = sha256(playbook_id + normalized_prompt + context_key)`.
2. `ai_generations` hit → devolve sem gastar.
3. Miss → chama gateway (`google/gemini-3-flash-preview`), grava resultado + `credit_usage`.
Rodapé lê `credits--get_credit_balance` do workspace + agregado local por período. Atualiza por invalidate após ação. Sem polling.

## 4. Banco (schema principal)
Todas em `public`, RLS + GRANTs completos.

- `profiles` (id = auth.users.id, name, email, status, last_login_at)
- `user_roles` (user_id, role) + `has_role`
- `communities` (name, description, created_by, status)
- `members` (id, name, phone **unique global**, profile_picture_url, status, timestamps)
- `community_members` (community_id, member_id, tags text[], last_interaction_at, PK composta)
- `conversations` (member_id, phone, zapi_chat_id, status enum, assigned_to, last_message_at)
- `messages` (conversation_id, sender_type, sender_name, phone, message_body, message_type, zapi_message_id **unique**, direction, delivery_status, created_at) — índice `(conversation_id, created_at desc)`
- `ai_playbooks` (nome, objetivo, instruções, tom, rules jsonb, default_responses jsonb, context_scope, community_id, status, authorized_for_analysts, analyst_can_edit, created_by)
- `ai_generations` (user_id, playbook_id, source_type, source_id, prompt_hash **unique**, prompt, generated_content, generation_type, credits_used)
- `credit_usage` (user_id, action_type, credits_used, reference_type, reference_id)
- `app_settings` (setting_key pk, setting_value jsonb)
- `zapi_settings` (instance_id, webhook_url, status, timestamps — **sem tokens**)
- `whatsapp_events` (event_type, payload jsonb) — auditoria
- `app_logs` (level, scope, message, meta jsonb)

Índices conforme PRD §16.4.

RLS resumida:
- Admin Master lê/escreve tudo via `has_role`.
- Analista: SELECT `members`, `community_members`, `communities`, `ai_playbooks` autorizados; UPDATE `community_members.tags`; INSERT `ai_generations` próprios. **Sem acesso** a `conversations`, `messages`, `zapi_settings`, `app_settings`, `user_roles`, `credit_usage` (exceto próprio agregado se flag ligada).

## 5. Integração Z-API
- Cliente server-only em `src/lib/zapi.server.ts` lendo secrets.
- Webhook `POST /api/public/zapi-webhook`: valida `Client-Token`, dedupe por `zapi_message_id`, upsert em `messages`/`conversations`/`members`, cria membro se telefone novo, sempre responde 200. Não chama IA.
- Envio: server fn `sendMessage` (Admin Master ou responsável).
- Foto de perfil buscada sob demanda e cacheada em `members.profile_picture_url`.

## 6. Serviços (organização de código)
`src/lib/*.functions.ts` (RPCs) + `.server.ts` (helpers privados): `auth`, `users`, `permissions`, `zapi`, `conversations`, `messages`, `members`, `communities`, `ai` (cache), `credits`, `settings`, `logging`. Nada de acesso direto do front a Z-API ou IA.

## 7. Segurança
- Senhas via Supabase Auth (nunca hash próprio).
- Secrets Z-API e `LOVABLE_API_KEY` só no servidor.
- Toda server fn re-valida papel.
- Webhook valida `Client-Token`.
- Logs sem token/PII.

## 8. Ordem de entrega (MVP §20)

1. Skeleton TanStack Start + auth + `user_roles` + layouts `_authenticated`/`_authenticated/_admin` + sidebar por papel.
2. Configurações → Usuários (criar com senha gerada exibida no modal).
3. Configurações → Z-API (secrets, webhook URL, teste de conexão).
4. Webhook + tabelas de mensagens/conversas/membros.
5. Conversas WhatsApp (Admin): lista, thread, envio, realtime.
6. Comunidades + Membros (N:N, tags, busca, histórico).
7. Playbook de IA (CRUD, escopos, flags).
8. "Criar com IA" (tipos, cache, edição, envio manual).
9. Créditos: registro, agregação, rodapé, breakdown.
10. Otimizações: índices, cursores, revisão de RLS.

Pronto para aprovar e partir para o passo 1.
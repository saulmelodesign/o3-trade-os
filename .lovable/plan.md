Executar os itens 2, 3, 4 e 5 da análise anterior.

## 2. Rodapé de créditos no sidebar

**Nova server fn `getCreditsSummary`** em `src/lib/gcom.functions.ts` (auth):
- `SUM(credits_used)` de `credit_usage` no mês atual (usa `context.supabase`, RLS aplica).
- Retorna `{ usedThisMonth, last7Days, lastAction }`.

**`src/components/app-sidebar.tsx`**:
- No `SidebarFooter`, acima do "Sair", exibir card compacto:
  - Ícone `Coins`, texto "IA este mês: X créditos".
  - Barra fina de progresso (100 créditos como referência visual).
  - Link para `/gcom-admin` (aba Créditos).
- Consumir via `useQuery` com `staleTime: 60_000` — sem polling.
- Ocultar quando sidebar `collapsed` (mostrar só o ícone).

## 3. Modal "Criar mensagem com IA"

**Nova server fn `generateCommunityMessage`** em `src/lib/gcom.functions.ts` (auth):
- Input: `{ ideia, tipo: "post"|"enquete"|"noticia"|"aviso"|"cta", playbookId?: string }`.
- Reusa `getOrGenerate` de `src/lib/ai.server.ts` (já tem cache por `prompt_hash` + registro em `ai_generations` + débito em `credit_usage`).
- Monta prompt combinando `tipo`, `ideia` e — se `playbookId` — instruções/tom do playbook.
- Retorna `{ text, cached, credits_used }`.

**Componente `<CreateWithAIDialog />`** em `src/components/create-with-ai-dialog.tsx`:
- Trigger controlado (prop `open`/`onOpenChange`).
- Campos: Select tipo, Select playbook (opcional, lista via `listPlaybooks` filtrando `status=active`), Textarea ideia.
- Botão "Gerar" → mostra loading, exibe resultado em `<Textarea>` editável, badge "cache" se `cached=true`.
- Botão "Usar mensagem" chama callback `onAccept(text)` — pai decide o que fazer (enviar, colar no compositor, etc.).

**Integração inicial**: adicionar botão "Criar com IA" no `MessageComposer` (`src/components/message-composer.tsx`) e na aba de broadcasts em `/grupos` para colar no campo de mensagem.

## 4. UI de Membros da Comunidade

**Nova rota `src/routes/_app.membros.tsx`** (título "Membros"):
- Tabela com foto (`profile_picture_url`), nome, telefone, tags (Badges), última interação, status (ativo se `last_interaction_at` nos últimos 30 dias — computado no server).
- Filtros: busca por nome/telefone, filtro multi por tags, toggle ativos/inativos.
- Ações por linha: editar tags (popover com add/remove), ver histórico (link para conversas — placeholder, aponta para `/grupos` até implementarmos conversas 1:1).

**Server fns em `src/lib/gcom.functions.ts`** (auth):
- `listMembers({ search?, tags?, activeOnly? })` — join `gcom_members` + `community_members` para tags/last_interaction; retorna paginado (limit 100).
- `updateMemberTags({ memberId, tags: string[] })`.
- `listAllTags()` — distinct.

**Sidebar**: adicionar item "Membros" no grupo "Marketing Hub" com ícone `Contact`.

## 5. Consolidar papéis e reativar checagem real

**Migração** (schema):
- Backfill: `UPDATE public.user_roles SET role='admin_master' WHERE role IN ('admin','gestor');` e `UPDATE ... SET role='analista' WHERE role IN ('vendedor','sdr','marketing','cliente');`
- Não removemos labels do enum (evita quebrar dados históricos), apenas paramos de usá-las.
- Atualizar `handle_new_user()`: novo usuário → `analista` por padrão; email `saul.melo@azify.com` → `admin_master`.

**`src/hooks/use-role.ts`** — remover mock. Nova implementação:
- Lê sessão via `supabase.auth.getSession()` + escuta `onAuthStateChange`.
- Faz `select role from user_roles where user_id = ?`, mapeia legacy → novo (`admin/gestor → admin_master`, resto → `analista`).
- Retorna `Role = "admin_master" | "analista"`, com `authenticated` e `loading` reais.
- Remove tipo antigo `sdr|vendedor|gestor|cliente` do hook.

**`src/components/app-sidebar.tsx`**:
- Trocar `type Role` para `admin_master | analista`.
- Regras dos itens:
  - "Gestão de Comunidade", "Playbooks IA", "Membros" → ambos.
  - "Usuários", "Z-API & Créditos" → só `admin_master`.

**Server fns já protegidas**: `users.functions.ts` já usa `assertAdminMaster` — nada a mudar.

**Rota `/gcom-admin`** e **`/usuarios`**: adicionar `beforeLoad` que redireciona para `/grupos` se não for `admin_master` (via RPC `has_role`). Como estão sob `_app` e usam server fns já checadas, o beforeLoad é UX-only; o backend continua sendo a fonte da verdade.

**Playbooks**: editar já é bloqueado no server por `admin_master`. Analista continua vendo a lista (read-only) — sem mudança.

## Fora deste bloco (fica para depois)
- Conversas 1:1 (item 1 da análise — maior gap do MVP).
- Refino de otimização de créditos (resumos em blocos, reuso por conversation_id).

## Detalhes técnicos

- Todas as server fns novas usam `.middleware([requireSupabaseAuth])`.
- Nenhuma chamada a IA fora do fluxo do modal — sem auto-invocação em recebimento de mensagem.
- Nenhum polling: `staleTime: 60_000` para créditos, invalidate manual após ações que consomem crédito.
- Migração usa `GRANT` já existentes (sem novas tabelas).
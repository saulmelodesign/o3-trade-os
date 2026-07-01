## 1. Revalidação de rotas
Rotas atuais existentes (`src/routes/`): `index`, `auth`, `client-portal`, `c.*`, `_app`, `_app.grupos.index`, `_app.grupos.$groupId`, `_app.gcom-admin`, `_app.gcom-playbooks`, `_app.membros`, `_app.usuarios`.

Auditoria do sidebar (`src/components/app-sidebar.tsx`) e de todos os `<Link to="...">` do projeto (`/grupos`, `/gcom-admin`, `/c`) — todos apontam para arquivos existentes. Nenhuma referência a rotas antigas removidas (SDR, workspace, podcast, etc.) foi encontrada.
- Ação: nenhuma remoção de link é necessária. Apenas confirmar via typecheck/build após as próximas mudanças.

## 2. Foto de perfil + nome em Membros & Gestão (grupo)
Arquivo: `src/routes/_app.grupos.$groupId.tsx`, linhas ~524-538.

Hoje mostra só `{m.name}` e `+{m.phone}`. O objeto `m` já traz `avatar_url` (via `whatsapp_contact_aliases`, populado por `syncGroupMemberNames`).

- Trocar o item por um layout com `<Avatar>` (shadcn), `AvatarImage src={m.avatar_url}` e `AvatarFallback` com iniciais do nome.
- Mostrar `m.name` como principal; telefone como legenda pequena.
- Ajustar o grid para reservar espaço para o avatar.

## 3. "Gerar a partir de uma ideia" no Novo disparo
Arquivo: `src/routes/_app.grupos.index.tsx`, dialog "Novo disparo" (~linhas 197-286).

Já existe `suggestFromIdea` em `src/lib/group-ai.functions.ts` — retorna `{ title, body }` para um `groupId`. Como disparo é multi-grupo, vamos:
- Adicionar botão "✨ Gerar com IA" acima do textarea de "Mensagem".
- Ao clicar, abrir um `Popover`/mini-form com textarea "Ideia" + botão Gerar.
- Chamar `suggestFromIdea` usando o `group_id` do primeiro grupo selecionado (ou o primeiro da lista, como fallback) só para dar contexto ao modelo.
- No sucesso, popular `bBody` com `title + "\n\n" + body`; usuário edita antes de enviar.
- Exibir loader e erro via `toast`.

Nenhuma mudança no backend.

## 4. Remover "Criar conta" do login
Arquivo: `src/routes/auth.tsx`.
- Remover o estado `mode` e todo o branch de `signup`: campo "Nome", chamada `supabase.auth.signUp`, título dinâmico, botão "Não tenho conta — criar uma".
- Deixar somente o formulário de sign-in (email + senha) com título fixo "Entrar no Azify".

## Detalhes técnicos
- Import de `Avatar, AvatarImage, AvatarFallback` de `@/components/ui/avatar` no arquivo do grupo.
- No dialog do disparo, adicionar `useState` para `ideaText`, `ideaBusy`, e `useServerFn(suggestFromIdea)`.
- `auth.tsx`: remover imports não usados (`useState` para mode continua sendo usado para email/senha).

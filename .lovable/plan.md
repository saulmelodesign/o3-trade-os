# Ajustes: leads, menu, cabeçalho e foto dos grupos

## 1. Cadastro de leads (SDR)
- Reproduzir o cadastro na tela SDR e ler o erro real antes de corrigir.
- Suspeita (não confirmada): o modo preview/admin não tem sessão de login, e o cadastro exige usuário logado, então falha. Correção: aceitar o modo preview usando um usuário fixo do admin, igual às outras telas.
- Confirmar que o lead aparece na lista após salvar e mostrar mensagem de erro clara se algo falhar.

## 2. Menu sem barra de rolagem
- Juntar todos os itens em um bloco único (sem divisões "Marketing Hub / Vendas / Gestão").
- Remover o cartão "Workspace" e o item "Alertas (3)", e compactar espaços para caber na tela sem rolagem.

## 3. Remover o cabeçalho de pesquisa
- Tirar a barra superior (busca, sino, avatar) de todas as páginas: Gestão de Comunidade, Membros, Novo disparo, Playbooks e Admin. Manter só o botão de abrir/fechar menu, discreto, dentro da faixa azul.

## 4. Sincronizar a foto dos grupos
- Ao sincronizar, buscar a foto atual de cada grupo no WhatsApp e salvar (hoje reaproveita a foto antiga quando existe).
- Exibir a foto nos cartões dos grupos e no painel do grupo; inicial do nome quando o grupo não tem foto.
- Rodar a sincronização uma vez ao final.

## Detalhes técnicos
- `createSdrLead` usa `requireSupabaseAuth`; verificar `preview-auth-middleware` / `start.ts` e trocar para o mesmo padrão das outras funções do preview.
- `app-sidebar.tsx`: grupo único, sem `SidebarSeparator`, sem bloco Workspace/Notificações, `SidebarContent` com `overflow-hidden`.
- Remover `AppHeader` das rotas `_app.*`; `SidebarTrigger` passa para `page-hero.tsx`.
- `whatsapp-groups.server.ts`: priorizar `getGroupMetadata`/`profile-picture` do grupo sobre `previous.imageUrl`, gravar `picture_url`.

Plano de implementação:

1. Corrigir o redirect para login no modo de teste
   - Remover/bypassar o `beforeLoad` de autenticação em `src/routes/_app.tsx`, que ainda redireciona para `/auth` quando não há sessão.
   - Atualizar o redirect da home (`/`) para abrir diretamente `/grupos` no modo de teste, sem depender de sessão.
   - Garantir que o layout administrativo carregue sempre como preview/admin durante esse teste.

2. Fazer o modo admin funcionar sem sessão no preview
   - Ajustar `useRole` para retornar `admin_master`, `authenticated: true` e `loading: false` em modo de teste.
   - Evitar que consultas do menu/rodapé causem erro de autorização quando não houver sessão.
   - Para funções usadas nas telas principais de admin/comunidades, aplicar um bypass controlado de modo teste para que o preview funcione sem header de autenticação, mantendo a lógica atual para produção/autenticação real.

3. Remover “Portal do Cliente” do projeto
   - Remover as rotas públicas do portal: `/c`, `/c/materiais`, `/c/calculadora` e o redirect `/client-portal`.
   - Remover o componente `ClientSidebar` e referências visuais/textuais ao Portal do Cliente.
   - Atualizar textos de metadata/home que ainda mencionam “portal do cliente”.
   - Revalidar links restantes para garantir que o menu administrativo só aponta para páginas existentes.

4. Validar o fluxo
   - Abrir `/grupos` diretamente no preview e confirmar que não redireciona para `/auth`.
   - Confirmar que o usuário está em modo admin/master no menu e nas permissões.
   - Confirmar que `/c` e `/client-portal` não existem mais como páginas do app.
   - Verificar que “Playbooks IA” continua visível para todos os perfis do modo atual.
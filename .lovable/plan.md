1. **Sidebar (`src/components/app-sidebar.tsx`)**
   - Remover o `<Select>` de troca de perfil no rodapé e imports órfãos (`Select*`, `ROLE_LABEL`).
   - Remover o item `"Comunidades (novo)"` (`/gcom-comunidades`) da lista.
   - Manter `"Playbooks IA"` com `roles: ALL` (já está — exibido para todos).

2. **Modo admin fixo (`src/hooks/use-role.ts`)**
   - Reescrever o hook para retornar sempre `role = "gestor"`, `authenticated = true`, `loading = false` e `setRole` como no-op, preservando a assinatura atual para não quebrar quem consome.

3. **Remover rota "Comunidades (novo)"**
   - Deletar `src/routes/_app.gcom-comunidades.tsx`.
   - Verificar `src/lib/community.functions.ts` e afins; remover somente se ficarem sem referências.
   - Atualizar destinos que apontam para `/gcom-comunidades`:
     - `src/routes/index.tsx` → redirecionar para `/grupos`.
     - Link do logo no sidebar → `/grupos`.

**Fora deste plano:** o PRD completo (Conversas Z-API, playbooks CRUD, créditos, webhooks, etc.) não é implementado agora. Após aprovar este, abro um plano dedicado para o próximo módulo — sugiro começar por Conversas + webhook Z-API, já que os secrets estão configurados.
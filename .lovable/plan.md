## Remoções na sidebar e rotas

Remover itens do menu e apagar arquivos de rota/componentes correspondentes:

**Grupo SDR (remover inteiro)**
- SDR Hub → `src/routes/_app.sdr.tsx`
- Conversas WhatsApp → `src/routes/_app.sdr-conversas.tsx`
- Insights WhatsApp → `src/routes/_app.whatsapp-insights.tsx`
- Playbook da IA (SDR) → `src/routes/_app.playbook.tsx`

**Grupo Vendedor (remover inteiro)**
- Workspace → `src/routes/_app.workspace.tsx`
- Follow-up & IA → `src/routes/_app.follow-up.tsx`
- Gerar Proposta → `src/routes/_app.proposta.tsx`

**Grupo Demos & Protótipos (remover inteiro)**
- Calculadora BaaS → `src/routes/c.calculadora.tsx` (e demais rotas `c.*` do portal cliente ficam, mas o item é removido do menu admin)
- Internet Banking / Pagamentos Internacionais (links externos, só remover do menu)

**Grupo Gestão (remoções parciais)**
- Painel do Gestor → `src/routes/_app.manager.tsx`
- Configurações → `src/routes/_app.configuracoes.tsx`
- Manter: Usuários, Z-API & Créditos

**Marketing Hub (remoções parciais)**
- Gestão de Podcast → `src/routes/_app.podcast.index.tsx` e `_app.podcast.$episodeId.tsx`
- Análise Estratégica → `src/routes/_app.analise-estrategica.tsx`
- Manter: Gestão de Comunidade, Comunidades (novo), **Playbooks IA** (visível para todos)

## Playbooks IA para todos

O item `Playbooks IA` (`/gcom-playbooks`) já está com `roles: ["sdr","vendedor","gestor"]`. Como o `_app` está em modo preview sem gate de auth, ele já aparece para qualquer visitante — nenhuma mudança adicional necessária além de manter o item.

## Ajuste do landing / redirecionamento

Após remover Workspace e SDR Hub, o link do logo aponta para `/workspace` (inexistente). Redirecionar para `/gcom-comunidades` (primeira página útil restante) e ajustar `src/routes/index.tsx` se ele apontar para uma rota removida.

## Rota `_app` — preview / modo admin

Manter `src/routes/_app.tsx` como está (sem gate de auth, comentário "MODO DE TESTE"). Nenhuma proteção nova adicionada.

## Secrets Z-API

Atualizar via secure form (`update_secret`):
- `ZAPI_INSTANCE_ID` = `3F4AE611C0C1B23813D4724633E5F542`
- `ZAPI_TOKEN` = `7A6B8503964D8A7BD53522BE`

Perguntas antes de aplicar:
1. `ZAPI_CLIENT_TOKEN` — você não passou o valor. Deixo o atual, ou você vai colar depois?
2. `WAPI_INSTANCE_ID` e `WAPI_TOKEN` (secrets `WAPI_*` mencionados na mensagem anterior) — devo usar os mesmos valores acima ou deixar em branco?

## Limpeza de código auxiliar

Após remover as rotas, apagar apenas arquivos exclusivamente usados por elas (ex.: `src/components/proposal-generator.tsx`, `src/data/proposal-template.ts`, `src/data/sdr-mock.ts`, `src/components/message-composer.tsx`, `src/lib/podcast.functions.ts`, `src/lib/strategic.functions.ts`, `src/lib/sdr-ai.functions.ts`, `src/lib/sdr-actions.functions.ts`, `src/lib/whatsapp-insights.functions.ts`, `src/routes/api/public/hooks/run-podcast-reminders.ts`). Não mexer em módulos compartilhados (Supabase, sidebar de cliente, whatsapp base) usados por Gestão de Comunidade e Playbooks.

## Fora de escopo

- Nenhuma mudança em `src/routes/c.*` (portal cliente).
- Nenhuma alteração nas policies/tabelas do banco.

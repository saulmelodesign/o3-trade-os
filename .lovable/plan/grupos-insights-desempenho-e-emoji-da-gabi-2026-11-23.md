# Grupos, insights, desempenho e emoji da Gabi

## 1. Categoria do grupo não salva
Causa encontrada: a categoria é gravada numa tabela antiga de grupos do WhatsApp (só atualiza se o grupo já existir lá — senão "salva" nada) e a tela mostra "Categoria salva" mesmo quando dá erro. Além disso, essa função não confere quem está chamando.
- Gravar a categoria no próprio cadastro do grupo da Comunidade (com verificação de empresa e perfil gestor/admin).
- Ler categorias de lá em Comunidade e Suporte, mantendo as já salvas (cópia única das existentes).
- Mostrar erro real se falhar.

## 2. Gabi adicionada a um grupo começa monitorando
- Grupos novos encontrados pela sincronização ou que chegam por mensagem entram como "Monitorando" por padrão.
- Grupos que você pausou manualmente continuam pausados (a sincronização não sobrescreve).

## 3. Insights automáticos 2x ao dia + no "Sincronizar grupos"
- Rotina às 8h e 18h (horário de Brasília) que atualiza resumo, humor e temas dos grupos monitorados com mensagens novas desde a última análise (pula grupos sem novidade para economizar IA).
- Botão "Sincronizar grupos": após importar, atualiza os insights dos grupos com histórico e recarrega o painel.

## 4. Desempenho
- Índices nas chaves estrangeiras sem índice (mensagens, conversas, contatos, atividades, campanhas, ABM etc.), remoção do índice duplicado e índice composto para contagem de mensagens por empresa/data.
- Listas virtualizadas em Conversas e Membros (só desenha o que aparece na tela).

## 5. Emoji 💙 nas respostas da Gabi
- Instrução no comportamento da Gabi para usar 💙 em respostas (de forma natural, no máximo uma vez por mensagem) em Conversas e grupos.

## Detalhes técnicos
- Migração: coluna `category` em `community_groups` + backfill a partir de `whatsapp_groups`; `importGroups` passa a `monitored: true` mantendo `ignoreDuplicates`; criação automática de grupo via webhook com `monitored: true`.
- `setGroupCategory` vira função autenticada (`requireSupabaseAuth` + `member(MANAGERS)`); front checa `ok`.
- Insights: rota `/api/public/hooks/group-insights` com `authenticateCronRequest`, agendamento `0 11,21 * * *` (UTC) via `create_http_schedule`; lógica compartilhada com `groupInsights`/resumo, filtrando por `summary_at < última mensagem`.
- Índices: gerar a lista exata das FKs sem índice pelo catálogo (`pg_constraint`) e criar `CREATE INDEX IF NOT EXISTS` para cada uma.
- Virtualização com `@tanstack/react-virtual`.
- Emoji: regra no prompt (`gabi-prompt.ts` e prompt do assistente) + teste em revenue-core se houver pós-processamento.

## 6. Revisão de todas as tabelas
Verificação automática atual do banco mostrou:
- 83 chaves sem índice, 12 tabelas com regras de acesso duplicadas e 1 índice duplicado (desempenho).
- 2 funções internas acessíveis sem login (`handle_new_user`, `has_role`) — revogar acesso público.
- `integration_credentials` sem regras: correto (só o servidor lê); documentar como intencional.
- Funções de checagem de acesso usadas nas regras de segurança continuam liberadas para usuários logados (necessário para funcionar).
Ações:
- Consolidar regras de acesso duplicadas em uma por ação/perfil, sem mudar quem vê o quê.
- Listar tabelas legadas sem uso (podcast, carrosséis, gcom_*, sdr_leads etc.) apenas marcando como "descontinuadas" — nada é apagado.
- Rodar a verificação de novo no final e reportar o resultado.

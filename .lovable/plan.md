# Dashboard, grupos/usuários críticos, humor na conversa e créditos

## 1. Nova página "Dashboard" (primeiro item do menu)
Faixa azul no topo (mesmo visual das outras páginas) e cartões com:
- **Números principais:** mensagens (período), membros, membros ativos, cliques em botões, campanhas enviadas.
- **Suporte ao cliente — análise de humor (IA):** humor geral juntando todos os grupos, divisão positivo/neutro/negativo, tópicos de atrito, perguntas sem resposta e ações sugeridas.
- **Horários dos membros ativos:** melhores horários e dias da semana.
- **Campanhas:** últimos disparos com status e cliques.
- Filtro de período: 7, 30 ou 90 dias.
- A análise de IA fica salva por algumas horas e só roda de novo quando você clica em "Atualizar", para economizar créditos.

## 2. Gestão de Comunidade: grupos e usuários críticos
- **Grupos críticos:** ranking dos grupos com mais humor negativo e perguntas sem resposta, com link para abrir o grupo.
- **Usuários críticos:** pessoas com humor negativo, motivo, gravidade e o grupo de onde veio.
- Usa a mesma análise salva do Dashboard, então não gasta créditos a mais.

## 3. Dentro do grupo: faixa de humor acima da conversa
- Faixa recolhível acima das mensagens mostrando: humor atual do grupo, usuários críticos do momento e perguntas sem resposta.
- **Sugestão de resposta:** botão que gera uma resposta com IA para a última reclamação/pergunta pendente. Um clique coloca o texto na caixa de mensagem, para você revisar antes de enviar.

## 4. Remover créditos do app
- Sai o contador de créditos do menu lateral.
- "Z-API & Créditos" passa a se chamar "Z-API".

## Detalhes técnicos
- Nova rota `src/routes/_app.dashboard.tsx`; item no sidebar; redirect inicial continua em `/grupos` (ou passa para `/dashboard`, se preferir).
- Server fn `getDashboardInsights` (agregação em SQL de mensagens, membros, cliques, heatmap, campanhas) em `group-insights.functions.ts`.
- `getSupportInsights` ganha modo "todos os grupos" e cache em nova tabela `support_insights_cache` (escopo, período, resultado JSON, gerado_em), usado pelo Dashboard, Gestão de Comunidade e faixa do grupo.
- Grupos críticos derivados do cache por grupo (score = negativos + gravidade + perguntas pendentes).
- Nova server fn `suggestSupportReply(groupId)` via Lovable AI; registra uso em `credit_usage`.
- Remover o rodapé de créditos do `app-sidebar.tsx` e o uso de `getCreditsSummary`; renomear o item do menu.

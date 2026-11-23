# Suporte: insights consolidados, sem aba Tickets

## O que muda para você

1. **Aba Tickets sai do Suporte.** Ficam só Grupos, Relatórios e Playbook de problemas. O contador "tickets em aberto" do topo e da lista de grupos também sai. Os tickets antigos continuam salvos, só não aparecem mais.
2. **Novo painel "Insights de suporte"** no alto da aba Relatórios (no lugar dos números de tickets), considerando todos os grupos de suporte:
   - **Pendências**: perguntas sem resposta, com o grupo e o horário de cada uma
   - **Sentimento**: positivo, neutro ou negativo, com a porcentagem de cada um
   - **Grupos com alerta**: humor negativo, usuários críticos ou pendências antigas
   - **Taxa de resolução**: % das conversas de problema que terminaram resolvidas
   - **Taxa de resposta**: % das perguntas que receberam resposta da equipe ou da Gabi
   - **Problemas comuns** e **soluções comuns**, agrupados entre os grupos
   - **Botão de atualizar** em "Principais problemas", que pede à IA uma nova leitura e mostra o horário da última atualização
3. **Playbook de problemas**: a lista de grupos ganha a opção **"Geral (todos os grupos)"**. Ela cruza os playbooks de todos os grupos e junta problemas parecidos, mostrando quantos grupos têm cada um e a solução mais usada.
4. **Visão geral (dashboard)**: uma nova linha de cartões com os mesmos indicadores (pendências, sentimento, grupos com alerta, taxa de resolução, taxa de resposta). Cada cartão leva ao Suporte.

## Detalhes técnicos

- Remover a aba "tickets" e o componente `Tickets` de `src/routes/_authenticated/suporte.tsx`. Remover também `openFor`/`openAll` e as linhas de tickets. Não mexer nas tabelas de tickets.
- Novo `getSupportOverview` em `src/lib/support.functions.ts` (função de servidor que confere se o usuário pertence à empresa e bloqueia vendedores). Ele monta os números a partir de um único conjunto de grupos de suporte da empresa e das análises de humor e perguntas sem resposta já salvas por `support-insights.server.ts`. O Suporte e a Visão geral usam a mesma função, então os números batem.
- Fórmulas puras, com testes, em `src/lib/mvp-insights.ts`:
  - taxa de resposta = respondidas ÷ perguntas
  - taxa de resolução = resolvidos ÷ problemas detectados
  - regra de alerta do grupo
  - quando não houver dados, mostrar "—" em vez de 0%
- `refreshSupportProblems`: refaz a análise só dos grupos de suporte que tiveram mensagens novas, no máximo 8 por vez, como a sincronização. Depois atualiza a tela.
- Playbook "Geral": `getGeneralPlaybook` lê os playbooks de todos os grupos de suporte e agrupa problemas pelo texto normalizado. Se houver muitos itens parecidos, a IA junta em uma única chamada e o resultado fica guardado. O botão de atualizar refaz o agrupamento.
- Visão geral: novo bloco `StatGrid` em `visao-geral.tsx`, usando `getSupportOverview`.
- Primeiro passo: conferir quais campos as análises salvas guardam hoje (pendências, sentimento, resolução). Se algum indicador não tiver de onde vir, incluir esse campo na análise da IA sem precisar de tabela nova.

# Grupos: conversa, categorias e playbook automático (Gabi)

## 1. Caixa de conversa
- Limitar a largura da área de conversa (balões com largura máxima e quebra de linhas/links longos), eliminando a rolagem horizontal vista no grupo Fintech Community Brazil.
- Ao abrir um grupo, a conversa já começa na última mensagem; novas mensagens rolam automaticamente para baixo (exceto se o usuário estiver lendo mensagens antigas).

## 2. Categoria do grupo
- Novo seletor no cabeçalho do grupo: Suporte, Interno, Vendas, Gestores, Externo.
- Categoria exibida como etiqueta na lista de grupos, com filtro por categoria.

## 3. Playbook automático (apenas grupos de Suporte)
- Cada grupo de Suporte ganha uma aba "Playbook".
- A IA lê periodicamente as conversas do grupo (1x ao dia e botão "Atualizar agora") e monta/atualiza o playbook: dúvidas frequentes com respostas aprovadas, problemas recorrentes e soluções, tom do grupo, termos e produtos citados, casos que precisam de humano.
- O prompt da Gabi (arquivo enviado) é a base de identidade e regras.
- Seguindo a regra da Gabi de "não alterar conhecimento aprovado sozinha": novos aprendizados entram como sugestões; o gestor aprova, edita ou descarta. Só itens aprovados são usados.
- A sugestão de resposta da conversa passa a usar o playbook aprovado do grupo.
- Grupos de outras categorias não têm aba nem processamento (economia de IA).

## Detalhes técnicos
- Migração: coluna `category` em `whatsapp_groups` (check com os 5 valores, nullable); tabela `group_playbooks` (group_id, versão, conteúdo estruturado, status por item: sugerido/aprovado/descartado, updated_at) com RLS e grants.
- Server fn `learnGroupPlaybook` (Lovable AI, gemini) incremental: processa só mensagens novas desde o último aprendizado; system prompt da Gabi salvo em `src/lib/gabi-prompt.ts`.
- Cron diário via rota pública protegida existente, filtrando `category = 'suporte'`.
- Conversa: `min-w-0`, `max-w-[75%]`, `break-words`, `overflow-x-hidden`; scroll com ref + `scrollIntoView` no carregamento e em novas mensagens.

# Ajustes: E-mail, Suporte, Conversas e performance

## 1. Modelos de e-mail — "Editar modelo"
- Na lista de modelos (marketing e operacionais), botão **Editar** em cada card que abre o editor já existente com o modelo carregado (nome, assunto, corpo), salvando por cima.
- Modelos usados em campanhas já enviadas: editar não altera o histórico enviado.

## 2. Suporte no padrão da Comunidade
- Refazer a tela Suporte em 3 colunas como Comunidade: lista de tickets (com filtros/status) · conversa do ticket com caixa de resposta e notas internas · painel direito com dados do cliente, humor, prioridade, sugestão de resposta da IA e histórico.
- Mantém a regra atual: resposta só vai para destino já vinculado ao ticket; notas internas nunca são enviadas.

## 3. Conversas — modo Assistente/Humano persistente
- Quando o operador muda para **Assistente**, a conversa fica no automático até um humano voltar manualmente para **Humano**.
- Investigar o que hoje tira do automático (resposta no celular, pedido de "humano" detectado pela IA, transferência sugerida) e fazer esses eventos apenas **sugerirem** a troca com aviso, sem mudar sozinho. Teste automático para a regra.

## 4. Conversas — sugestões de aquecimento com botões
- Na caixa de mensagem, área "Sugestões" igual à Comunidade, com modelos prontos de aquecimento, incluindo:
  - "Olá {nome}! Recebi sua aplicação e estou entrando em contato porque preciso entender melhor seu cenário antes de reservar um horário com o especialista."
  - "Olá {nome}! Recebi sua aplicação e gostaria de confirmar algumas informações, tudo bem?" com botões **Receber informações** e **Parar mensagens**.
- {nome} preenchido com o primeiro nome do lead; envio pelo fluxo normal (fila + checagem de elegibilidade).
- Clique em **Parar mensagens** marca o contato como sem consentimento de WhatsApp e pausa cadências; **Receber informações** registra interesse e mantém o assistente respondendo.

## 5. Performance (navegador travando)
- Medir com o navegador automatizado as telas mais pesadas (Conversas, Comunidade, Visão geral, CRM): tempo de renderização, consultas repetidas e atualizações automáticas.
- Correções esperadas: reduzir atualização automática frequente (polling) e pausá-la com aba oculta, limitar listas longas (paginação/carregar mais), evitar recarregar tudo a cada mensagem, memorizar cálculos pesados.
- Reportar antes/depois.

## Detalhes técnicos
- Arquivos: `email.tsx`, `suporte.tsx` + `support.functions.ts`, `conversas.tsx`, `revenue.server.ts`/`revenue-core.ts` (regra de handling e botões), presets em `revenue-presets.ts`.
- Botões enviados via outbox com tipo "buttons" já usado na Comunidade; cliques chegam pelo webhook e são mapeados por id do botão.

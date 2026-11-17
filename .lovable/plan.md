# Assistente sempre ativo, aba Assistente igual ao MVP e teste do aviso de conversão

## 1. Assistente ativado por padrão em Conversas
- Toda conversa individual nova começa com o assistente respondendo (hoje começa em modo rascunho, só sugerindo).
- A configuração do assistente da Azify e da Demo passa a vir com "Responder automaticamente" ligado.
- Conversas individuais já existentes que não estão com uma pessoa da equipe passam para o assistente.
- Continua valendo: se a pessoa pedir um humano, se houver reclamação sensível ou faltar informação, o assistente passa a conversa para a equipe. Se alguém da equipe responder (pela tela ou pelo celular), o assistente para naquela conversa.
- Em Conversas, cada conversa mostra claramente "Assistente respondendo" com um botão para assumir / devolver ao assistente.
- Hoje a resposta automática depende de uma rotina que só roda com o app publicado. Vou fazer a resposta sair logo após a mensagem chegar, também no ambiente de teste (cerca de 20 segundos de espera para juntar mensagens seguidas).

## 2. Aba Assistente igual ao MVP
Título "Uma assistente. Conversas com contexto." e botão "Salvar configuração". Três abas, com o laboratório de conversa fixo à direita:
- **Configuração:** Identidade e objetivo (nome da assistente, empresa, objetivo, modo de atuação Rascunho/Automático, tom padrão Adaptativo/Direto/Acolhedor/Analítico, adaptar ao estilo de comunicação) e o quadro "Limites e passagem para a equipe" (Permitido / Revisão humana).
- **Conhecimento:** base de fontes aprovadas, adicionar fonte, contador de aprendizados aprovados e botão para revisar o playbook automático.
- **Jornada e estilos:** as 8 etapas da conversa e a adaptação D/I/S/C com o aviso de que é hipótese, não diagnóstico.
- **Laboratório de conversa:** escolher um estilo e conversar com a assistente usando a IA real e a configuração atual, sem enviar nada no WhatsApp.
- Playbook, Avaliação e Execuções continuam acessíveis (dentro de Conhecimento e num link discreto), para não perder o que já existe.

## 3. Aviso de conversão no WhatsApp
- O campo de número já existe em Configurações → Formulários do site. Vou salvar o número informado, enviar um formulário de teste pelo mesmo caminho do site e conferir se a mensagem saiu pelo WhatsApp. Depois apago o lead de teste.
- Preciso que você me diga qual número deve receber o aviso (com DDD).

## Detalhes técnicos
- Migração: `agent_versions.auto_enabled` default true + update na versão mais recente de cada tenant; default `conversations.handling='ia'` e update das individuais em `espera/ia` sem dono humano.
- Webhook do revenue: após agendar o job `ai_reply`, processar inline `processJobs` + `processOutbox` de forma limitada (mesmo padrão do "enviar agora" da Comunidade), respeitando o token de geração e o handoff.
- Assistente: reescrever `assistente.tsx` no layout do MVP; config salva em nova versão de `agent_versions` (name, company, goal, mode, tone, disc + campos já existentes); laboratório via nova server function que chama a IA sem gravar mensagem nem enviar.
- Teste do aviso: POST em `/api/public/revenue/forms/$key` e checagem na outbox (`conv-notify:*`) e na Z-API.

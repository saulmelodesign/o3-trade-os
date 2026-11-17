# Correções e modelos prontos (Conversas, Formulários, Dashboard, Cadências, Mensagens, ABM)

## 1. Erro ao clicar no contato em Conversas
- Reproduzir no navegador com a mesma conta e o contato "Saul", capturando o erro exato da tela.
- Corrigir a causa (provável: ficha aberta por caminho/ID de contato do WhatsApp que não é um lead, ou dados ausentes). Se o contato ainda não for lead, criar/vincular o lead automaticamente ao abrir a ficha.

## 2. Formulários do azify.com não registram
Situação confirmada: o código está instalado no site (com a chave correta), mas nenhum envio real chegou — só existe o envio de teste.
- Testar o site de verdade no navegador: enviar um formulário e ver se o código detecta o envio (formulários enviados por JavaScript/iframe, como o do RD, não disparam o evento comum).
- Ajustar o código para captar também esses formulários (envios por JavaScript, botões sem "submit", iframes acessíveis) e liberar o acesso de outros sites ao endereço de recebimento.
- Ao receber:
  - procurar o lead por e-mail **e telefone normalizado** (quem já falou pelo WhatsApp é encontrado);
  - atualizar o lead com os dados do formulário e marcar como **última conversão** (data, página, origem, campanhas);
  - **criar uma oportunidade automaticamente** na primeira etapa do funil, se o lead não tiver uma aberta.

## 3. Conversões no Dashboard
- Novo bloco "Conversões do site": total no período, últimas conversões com origem e campanhas (UTMs), e ranking por origem/campanha.
- Validar com uma conversão real feita no azify.com.

## 4. Presets do pack
- **Cadências**: botão "Usar modelo" com as 4 do MVP — Qualificação interrompida, Confirmação e show-up, Recuperação de inscrição, Boas-vindas e ativação (com seus passos).
- **Mensagens**: modelos prontos do MVP (Convite para agendamento, Agendamento pendente, Confirmação de presença, Lembrete de 30 min, Retomada de qualificação, Convite para evento e demais), com categorias e botão de ação.
- **ABM**: modelos de plano/onda e mensagens por fase do MVP (Planejamento, Dossiê em revisão, Caixa entregue, Reunião agendada, Em relacionamento).
- Os modelos aparecem para cada empresa (inclusive novas) e podem ser copiados e editados, sem duplicar ao reabrir.

## Detalhes técnicos
- Conteúdo dos presets extraído do MVP-Azify.html para um catálogo em `revenue-core.ts` (com teste de que não duplica).
- Regras de vínculo lead/oportunidade ficam em `revenue-core.ts` com testes (telefone normalizado, não criar oportunidade duplicada).
- Captura: `track.js` com escuta de `submit` + interceptação de `fetch`/XHR de formulários; rota `/api/public/revenue/forms/$key` com CORS e validação.
- Dashboard usa os mesmos filtros da lista para os números baterem.

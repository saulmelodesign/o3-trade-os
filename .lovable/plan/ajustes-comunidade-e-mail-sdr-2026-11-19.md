# Ajustes: Comunidade, E-mail, SDR

## 1. Comunidade — editor cortado
O painel de criação (texto + botões interativos + prévia) ultrapassa a altura da coluna e fica escondido atrás da barra inferior.
- Coluna do grupo com altura fixa da tela e rolagem própria (conversa + editor).
- Editor com altura máxima e rolagem interna; prévia recolhível; botão Enviar sempre visível no rodapé.

## 2. SDR — campanha presa em "Em execução"
Causa confirmada: a campanha "Teste 2" tem 1 destinatário e a mensagem está na fila como "pendente". A fila só é processada pela rotina automática, que roda apenas no app publicado — o app ainda não foi publicado, então nada sai.
- "Enviar agora" passa a processar a fila na hora (igual já é feito na Comunidade), respeitando anti-spam e consentimento.
- Campanha muda para "Concluída" quando todos os destinatários forem enviados, suprimidos ou falharem; mostra contadores (enviados/falhas/motivo).
- Destravar a campanha "Teste 2" existente.
- Recomendação: publicar o app para que agendamentos funcionem sem ninguém com a tela aberta.

## 3. SDR mais simples
Fluxo único em 3 passos numa só tela:
1. Quem recebe (leads da base, número novo com autorização, ou lista colada).
2. Mensagem (o mesmo editor da Comunidade, com IA e botões).
3. Enviar agora ou agendar.
- Insights reduzidos a 4 números no topo; histórico em aba separada.
- Remover opções avançadas da tela principal (regras ficam num "Mais opções" recolhido).

## 4. E-mail — igual ao MVP
Reabrir a tela de E-mail do MVP-Azify-2 e reproduzir fielmente: lista de campanhas/modelos, editor em página própria com prévia fixa ao lado e o modelo "Comunicado Azify". Sem números inventados.

## Fora do escopo
Conversas permanece como está.

## Detalhes técnicos
- `comunidade.tsx` / `message-composer.tsx`: `h-[calc(100dvh-…)]`, `min-h-0`, `overflow-y-auto`, rodapé sticky.
- `revenue.functions.ts` (status "iniciar"): após enfileirar, chamar o processador da outbox inline filtrado pela campanha; fechar status no `revenue.server.ts` ao finalizar destinatários.
- Teste em `revenue-core` para a regra de conclusão da campanha.

## 5. Conversas — nova conversa com número novo
Hoje não existe. Adicionar botão "Nova conversa" no topo da lista:
- Campo de número (com DDD), nome opcional e caixa obrigatória "Esta pessoa autorizou receber mensagens".
- Cria/reaproveita o lead (mesma checagem de telefone com e sem o 9 extra) e abre a conversa já selecionada.
- Primeira mensagem sai pela fila normal, enviada na hora, pelo número da empresa (ou do vendedor, se for ele).
- Assistente começa desligada nessa conversa até o contato responder, para não responder sozinha a uma abordagem ativa.

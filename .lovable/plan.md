# Novo visual Azify, página de disparo com agendamento e nomes melhores

## 1. Visual parecido com a referência
- Menu lateral escuro (azul-marinho) com logo Azify, cartão "Projeto/Comunidade" no topo e item ativo em azul cheio.
- Faixa de destaque azul no topo das páginas principais (Grupos, Membros, Insights) com título grande, número-chave e botões brancos.
- Cartões brancos arredondados sobrepondo a faixa, com rótulos pequenos em maiúsculas ("ENGAJAMENTO", "AGENDA"), números grandes e barras de progresso azuis.
- Linha do tempo horizontal para a agenda de disparos (estilo roadmap da referência).
- Mesma fonte e azul Azify já usados; ajuste só de cores do menu, sombras e espaçamentos.

## 2. Página dedicada "Novo disparo para grupos"
- Sai da janela pop-up e vira página própria, aberta pelo botão "Novo disparo".
- Layout em duas colunas: à esquerda o editor completo (IA, anexo, notícia, enquete, botões); à direita escolha de grupos com busca, "selecionar todos" e prévia da mensagem estilo WhatsApp.
- Agendamento: "Enviar agora" ou "Agendar" com data e hora (horário de São Paulo), opção de repetir (não repete / diário / semanal), e aviso se o horário já passou.
- Após salvar, volta para Grupos mostrando o disparo na agenda; disparos agendados podem ser editados ou cancelados antes do envio.

## 3. Sincronização de nomes mais forte
- Rodar a busca de nomes com mais frequência e em lotes maiores, priorizando quem nunca foi consultado.
- Consultar o perfil individual de cada número pendente (nome que a própria pessoa colocou no WhatsApp) e reaproveitar todo o histórico de mensagens já recebido agora que os avisos automáticos chegam neste app.
- Ao sincronizar grupos, ligar telefone e identificador oculto do WhatsApp para que o nome descoberto em um grupo apareça em todos.
- Em Membros: contador "X de Y com nome original", botão "Sincronizar nomes" com progresso real e filtro "sem nome".
- Limite honesto: quem nunca enviou mensagem e esconde o perfil continua com nome manual ou "Participante • final do número".

## Detalhes técnicos
- Estilo: novos tokens em `src/styles.css` (sidebar escura, gradiente da faixa, sombras); `app-sidebar.tsx`, novo componente de faixa `page-hero.tsx`.
- Rota nova `src/routes/_app.grupos.novo-disparo.tsx` reutilizando `MessageComposer`; remover o Dialog de `_app.grupos.index.tsx`.
- Recorrência: coluna opcional `recurrence text` em `whatsapp_broadcasts` (migração aditiva); o processador de disparos reagenda o próximo envio após enviar.
- Nomes: ajustar `contact-autofill.server.ts` (ordem por `last_attempt_at`, limite maior, `contacts/{phone}` → `notify`), reprocessar `whatsapp_events`, atualizar agenda do job existente.

## Plano: fazer os nomes dos membros carregarem de forma confiável

### Diagnóstico confirmado
- O grupo atual tem 20 participantes.
- A tabela de aliases tem avatar para todos, mas 19 aliases ainda estão como telefone (`+55...`).
- Não há `sender_name` histórico salvo para esses participantes neste grupo, então a tela não tem fonte real de nome para exibir.
- O botão/auto-sync atual depende demais de histórico já existente e, quando não encontra nome, grava fallback como telefone — isso mantém a UI “sem nome”.

### O que vou implementar
1. **Não salvar telefone como alias de nome**
   - Ajustar a sincronização para não persistir `+55...` em `whatsapp_contact_aliases.alias` quando o nome real não foi encontrado.
   - Manter telefone apenas como fallback visual calculado na tela.

2. **Sincronização definitiva via lista de contatos da Z-API**
   - Criar/ajustar uma função server-side que percorre `listContacts(page, pageSize)` e monta um índice de `vname → pushname/notify → short`, ignorando `name` da agenda do dispositivo.
   - Usar esse índice para preencher aliases dos participantes por telefone.
   - Atualizar `whatsapp_group_participants.name` só quando encontrar nome original válido.

3. **Melhorar a busca por histórico do grupo**
   - Ao coletar mensagens recentes via `fetchChatMessages`, aceitar variações de campo comuns da Z-API (`participantPhone`, `senderPhone`, `phone`, etc.).
   - Só usar `senderName` quando for de mensagem recebida/no grupo e não parecer placeholder.

4. **Preservar nomes manuais e nomes confiáveis**
   - Não sobrescrever aliases marcados como `manual`.
   - Marcar nomes obtidos por fonte confiável com `name_source` (`pushname`, `contact_metadata`, `sender_name`).

5. **UI com status claro**
   - Ajustar o botão “Buscar nomes ausentes” para rodar a nova sincronização mais forte.
   - Mostrar resultado real: quantos contatos foram consultados, quantos nomes encontrados e quantos membros ainda ficaram sem nome original.

6. **Testes de regressão**
   - Adicionar/ajustar testes para garantir que:
     - `name` da agenda do dispositivo não ganha prioridade.
     - telefone não é salvo como alias de nome.
     - `~ Enzo` vira `Enzo`.
     - contatos vindos da listagem paginada preenchem membros sem nome.

### Resultado esperado
- Ao abrir `/grupos/120363419034872636-group` ou clicar em “Buscar nomes ausentes”, o sistema tentará resolver nomes por todas as fontes disponíveis da Z-API antes de exibir fallback.
- Quando a Z-API não fornecer `pushname/vname/notify/short` para um telefone, a tela ainda exibirá telefone como fallback, mas sem tratar isso como “nome salvo”.
- Fotos já carregadas serão preservadas.
## Diagnóstico confirmado

A leitura do banco mostrou que o problema não é só visual:

- Existem **143 participantes** em grupos.
- **0 participantes** têm nome confiável salvo em `whatsapp_group_participants` pela regra atual.
- Existem **93 aliases**, mas só **1 alias** tem nome confiável.
- Só há **8 mensagens** com `sender_name` salvo.
- Os eventos brutos atuais não têm campos como `senderName`, `notifyName` ou `pushName`.

Ou seja: para a maioria dos membros, a instância/API ainda está retornando apenas telefone ou vazio. A correção precisa deixar a sincronização mais agressiva e também permitir uma captura confirmável quando a API entregar novos nomes.

## Plano de implementação

1. **Corrigir a regra de detecção de nomes no banco/app**
   - Ajustar a lógica que hoje está classificando todos os participantes como “sem nome”.
   - Garantir que nomes já válidos não sejam tratados como telefone por engano.
   - Manter a limpeza de `~ Nome` para exibir apenas `Nome`.

2. **Adicionar sincronização por fonte externa em lote**
   - Implementar um fluxo que consulte todas as fontes disponíveis da Z-API para cada grupo:
     - metadata completo do grupo;
     - metadata leve do grupo;
     - lista de contatos;
     - metadata individual do contato;
     - metadata do chat;
     - histórico de mensagens quando a instância permitir.
   - Consolidar os resultados em uma cascata única, sem sobrescrever nomes manuais.

3. **Capturar nomes automaticamente em novas mensagens**
   - Fortalecer o webhook para detectar mais formatos de payload da Z-API.
   - Quando uma nova mensagem de grupo chegar com nome do remetente, salvar imediatamente em:
     - `whatsapp_messages.sender_name`;
     - `whatsapp_contact_aliases.alias`;
     - `whatsapp_group_participants.name`.

4. **Criar fallback operacional para casos em que a API não entrega nome**
   - Para números que continuarem sem pushname/vname/notify, exibir fallback claro e estável, sem parecer que a sincronização falhou silenciosamente.
   - Manter edição manual do nome na aba **Membros** como fonte prioritária (`manual`) para esses casos.

5. **Adicionar diagnóstico visível no botão de sincronização**
   - Ao clicar em sincronizar, mostrar quantos participantes foram:
     - encontrados com nome original;
     - atualizados;
     - ainda sem nome porque a API não retornou nome.
   - Isso evita a sensação de “não fez nada” quando a API realmente não entrega os dados.

6. **Validar com dados reais e testes**
   - Rodar testes da resolução de nomes.
   - Consultar novamente o banco depois da implementação para confirmar aumento de nomes salvos quando houver dados disponíveis.
   - Confirmar que nomes manuais e nomes originais não são substituídos por nomes da agenda ou telefones.
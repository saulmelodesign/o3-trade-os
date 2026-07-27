## Plano de correção

Vou corrigir apenas os bloqueios reportados para deixar o app pronto para publicação.

### 1. Sincronização de grupos
- Ajustar a sincronização para buscar grupos por duas fontes da Z-API:
  - `/groups`, quando disponível.
  - `/chats`, como fallback, porque a documentação informa que chats também retorna IDs de grupos.
- Não apagar participantes quando a API retornar metadata incompleta, evitando que grupos/membros desapareçam por instabilidade temporária.
- Mostrar erro claro quando a instância WhatsApp não estiver conectada.

### 2. Nomes dos participantes
- Corrigir a importação inicial para não salvar nomes do aparelho como se fossem nomes originais.
- Manter a ordem de prioridade segura:
  - `vname`, `pushname`, `notify`, `short`.
  - Histórico/webhook e metadata só como fallback.
- Adicionar um campo editável de “nome alternativo” em Membros, para casos em que a própria Z-API não entrega pushname/vname de contatos antigos.
- Persistir esse nome alternativo em perfil de membro, sem sobrescrever quando novas fontes confiáveis chegarem.

### 3. Aniversários automáticos às 8h
- Implementar uma rotina no backend que, quando chamada depois das 8h no fuso de São Paulo, encontra aniversariantes do dia.
- Para cada grupo onde o usuário aniversariante participa, enfileirar uma mensagem no grupo.
- Evitar duplicidade no mesmo dia por grupo.
- Integrar essa rotina ao endpoint existente de disparos agendados.
- Criar o agendamento recorrente no banco para chamar esse endpoint diariamente às 8h.

### 4. Enquete no grupo
- Corrigir o payload do endpoint de enquete conforme a documentação atual da Z-API:
  - `phone`
  - `message`
  - `poll: [{ name: "opção" }]`
  - `pollMaxOptions`
- Manter fallbacks para formatos antigos, mas usar o formato documentado primeiro.

### Detalhes técnicos
- Arquivos principais a alterar:
  - `src/lib/zapi.server.ts`
  - `src/lib/whatsapp-groups.functions.ts`
  - `src/lib/broadcasts.functions.ts`
  - `src/routes/api/public/hooks/run-broadcasts.ts`
  - `src/lib/gcom.functions.ts`
  - `src/routes/_app.membros.tsx`
- Migração necessária:
  - Ativar extensões de agendamento HTTP se ainda não existirem.
  - Criar/atualizar job diário para `/api/public/hooks/run-broadcasts` às 8h.

### Observação importante
Na verificação real da integração, a Z-API respondeu que a instância WhatsApp não está conectada. A correção deixará o app robusto e com mensagens claras, mas para sincronizar nomes/grupos reais e enviar enquetes/aniversários, o número precisa estar conectado na Z-API.
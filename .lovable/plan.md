## Solução definitiva para sincronização de nomes

### Diagnóstico confirmado
- Há **496 participações** armazenadas e todas estão sem nome; elas representam **435 telefones únicos**.
- A instância está conectada, mas os endpoints de metadata dos grupos retornam apenas `phone`, `lid` e permissões — **nenhum nome**.
- O histórico retroativo retorna erro de incompatibilidade com multi-device, portanto não pode recuperar pushnames antigos.
- A lista de contatos da instância cobre apenas **22 contatos**, muito abaixo dos 435 telefones existentes.
- O banco ainda não recebeu eventos de webhook nem mensagens de grupo; assim, a principal fonte de pushname em tempo real nunca foi alimentada.

### 1. Corrigir a captura em tempo real
- Configurar e validar o webhook público da instância para eventos de mensagens recebidas.
- Normalizar corretamente os formatos atuais da API, inclusive payloads aninhados e identificação por `phone`/`lid`.
- Ao receber uma mensagem de grupo, salvar imediatamente o nome original (`vname`, `pushName`, `notifyName` ou `senderName`), telefone, LID, grupo e foto disponível.
- Proteger o webhook com validação da instância/token apropriado e manter processamento idempotente por `messageId`.

### 2. Criar uma identidade única por telefone e LID
- Criar uma tabela canônica de identidade dos contatos, com telefone, LID, nome, fonte, confiabilidade e datas de primeira/última confirmação.
- Migrar os 496 vínculos já existentes para essa identidade sem duplicar pessoas que aparecem em vários grupos.
- Fazer a resolução funcionar nos dois sentidos (`phone → lid` e `lid → phone`), pois os eventos modernos podem identificar o remetente principalmente pelo LID.
- Manter nomes manuais separados e protegidos contra sobrescrita automática.

### 3. Substituir a sincronização atual por um pipeline por fontes
- Usar uma única ordem de prioridade: manual → nome verificado → pushname de evento → pushname de contato → nome de chat/metadata → telefone formatado.
- Executar fontes em lote e somente depois consultar contatos individuais ausentes, reduzindo centenas de chamadas repetidas.
- Registrar o resultado de cada tentativa (`encontrado`, `não fornecido`, `erro`, `indisponível em multi-device`) e evitar reconsultas inúteis.
- Nunca declarar um nome como “original” quando ele veio do campo `name`, que pode ser o nome salvo na agenda do aparelho.

### 4. Recuperar o máximo possível dos membros antigos
- Reprocessar contatos e chats disponíveis, cruzando telefone e LID.
- Reprocessar os eventos/mensagens armazenados assim que o webhook estiver validado.
- Para participantes silenciosos que não aparecem em contatos/chats e nunca enviaram mensagem, manter telefone ou nome alternativo: a API conectada não fornece retrospectivamente o pushname desses usuários.
- Atualizar automaticamente o cadastro no primeiro evento futuro de cada participante, sem exigir nova sincronização manual.

### 5. Tornar a operação verificável
- Exibir na tela de Membros a fonte e o estado do nome: original confirmado, metadata, manual ou aguardando primeira mensagem.
- Trocar o botão atual por uma sincronização em lote com progresso e resumo real: total, nomes confirmados, pendentes, erros e cobertura do webhook.
- Adicionar testes de integração com payloads reais anonimizados para telefone, LID, nomes aninhados, nomes manuais e atualização pelo webhook.
- Validar ao final no banco e na interface que uma mensagem recebida atualiza o participante correto em todos os grupos.

### Limite real da integração
Não existe endpoint capaz de garantir hoje o nome original dos 435 contatos antigos: a metadata dos grupos não envia nomes, o histórico retroativo é bloqueado no modo multi-device e a instância só lista 22 contatos. A solução definitiva é tornar a captura futura automática e confiável, recuperar as fontes retroativas disponíveis e identificar claramente os participantes silenciosos que dependem de nome manual ou de uma primeira mensagem.

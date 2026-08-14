## Puxar nomes automaticamente — causa real encontrada

Consultei a instância conectada e encontrei o motivo pelo qual nada é preenchido automaticamente hoje.

### Diagnóstico confirmado
- Os webhooks da instância estão apontando para **outro projeto** (`project--9db72bfa-...-dev`), e não para este app. Por isso este banco tem **zero eventos recebidos** e **zero mensagens de grupo**.
- Sem webhook chegando, a única fonte que entrega o nome original nunca foi alimentada: hoje há **496 participações sem nome** (435 telefones únicos).
- Os metadados de grupo retornam somente telefone, LID e permissões — **nenhum nome**.
- A busca retroativa de histórico é bloqueada nesta instância (modo multi-device).
- A agenda da instância lista apenas **22 contatos**, muito abaixo dos 435 necessários.
- Fotos de perfil por telefone **funcionam** e podem ser puxadas automaticamente já agora.

### 1. Apontar os webhooks para este app (correção principal)
- Criar uma tela/ação de configuração que grave, via API da própria integração, as URLs de webhook deste projeto para: ao receber, ao enviar, status, conectar, desconectar e presença.
- Ativar também "notificar as enviadas por mim", para registrar o que o próprio número publica nos grupos.
- Mostrar na tela o estado atual lido da instância, com aviso claro quando as URLs pertencerem a outro projeto.

### 2. Captura automática a cada mensagem
- Ao receber qualquer evento de grupo, gravar imediatamente: telefone, LID, grupo, nome original do remetente e foto quando disponível.
- Priorizar nome verificado e pushname; nunca aceitar o nome salvo na agenda como se fosse original.
- Nunca sobrescrever um nome definido manualmente pelo administrador.
- Processamento idempotente por identificador de mensagem, para reenvios não duplicarem dados.

### 3. Preenchimento automático contínuo (sem clicar em botão)
- Rotina diária que, para cada participante ainda sem nome, tenta as fontes que a integração aceita em lote e registra o resultado de cada tentativa.
- Puxar automaticamente as fotos de perfil por telefone, que já respondem hoje.
- Marcar como "aguardando primeira mensagem" quem não aparece em nenhuma fonte, evitando reconsultas infinitas.
- Reaproveitar os eventos já armazenados assim que o webhook estiver correto.

### 4. Identidade única por telefone e LID
- Vincular telefone e LID à mesma pessoa, já que os eventos atuais identificam o remetente principalmente pelo LID.
- Deduplicar quem participa de vários grupos e propagar o nome encontrado para todos os grupos de uma vez.

### 5. Transparência e verificação
- Em Membros, mostrar a origem do nome: original confirmado, manual ou aguardando primeira mensagem.
- Painel de saúde da integração: webhook correto, último evento recebido, cobertura de nomes e de fotos.
- Testes automatizados com payloads reais anonimizados, cobrindo telefone, LID, nomes aninhados e proteção do nome manual.

### Detalhes técnicos
- Alterar: `src/routes/api/public/zapi-webhook.ts`, `src/lib/whatsapp-normalize.server.ts`, `src/lib/zapi.server.ts`, `src/lib/community.functions.ts`, `src/lib/whatsapp-groups.server.ts`, `src/routes/_app.membros.tsx`, `src/lib/zapi-admin.functions.ts`.
- Novo endpoint público de rotina diária + agendamento no banco.
- Nova tabela canônica de identidade de contato (telefone, LID, nome, fonte, confiança, datas) com políticas de acesso e concessões corretas.

### Limite honesto
Depois do webhook corrigido, todo participante que enviar mensagem passa a ter nome e foto automaticamente. Para os participantes antigos e silenciosos não existe endpoint que devolva o nome original nesta instância: eles ficarão com telefone/foto até enviarem a primeira mensagem, ou receberão nome manual.

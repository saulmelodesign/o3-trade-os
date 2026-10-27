# Comunidade "Azify News" + YouTube com título no SDR

## O que descobrimos
- "Azify News" é uma **Comunidade** do WhatsApp. O grupo que aparece no app é o **grupo de avisos** dessa comunidade.
- Num grupo de avisos, **só administradores podem postar**. O número conectado ao app (+55 21 99819-3387, "Gabi") é membro, mas **não é administrador**. O WhatsApp aceita o envio e depois descarta a mensagem, sem avisar.
- Os administradores hoje são: 5511999227272, 5511995321232, 5511983698610 e 5511965986634.

## O que você precisa fazer (no celular)
- Na comunidade "Azify News", tornar o número **+55 21 99819-3387** administrador. Sem isso, nenhum app consegue postar nos avisos.

## O que vou mudar no app
1. **Aviso antes de enviar:** em grupos de avisos de comunidade em que o número conectado não é administrador, mostrar um alerta no grupo, no Novo disparo e no editor ("Só administradores podem postar aqui — torne +55 21 99819-3387 admin"). No Novo disparo, esses grupos ficam marcados e não entram no envio.
2. **Histórico honesto:** disparos para esses grupos passam a aparecer como "Falhou — número não é administrador do grupo de avisos", em vez de "Enviado".
3. **YouTube no SDR e nos disparos:** quando a mensagem tiver link do YouTube, enviar como prévia de link com **título real do vídeo, canal e capa**, igual às mensagens de grupo (vale para SDR, Novo disparo e repetições agendadas).
4. **Respostas em português:** todas as minhas respostas daqui para frente serão em português.

## Detalhes técnicos
- Na sincronização de grupos, guardar por grupo: `is_announcement`, `community_id` e `instance_is_admin` (comparando os admins do metadata com o telefone/LID do `/device`). Nova coluna(s) em `whatsapp_groups` via migração.
- `runDueBroadcastsImpl`: antes de enviar para grupo com `is_announcement && !instance_is_admin`, marcar erro e pular.
- `runDueBroadcastsImpl`: trocar o fallback atual (sendImage da thumb) por `sendLink` com título/autor do oEmbed (reutilizar a lógica de `youtube.functions.ts` num helper server-only).
- Salvar preferência "responder em português" na memória do usuário.

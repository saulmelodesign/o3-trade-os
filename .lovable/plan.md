# Por que o último disparo foi bloqueado

O disparo para saul.melo@azify.com (15:51) foi bloqueado porque o sistema ainda não considera o remetente `noreply@os.azify.com` liberado.

- A conexão Resend só tem permissão de envio e não consegue consultar se o domínio está verificado.
- Nesse caso, a liberação depende de um "Testar remetente" aceito pelo Resend. Esse teste ainda não foi feito, e o remetente nunca foi confirmado.

## O que fazer agora (sem mudança no app)
1. E-mail → Configurações: confirmar o remetente `Azify <noreply@os.azify.com>` e clicar em **Testar remetente**.
2. Com o teste aceito, reenviar o disparo bloqueado.

## Melhorias propostas
- Ao salvar o remetente, fazer o teste automaticamente e mostrar "Remetente liberado" ou o erro do Resend.
- Na revisão do disparo, avisar antes de enviar quando o remetente ainda não estiver liberado, com botão "Testar remetente".
- Botão "Reenviar bloqueados" no histórico depois que o remetente for liberado.

## Detalhes técnicos
- Bloqueio: `sendBlockReason` em `email-core.ts`; `domainStatus` retorna `no_permission` porque `tenants.settings.email.sendConfirmedFrom` está vazio (só existe `from`).
- Reenvio: voltar as linhas `email_recipients` com status `bloqueado` para `pendente` (mesma chave de idempotência) e processar inline.

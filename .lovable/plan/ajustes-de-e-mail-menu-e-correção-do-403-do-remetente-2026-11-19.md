# Ajustes de e-mail, menu e correção do 403 do remetente

## 1. Menu
- Mover "E-mail" para a 4ª posição: Visão geral, Conversas, CRM, **E-mail**, Agenda, ...

## 2. Modelo de e-mail
- Logo Azify do topo e do rodapé passam a ser clicáveis, abrindo https://azify.com/.
- Rodapé: trocar "Assistentes inteligentes, relações humanas." por "Uma empresa do grupo Azimut".

## 3. Correção do 403 ao salvar o remetente (documento enviado)
Causa identificada no código: "Salvar e verificar" consulta a lista de domínios no Resend. A conexão atual só tem permissão de envio, então essa consulta responde 403 e o app trata isso como falha.
- Salvar o remetente (ex.: noreply@os.azify.com) sem depender da consulta de domínios.
- Se a consulta der 403/401, mostrar "Sem permissão para consultar a verificação (a conexão só envia)" — não "domínio não verificado". Mostrar a mensagem do Resend, sem chaves.
- Não exigir status global "verified": domínio com envio verificado e só recebimento pendente conta como apto a enviar.
- Botão separado "Enviar teste" (só ao clicar) para azifymarketing@gmail.com usando o novo remetente; mostra "aceito pelo Resend" apenas com resposta real.
- O servidor usa o remetente salvo da empresa; nada de campanhas/agendamentos sendo liberados automaticamente.

## Detalhes técnicos
- `shell.tsx`: reordenar NAV.
- `email-core.ts` renderSimpleEmail: envolver `<img>` do logo em `<a href="https://azify.com/">`, trocar texto do rodapé; atualizar teste se houver.
- `email.server.ts` domainStatus: retornar `{ state: "verified" | "unverified" | "no_permission" | "error", detail }`; 401/403 → no_permission; aceitar `status` partial quando capacidade de envio verificada.
- `email.functions.ts`/`email.tsx`: salvar sempre o remetente válido; estado de verificação separado; ação explícita de teste.

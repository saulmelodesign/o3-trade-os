# Aviso de conversão também para grupo do WhatsApp

Hoje o aviso de nova conversão vai só para números (ex.: 5511999227272). O campo aceita apenas dígitos, então um ID de grupo como `120363419034872636-group` seria cortado e viraria número inválido.

## O que muda
- Em Configurações → Formulários, a lista de avisos passa a aceitar **números e grupos** (até 5 no total).
- Grupo pode ser informado pelo ID (`120363419034872636-group` ou `...@g.us`); aparece com o nome do grupo quando conhecido ("Azify Revenue Team").
- Já deixo cadastrado o grupo **Azify Revenue Team (120363419034872636-group)** junto com o 5511999227272.
- A mesma mensagem de conversão é enviada ao grupo, pela fila de envio normal (sem envio direto).

## Detalhes técnicos
- `revenue-core.normalizeNotifyPhones`: reconhecer destinos de grupo (`\d{10,25}-group` ou `@g.us` → normaliza para `<id>-group`), manter regras atuais para telefones; testes novos em `revenue-core.test.ts`.
- `saveNotifyPhones` (revenue.functions.ts): mensagem de erro "número ou ID de grupo inválido".
- `forms/$key.ts notifyConversion`: sem mudança de fluxo; o `target` do outbox com `-group` já é enviado pela Z-API como grupo (conferir no envio do outbox e ajustar se necessário).
- UI `NotifyField`: placeholder/ajuda mencionando grupo; mostrar nome do grupo via `community_groups`/`whatsapp_groups`.
- Atualizar `tenants.settings.conversion_notify_phones` do tenant para incluir o grupo.
- Verificar enviando uma conversão de teste e conferindo no outbox o item para o grupo.

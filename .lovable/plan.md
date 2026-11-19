# E-mail: destinatários mais simples

## O que muda para você
Em "Nova campanha", o campo "Origem contém…" sai. No lugar, um seletor de **Destinatários** com duas opções:

1. **Segmento** (para campanhas)
   - Botões prontos: Todos · Leads · MQL · SQL · Clientes.
   - Mostra na hora quantas pessoas entram e quantas podem receber (com e-mail e consentimento).
2. **Escolher leads** (para um e-mail simples e urgente)
   - Lista de leads com e-mail, com busca por nome, e-mail ou empresa.
   - Marque um ou vários; os escolhidos aparecem como etiquetas removíveis ("3 selecionados").
   - Limite de 200 por envio.

O fluxo continua: Criar rascunho → Revisar público → Confirmar/Agendar. Quem não autorizou ou pediu descadastro segue fora automaticamente, mesmo se escolhido à mão.

## Detalhes técnicos
- `email.functions.ts`: `Audience` vira `{ lifecycle?: string; contactIds?: string[] }`; remove `source`. `audienceContacts` filtra por `in('id', contactIds)` (sempre com `tenant_id`) quando houver lista; valida ids (uuid, máx. 200).
- Nova função `searchEmailLeads(tenantId, q)` — membros do tenant, retorna id/nome/e-mail/empresa (limite 30), só contatos com e-mail.
- `email.tsx` (Campaigns): componente `RecipientPicker` com abas Segmento/Escolher leads, contagem via `reviewEmailCampaign`-like preview.
- Campanhas antigas com `source` continuam lendo (campo ignorado).
- Teste em `email-core` para validação da lista (vazia bloqueia, >200 bloqueia).

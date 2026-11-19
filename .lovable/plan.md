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

---

# Ajuste visual: canto curvo
- O canto superior esquerdo da área de conteúdo (onde o menu lateral escuro encontra a página clara, ao lado do logo) passa a ser arredondado, no mesmo raio dos cartões (14px), em todas as telas.
- Técnico: aplicar `rounded-tl-[--radius]` + `overflow-hidden` no container principal do shell em `_authenticated` (layout), sem mudar cores.

# Comunidade: Sugestão de mensagem (documento enviado)
- Na terceira coluna (Insights do grupo), após os indicadores: cartão "Sugestão de mensagem" igual ao de Suporte — texto editável, "Aprovar envio" e "Dispensar sugestão", status real de envio.
- Abrir a página não envia nada; dispensada não reaparece; mensagem nova torna a sugestão desatualizada e bloqueia aprovar a versão antiga; grupo pausado não envia; estado vazio quando faltar histórico.
- Envio pela fila de saída com chave única por sugestão/versão/grupo (sem duplicar em clique duplo/recarga); registra original, texto revisado, versão de contexto, quem revisou, datas e ID da mensagem.
- Técnico: reutilizar as funções/tabela de sugestões de Suporte com contexto "comunidade" (sem tabelas novas se a existente servir); aprovar não altera o playbook.

# E-mail real pelo domínio os.azify.com
- Sai do modo teste: remetente passa a ser `Azify <contato@os.azify.com>` (ajustável), e campanhas/envios urgentes chegam aos leads de verdade.
- Continua respeitando consentimento, descadastro e limites; o botão "Testar conexão" segue existindo.
- Técnico: em `email-core.ts`, remetente vindo de constante do domínio verificado; remover o bloqueio de destinatário fixo só para envios da fila (checagem de elegibilidade mantida); checar no Resend que o domínio está verificado antes do primeiro envio; atualizar a regra correspondente no AGENTS.md/memória.

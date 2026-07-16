# Plano

## 1. Composer do grupo (aba Histórico & IA)

**Arquivo:** `src/components/message-composer.tsx` e `src/routes/_app.grupos.$groupId.tsx`

- Unificar em um único botão "IA" (dropdown/menu) no lado esquerdo do composer, agrupando:
  - **Criar a partir de uma ideia** (fluxo atual `genIdea`)
  - **Sugestões automáticas** (fluxo atual `genPosts` — 3 posts sugeridos)
  - Manter também: anexar imagem
- Remover botões separados "Criar com IA" / "Sugestões" que hoje ficam duplicados no card lateral e no composer.
- Aumentar em 50% a altura da textarea "escrever para o grupo" (de `min-h-[80px]` → `min-h-[120px]`; versão compact `60→90`).

## 2. Aniversários unificados em Membros

**Arquivos:** `src/lib/gcom.functions.ts`, `src/routes/_app.membros.tsx`, `src/routes/_app.grupos.$groupId.tsx`, `src/lib/community.functions.ts`

- Expor `birthday` no retorno de `listMembers` (join com `community_member_profile`).
- Adicionar coluna "Aniversário" na tabela de Membros com editor inline (mesmo Popover pattern de Tags → input `type="date"` + botão salvar). Nova server fn `updateMemberBirthday({ phone, birthday })` gravando em `community_member_profile` (upsert).
- Dentro do grupo (`/grupos/$groupId`): o campo aniversário passa a ser **somente leitura**, exibindo o valor vindo de `community_member_profile` (fonte única). Botão "Editar" leva para `/membros?search={phone}`. A geração da mensagem de parabéns e o envio DM permanecem no grupo.

## 3. Listar TODOS os membros de todos os grupos

**Arquivo:** `src/lib/gcom.functions.ts` (função `listMembers`)

- Hoje `listMembers` lê `gcom_members`. Vamos expandir para incluir também linhas de `whatsapp_group_participants` (deduplicando por telefone), enriquecendo nome/foto via `whatsapp_contact_aliases` e resolvendo com `resolveDisplayName` (mesma lógica anti-tilde já usada nos grupos).
- Campos adicionais expostos: `groups: string[]` (nomes dos grupos onde aparece) — mostrado como badges na tabela.

## 4. Sincronização de nomes — alternativa robusta

**Arquivos:** `src/lib/community.functions.ts` (`syncGroupMemberNames`), `src/lib/zapi.server.ts`

Atual: `/contacts/{phone}` + fallback pushname. Alguns nomes ainda não são obtidos. Alternativas a somar (cascata):

1. **`/chat-metadata/{phone}`** e **`/profile/{phone}`** da Z-API (retornam `pushname` mesmo quando o `/contacts` não tem o contato salvo).
2. Recuperar `senderName` das últimas mensagens desse telefone em `whatsapp_messages` (é o pushname que o WhatsApp entrega no evento de mensagem — sempre original, nunca da agenda).
3. Se ainda vazio, tentar `/group-metadata/{groupId}` (já usado) mas priorizar o participante `.notify` / `.pushname` (Z-API retorna ambos em versões novas).
4. Novo botão na página de Membros: "Sincronizar todos" — roda o passo (2) em lote para todos os telefones sem nome ou com nome placeholder.

Todas as fontes passam por `stripTildePrefix` + `looksLikePlaceholder` antes de gravar.

## 5. Nova seção: SDR — Disparos em massa

**Nova rota:** `src/routes/_app.sdr.tsx` (item novo no sidebar "SDR / Disparos")
**Novas server fns:** `src/lib/sdr-broadcasts.functions.ts`
**Schema:** aproveitar `whatsapp_broadcasts` (já existe) + nova tabela `sdr_leads` (opcional; usa `whatsapp_messages` + `whatsapp_contact_aliases` para a lista de contatos).

Fluxo/telas:

- **Seleção de destinatários:** filtros por tag, grupo, sentimento (`whatsapp_messages.sentiment`), horário mais ativo do contato, dias da semana ativos, última interação. Preview de contagem.
- **Painel de sinais por contato** (drawer ao clicar): histórico de conversa (`whatsapp_messages`), sentimento predominante, horário/dia mais ativos (agregado das mensagens), piloto automático on/off (linka `whatsapp_autopilot`).
- **Compositor com IA:** botão "Sugerir mensagem" que chama `generateCached` usando o playbook ativo + sinais do lead.
- **Anti-spam / preservação da linha:**
  - Rate limit: máx N mensagens por hora (config em `workspace_settings`, default 30).
  - Delay aleatório entre envios (8–25s).
  - Janela horária permitida (default 09h–19h horário Brasil, configurável).
  - Skip automático de contatos que responderam nas últimas 24h ou que já receberam broadcast nos últimos 7 dias.
  - Personalização obrigatória: mensagem deve conter `{nome}` (validação no submit) para não parecer template.
  - Máx 2 broadcasts pendentes por dia por instância.
- **Execução:** enfileira em `whatsapp_broadcasts` (status `queued`) e o cron existente `api/public/hooks/run-broadcasts` faz o disparo respeitando os limites acima. O piloto automático continua respondendo às respostas.
- **Ganchos HubSpot (preparação, sem implementar agora):** deixar campos `crm_deal_id nullable`, `crm_status text` em `whatsapp_broadcasts` (via migração) e um TODO no fluxo pós-resposta para criar o negócio via connector HubSpot.

## Ordem de implementação

1. Migração: coluna `crm_deal_id`, `crm_status` em `whatsapp_broadcasts` + verificar grants.
2. Composer unificado (rápido).
3. `listMembers` estendido + coluna aniversário.
4. Sync de nomes com fallbacks adicionais + botão global em Membros.
5. Rota SDR completa (server fns + UI + anti-spam).

## Detalhes técnicos

- Todas as server fns novas usam `createServerFn` com validação Zod-like manual (padrão do projeto).
- Sem novos secrets: usa Z-API e Lovable AI já configurados.
- HubSpot fica como TODO (comentário) — não instalar connector nesta iteração.
- Testes: adicionar cases em `community-name.test.ts` para novos placeholders detectados, e um teste de `listMembers` deduplicando por telefone entre `gcom_members` e `whatsapp_group_participants`.

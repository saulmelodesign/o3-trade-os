- O3 Trade OS is multi-tenant: every CRM table carries tenant_id with RLS via public.is_tenant_member; server functions in src/lib/crm.functions.ts re-check membership — never trust tenant from the browser alone.
- Dashboard KPIs and their lists share the same query builders in crm.functions.ts so counts always match.
- Legacy WhatsApp/community code and tables (gcom_*, whatsapp_*) are kept dormant for reuse in later prompts.
- Revenue modules (02–11) share one engine: src/lib/revenue.server.ts (outbox with unique action_key + lease, jobs, Z-API webhook, AI with budget reservation) and src/lib/revenue.functions.ts (tenant-checked CRUD whitelist + actions); pure rules live in src/lib/revenue-core.ts with tests — keep business rules there.
- Every WhatsApp send goes through the outbox and is re-checked for eligibility at send time; never call Z-API directly from UI actions.
- Z-API callbacks are unsigned: tenant is resolved only from the per-integration secret URL (/api/public/revenue/webhook/$secret); never trust tenant ids in payloads.
- Background work runs in /api/public/hooks/revenue-worker (cron every minute), never browser timers.
- The revenue webhook (/api/public/revenue/webhook/$secret) also runs src/lib/legacy-zapi-webhook.server.ts so group names, photos, mood and button events stay fed; Z-API must point at the public project--<id>-dev/prod domain because id-preview and lovableproject.com return 401 to outside callers.
- Community rich sends (poll, buttons, link, media) go through src/lib/community-hub.functions.ts, which checks tenant role and that the group belongs to the tenant and is monitored; plain text posts use the outbox, and "send now" is processed inline because cron only reaches the published app.
- Site form capture: tenants.site_form_key identifies the tenant for /api/public/revenue/forms/$key (fed by /api/public/revenue/track.js); field mapping lives in revenue-core mapSiteFormFields — never trust tenant ids in the payload.
- Ready-made presets (cadences, message/ABM templates) live in src/lib/revenue-presets.ts with fixed keys and are installed via installPresets, so re-installing never duplicates.
- Site form conversions match leads by email and Brazilian phone variants (with/without the extra 9), stamp last_conversion_at and open a deal only when the lead has no open one.
- The Z-API webhook answers immediately and runs AI/outbox/legacy work via runInBackground (src/lib/background.server.ts, ctx.waitUntil) because Z-API cancels slow requests; stuck outbox items are recovered by stuckOutboxAction (echo → sent, first cut → retry, then failed).
- Real e-mail sends use the default sender in email-core (EMAIL_DEFAULT_FROM, verified Resend domain) unless the tenant sets another; the connection test keeps its fixed test recipient.
- Seller role (tenant_role 'vendedor') is limited to Conversas: RLS uses is_seller/can_access_integration/can_access_conversation plus RESTRICTIVE policies, and revenue.functions member() denies sellers unless a function opts in with { seller: true } — UI hiding alone is never enough.
- Each WhatsApp connection is an integrations row: is_central = company/Gabi number (env credentials), seller rows have a unique owner_membership_id and server-only credentials in integration_credentials; sends resolve the connection from the conversation and never fall back from a seller conversation to the central one.
- Calendar invites reuse appointments (version + opaque public_token) and appointment_deliveries keyed by appointment+version+recipient+channel+kind; .ics is built by rules in src/lib/ics.ts, no external calendar calls.
- Forecast rules (quarters in tenant TZ, partial sums where empty ≠ zero, weighted forecast, goal gap/coverage, deal alerts, last-admin protection) live in src/lib/forecast-core.ts with tests; src/lib/reports.functions.ts builds cards, list and charts from one filtered population so numbers always match.
- Deal status/closed_at and deal_stage_history are maintained by DB triggers on stage change — never set them only in app code.
- Tenant user management lives in src/lib/team.functions.ts (tenant admins only); the legacy src/lib/users.functions.ts (admin_master) is unused.
- Landing pages never expose a material file URL or webinar room link in the published page payload; they are returned only by submitPublicForm after the form (material) or a confirmed registration (webinar). Success copy comes from revenue-core formSuccessMessage.
- Native e-mail uses its own queue (email_recipients with lease + idempotency key, processed by the revenue worker) instead of the WhatsApp outbox; rules live in src/lib/email-core.ts — the outbox is WhatsApp-shaped and e-mail needs consent/suppression checks at send time.
- Support replies (src/lib/support.functions.ts) require an explicit destination already linked to the ticket (group, private conversation or contact e-mail); internal notes live in ticket_notes and are never sent.
- Screens follow the MVP layout via shared blocks in src/components/revenue/page.tsx (PageHeading, StatGrid, Section, Banner, Badge); pure insight rules live in src/lib/mvp-insights.ts with tests — keeps every screen consistent and numbers real.
- Marketing e-mail double opt-in reuses the request e-mail row (purpose pedido_aceite) and its opaque token at /api/public/email/optin/$token; request limits live in email-core optinRequestBlock — no extra token table needed.
- Conversation handling "ia" changes only by a manual switch; automatic events go through revenue-core autoHandling and just flag the queue — the user wants the assistant kept on until a human switches back.
- Support groups (category suporte) are shown only in /suporte; group conversation/insights panels live in src/components/revenue/group-panels.tsx shared with Comunidade.
- Group category lives in community_groups.category (tenant-scoped, RLS); whatsapp_groups.category is only a legacy mirror for playbook learning.
- E-mail campaign audience lives in email_campaigns.audience as { mode: lists|all|pick, include, exclude, contactIds, basis }; lists are derived refs (lifecycle:/source:/segment:) filtered by email-core filterAudience, and a non-consent legal basis is written to contact_preferences only after confirmation, for leads without a record. Refusal/unsubscribe always win.
- Switching a conversation to the assistant (setHandling → revenue-core handoffAction) replies immediately when the contact is awaiting a reply; the access e-mail uses the "acesso_plataforma" transactional template, with credentials injected only at send time.
- Live screens: one Supabase realtime channel (src/components/revenue/live-sync.tsx) invalidates message/conversation queries; without realtime it revalidates every 20s while visible. Migration 0023 adds messages/conversations to the supabase_realtime publication.
- E-mail notifications (src/lib/alerts.server.ts, rules in alerts-core.ts with tests): only one consolidated weekly report (default Friday 17h tenant TZ, job weekly:<date>) — no per-message SLA e-mails and no daily digest, by user request. Settings in tenants.settings.notifications (Configurações → Notificações): day/hour, "sem resposta" threshold, sections, recipients (admins/gestores or a subset) + extra e-mails. Support mood is stored in community_groups.mood_index (twice-daily refresh + on-demand analysis).
- Legacy community server functions (gcom.functions via previewAdminAuth, group-insights, group-playbook) require a real session; all /api/public/hooks/* routes require the cron secret. previewAutoLogin only works with PREVIEW_LOGIN_ENABLED=true.
- Lead engagement (0–100) = capped points for e-mail opens/clicks (30d), site visits (30d, linked via form_submissions.source.visitor), form conversions (90d) and inbound WhatsApp (14d); rules in engagement-core.ts with tests, data in engagement.server.ts. Saved segment lists live in tenants.settings.lists (rule-based, ref saved:<id>) and are resolved at send time.
- Subject A/B test: confirmEmailCampaign splits eligible recipients (related.ab A/B); the rest wait with status "rascunho" + related.ab "rest" until job ab:<campaign> (decideAbTest) releases them with the winning subject. No opens/clicks → A wins.
- Validate DB ids with idSchema from src/lib/ids.ts (8-4-4-4-12 hex), never z.string().uuid(): tenant ids here are not RFC-4122 variant-compliant and fail with "Invalid UUID".
- Automation flows (src/lib/automations-core.ts, tests): entries (TRIGGERS) + ordered steps (wait / e-mail / WhatsApp), stored in tenants.settings.communicationAutomationDrafts; old single-email drafts are converted by cleanFlow. E-mail steps reuse the transactional SimpleEmail editor and renderSimpleEmail layout via src/components/revenue/email-blocks.tsx. Flows are drafts/review only — no execution engine yet.

## Pré-venda na conversa (closers e passagem IA ↔ humano)
- Closers: `tenants.settings.closers` (`CloserConfig[]`, `cleanClosers`/`closerRules` em revenue-core). Config na Agenda (admin/gestor) via `getClosersConfig`/`saveClosersConfig`.
- Agendador único: `MeetingScheduler` (components/revenue/presale-panel.tsx), usado no card "Agenda" da conversa (`ConversationAgenda`: reuniões, remarcar, cancelar, nova) e nos diálogos da página Agenda (Nova reunião / detalhe → Remarcar). Usa `closerSlots` e `bookWithCloser` (conversationId | contactId | appointmentId). Com conversa → `scheduleInviteCore` (convite se `notify`); lead sem conversa → só registra. O antigo InvitePanel e o form "Agendar reunião" sem closer foram removidos; `bookAppointment` segue no servidor sem uso na tela.
- Página Agenda: semana/lista com filtro e cor por closer; "Configurar" (admin/gestor) reúne regras gerais e closers.
- Migration 0024 troca a trava de horário da empresa por trava por responsável. Sem ela, dois closers no mesmo horário exato dão conflito (mensagem amigável).
- A caixa de mensagem fica sempre liberada, como nos grupos (a trava com "Assumir conversa" foi retirada em 04/12 a pedido do Saul); o modo muda no cartão Atendimento. "Devolver para a assistente" abre resumo editável (`handoffSummaryDraft`) e `setHandling({summary})` grava nota interna `sent_by = "passagem"` com `HANDOFF_PREFIX`; `draftReply` lê a última (14 dias) em `<passagem_da_equipe>`.
- Copiloto sugere agendar quando a última `qualification_results.meeting_eligible` é true e não há reunião futura.

## Tarefas, movimentação e kanban (03/12)
- Tarefas do CRM: `src/lib/tasks.functions.ts` (listTasks, saveTask, deleteTask, taskLookup) e regras puras em `tasks-core.ts` (grupos atrasadas/hoje/próximas/sem prazo/concluídas no fuso de SP; prazo sem hora = meia-noite local = dia inteiro). Página `/tarefas` e seção `TasksBox` (lead e oportunidade) usam `components/revenue/task-editor.tsx`. Sem migration: usa só title, due_at, done, assignee_id, contact_id, deal_id. Tarefas com `process_case_id` ficam fora (são de Operações). Excluir só admin/gestor (RLS).
- Operações: mover card (arraste ou select) passa por `missingRequirements`; se faltar campo da etapa, o modal `MoveGate` pede os campos e salva valores + etapa num só `save`; documentos/tarefas pendentes bloqueiam com "Abrir caso". Filtro padrão de situação = todas, para casos aprovados/negados/concluídos continuarem no pipe.
- CRM: `listDeals` devolve `compliance` por oportunidade (último caso do processo compliance) e o card mostra o selo; sem acesso ao processo, sem selo. Kanban com movimento otimista, destaque da coluna e rolagem automática (`kanban-drag.tsx`).
- Novo lead pode criar a oportunidade junto (pipeline padrão); "Nova oportunidade" aceita cadastrar lead novo.

## Propriedades e páginas de registro (04/12) — migration 0026
- Propriedades: `crm_select_fields` (da 0025) virou o catálogo de propriedades de todos os tipos (`field_type`, `group_name`, `position`, `required_stage_ids`, `read_only`; `source_label` não é mais usado). Valores seguem em `crm_select_values` como lista de textos (um item para campo simples). Formulário público e a tela antiga de seleção filtram só `select`/`multiselect`.
- Catálogo de campos padrão em `crm-properties-core.ts` (`PRESET_PROPERTIES` + `NATIVE_PROPERTIES`, listas em `OPT`), instalado por `ensureCrmPresets` (chaves fixas, versão em `tenants.settings.crmPropertiesPreset`; subir `PRESET_VERSION` para completar). Validação/formatação: `cleanPropertyValue` / `displayPropertyValue` (testes).
- Páginas de contato, empresa e negócio: `components/revenue/record-page.tsx` (RecordShell 3 colunas, RecordHeader com ações rápidas, PropertyCards com edição no campo, "Ver todas as propriedades", ActivityTimeline com abas, AssociationCard). Linha do tempo em `record-timeline.functions.ts`. Campos nativos do contato/empresa: `saveNativeProperty`; do negócio: `updateDeal`.
- Regra de movimentação do negócio: propriedades com a etapa em `required_stage_ids` (e motivo de perda em Lost) são exigidas por `updateDeal` no servidor; `useDealStageGate` (deal-stage-gate.tsx) abre o modal na página e no kanban.
- `notes.company_id` (observação direto na empresa).
- Kanban (Negócios e Operações): navegador flutuante `KanbanNavigator` (kanban-drag.tsx) fixo no rodapé, com setas e mini-mapa arrastável.

## Operações e relatórios (04/12, tarde)
- Kanban de Operações no padrão do CRM (colunas 245px, cartão com selo de situação, empresa, título, oportunidade, prazo e iniciais do responsável). `listProcessCases` devolve `company_name` e `deal_title`. Mover por arraste (com o MoveGate) ou dentro do caso.
- Filtro "Responsável" do CRM: `OwnerSelect filter` (sem rótulo, altura dos outros filtros).
- Relatórios → "Reunião Forecast" (padrão): regras em `forecast-board-core.ts` (testes), dados em `forecast-board.functions.ts`. Etapas reconhecidas pelo nome ("Reunião agendada", "Proposta enviada"; perdido = `is_lost`), origem agrupada por `sourceGroup`, pipeline de parceiros pelo nome. Metas de Setup/MRR = soma de `sales_goals` do tri; metas de propostas inbound e de parcerias em `tenants.settings.forecastBoard` (botão "Metas do painel", admin/gestor). A aba "Forecast e metas" mantém o relatório anterior.

## Desempenho (05/12)
- `nav-counts` não entra na atualização ao vivo (custava `support_group_activity`, ~0,7s, a cada mensagem em cada aba): atualiza a cada 60s.
- Visão geral: mensagens de 7 dias sem junção com conversas; grupos saem por `not in` de IDs (até 200 grupos; acima disso volta à junção).
- Reunião Forecast: contatos só dos últimos 200 dias, histórico e origem buscados em paralelo, cache de 5 min no navegador.
- Contador do menu (`navCounts`) não usa mais `support_group_activity`: lê a última mensagem recebida de cada conversa de grupo de suporte pelo índice (cliente do servidor, após checar acesso).
- Visão geral: média de pontuação busca só pontuações > 0 e divide pelo total de contatos.

## Fórum de Clientes — removido (09/12)
- O módulo foi tirado do app a pedido: rota `/forum`, item do menu, `forum*.ts`, painéis e as tarefas `forum_session`/`forum_group` do worker (tarefas antigas desses tipos só são marcadas como concluídas). As tabelas `forum_*` (migration 0028) continuam no banco, sem uso. Não reintroduzir sem pedido.

## Perfil do usuário e Configurações (07/12)
- Nome e foto do usuário logado: `src/lib/profile.functions.ts` (getMyProfile, saveMyProfile, uploadMyAvatar, removeMyAvatar — só a linha de `profiles` com id = claims.sub; foto em `brand-assets/avatars/<user>`), hook `useMyProfile`. O topo do app mostra foto/nome do usuário + papel · empresa (não mais o nome da empresa como se fosse o usuário).
- Configurações usa menu lateral em grupos (`SETTINGS_GROUPS` em configuracoes.tsx) no lugar das abas; `?tab=` continua abrindo a seção. "Minha conta" = Perfil (`profile-settings.tsx`) + senha (`AccountSettings`). Engrenagem duplicada do topo removida (fica só a do menu lateral); "Minha conta" do menu do usuário abre `/configuracoes?tab=conta`.

## Integrações (09/12)
- O3 Trade OS usa só Z-API (WhatsApp) e Resend (e-mail). Toda a integração com HubSpot (importador, sincronização, tela em Configurações, passo no revenue-worker, campos hs_*/hubspot_id) e o cliente WAPI não usado foram removidos do código. Não reintroduzir HubSpot.
- As colunas `hubspot_id`, a função `merge_hubspot_sync_state` e dados antigos ainda podem existir no banco; a limpeza opcional está em `supabase/manual/remover-hubspot.sql` (rodar manualmente, com backup).
- Ambiente de teste sem login: com o segredo PREVIEW_LOGIN_ENABLED=true, a tela /auth entra sozinha como "teste@o3trade-preview.local" (admin de todas as empresas) só em domínios de teste (localhost, id-preview--*, *.lovableproject.com). O domínio publicado continua exigindo login. Tirar o segredo desliga.

## Configurações: número da Gabi e marca (09/12)
- Menu lateral: títulos dos grupos em negrito. Seção WhatsApp abre com o card "Número da Gabi" (antes do Z-API e das conexões dos vendedores).
- "Remover número" (`centralWhatsappDisconnect`, só admin, com confirmação): chama `/disconnect` da Z-API na instância central, pausa a integração e apaga `phone`. Outro número entra lendo um novo QR Code.
- Marca: 4ª cor `secondaryColor` ("Secundária", padrão `#183c8e`) pinta o título "Precisa de ajuda?" do layout padrão; marcas salvas sem ela usam o padrão (`cleanBrand`).
- Menu: o selo "WhatsApp" do topo leva admin/gestor a Configurações → WhatsApp (`?tab=whatsapp`; a página acompanha a aba da URL) e o vendedor a Conversas, onde ele conecta o próprio número.
- Cartões de indicador (`SOFT_BG` em page.tsx, usado no painel, agenda, SDR, ABM, e-mail e suporte) em degradês de cinza. Gráfico "Conversas que avançam": barra clara amarela e parte qualificada em amarelo escuro `#E5AE14`.

## E-mails de acesso pelo Lovable (09/12)
- Enquanto o remetente próprio não está verificado (`accountEmailReady` = falso), cadastro e senha saem pelo e-mail provisório do Lovable (Auth da Lovable Cloud), sem senha no corpo:
  - novo usuário: `auth.admin.inviteUserByEmail` → link abre `/auth?mode=password` para a pessoa criar a senha; conta que já existia só ganha o vínculo (aviso na tela);
  - "Enviar acesso" (recuperação): `auth.resetPasswordForEmail`; "Entrar por verificação de e-mail": `auth.signInWithOtp` com `shouldCreateUser: false`.
- Com o remetente verificado, volta o envio pelo Resend no visual da marca (senha provisória / link próprio). O endereço de `appOrigin()` precisa estar nas URLs de redirecionamento permitidas do Auth.
- Aviso de cookies (site-tracker.js) no visual O3: grafite #15181d, botão "Aceitar" amarelo #fdca40, cantos 18px/12px, DM Sans com Arial de reserva; a prévia em Privacidade e LGPD segue o mesmo visual.
- Endereço base dos links (`EMAIL_ORIGIN`) = app publicado `https://o3tradehub.lovable.app`. Os domínios `project--<id>.lovable.app` (com ou sem `-dev`) respondem "Forbidden" fora do workspace: não usar em e-mails, convites nem no script do site.

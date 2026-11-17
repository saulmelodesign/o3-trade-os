# Azify Revenue — Etapa 1: Fundação, CRM e estrutura visual

O app passa a ser o **Azify Revenue**, seguindo o briefing e o protótipo do pacote. Esta etapa entrega só a fundação, o CRM e a navegação; WhatsApp, assistente inteligente e agenda externa ficam para os próximos prompts.

## O que acontece com o app atual
- Grupos, Membros, SDR, Novo disparo, Playbooks e Dashboard atuais saem do menu e das rotas. O código de WhatsApp (Z-API, webhooks, sincronização) e os dados já gravados **ficam guardados** no projeto e no banco, para reaproveitar no prompt 02 (WhatsApp e conversas) e 09 (Comunidade). Nada é apagado do banco.
- O modo "Preview Admin" simulado é removido: login real obrigatório. O usuário saul.melo@azify.com vira administrador da empresa "Azify".

## Visual
- Barra superior e menu lateral azul escuro, ações em azul vivo, cartões brancos, fundo claro (igual ao protótipo).
- Logotipo só com ícone; menu compacto por ícones com dica ao passar o mouse, sem expandir, sem faixa Workspace.
- Cabeçalho: busca, notificações, configurações e conta.
- Selo "Dados fictícios" visível só na empresa de demonstração.

## Áreas (rotas)
Visão geral · Conversas · CRM e oportunidades · Agenda · Cadências · SDR / disparos · Mensagens · Assistente inteligente · Comunidade · ABM · Relacionamento · Suporte · Páginas e eventos · Configurações.
Somente Visão geral, CRM (leads, empresas, oportunidades) e Configurações (empresa, usuários, pipeline) funcionam; as demais mostram "Em implementação", sem botões falsos.

## Empresas e acesso
- Cada cliente é uma empresa separada; usuários entram por convite com papel admin, gestor, vendedor ou atendente.
- Todo dado carrega a empresa e o banco só devolve dados de empresas onde o usuário é membro ativo — também ao abrir por link/ID direto.
- Empresa "Demo" separada, só com dados fictícios do pacote.

## CRM
- **Leads**: lista com busca, filtros removíveis e paginação; cadastro com identidades (telefone/e-mail normalizados, sem duplicar por nome ou nova mensagem), anotações, tarefas e **endereço de entrega** (rascunho/confirmado só se completo).
- **Empresas** do lead (sem ficha de empresa própria na oportunidade).
- **Oportunidades**: Kanban e tabela, pipeline configurável (qualificação, reunião agendada, reunião realizada, proposta, negociação, ganho, perdido).
- **Página da oportunidade** em três áreas, abas Visão geral, Atividades e Inteligência (esta como pendente). Contato principal destacado abaixo da empresa; nome da empresa e "Abrir lead" abrem o cadastro do lead.
- Vínculo ABM preparado lendo o mesmo endereço do lead.

## Visão geral
Indicadores calculados do banco: Leads na base, Pipeline em aberto (quantidade e valor), Reuniões agendadas. Clicar abre a lista com exatamente o mesmo filtro (período/empresa) e mesma contagem.

## Verificação
Testes automáticos: isolamento entre duas empresas (lista, link direto e funções), lead e oportunidade persistem após recarregar, endereço não duplica cadastro, contagens do painel = listas. Conferência visual no preview.

## Detalhes técnicos
- Migração nova com `tenants`, `memberships` (enum de papel), `profiles`, `companies`, `contacts`, `contact_identities` (único por tenant+canal+valor normalizado), `contact_delivery_addresses` (único por contato), `pipelines`, `stages` (slug estável, flags won/lost/closed), `deals`, `deal_contacts` (um principal), `activities`, `notes`, `tasks`, `abm_accounts` (referência ao contato, sem copiar endereço), `meetings` mínimo para o indicador. GRANTs + RLS via função `is_tenant_member(tenant_id)` security definer; triggers validam referências no mesmo tenant.
- Server functions com `requireSupabaseAuth`; o tenant ativo é verificado no servidor, nunca confiado do navegador.
- Rotas sob `_authenticated/` (gate gerenciado), substituindo `_app`; `/` redireciona para `/visao-geral`.
- Seed da Demo a partir de `dados-demonstracao.json` via migração.
- Tabelas antigas (gcom_*, whatsapp_*) permanecem intactas.

## Ao final
Relato com rotas entregues, resultados dos testes, pendências externas e o próximo prompt (02 — WhatsApp e conversas).

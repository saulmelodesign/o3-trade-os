# Próximo lote: Relatórios e forecast + gestão de usuários

O lote anterior (vendedor, Meu WhatsApp, convites .ics, Gabi) está concluído. Da atualização consolidada, este lote cobre as duas partes que não dependem de credenciais ou domínio. E-mail marketing, suporte por e-mail, landing pages e o visual MVP-Azify-2 ficam para os lotes seguintes.

## 1. Oportunidade com campos comerciais completos
- Novos campos na oportunidade: setup, MRR, fechamento efetivo, status (aberta / ganha / perdida), origem atribuída, prioridade, plano de ação e motivo de perda. "Valor do negócio" continua sendo o valor atual.
- Setup e MRR ficam vazios quando não forem informados. Nunca são calculados a partir do valor.
- Cada etapa ganha uma probabilidade (%), editável em Configurações → Etapas do pipeline.
- Cada mudança de etapa é registrada com data e autor. Esse histórico só passa a existir daqui para frente: o passado não é inventado.
- A ficha da oportunidade passa a mostrar e editar esses campos. Ao marcar como perdida, o motivo é obrigatório.

## 2. Nova página "Relatórios"
- Filtros: este mês, este trimestre, próximo trimestre, vendedor, pipeline e origem. As datas seguem o fuso da empresa, inclusive na virada de ano (4º trimestre → 1º do ano seguinte).
- Cards deste e do próximo trimestre: setup previsto, MRR previsto, valor e quantidade de negócios.
  - Quando só parte dos negócios tem valor preenchido, o card mostra quantos foram preenchidos e indica que a soma é parcial. Vazio não conta como zero.
- Forecast ponderado: soma de valor × probabilidade da etapa, só dos negócios abertos com fechamento previsto no período. Ele vem rotulado como estimativa.
- Por vendedor: meta, ganho, % da meta, pipeline aberto, pipeline ponderado, lacuna e cobertura. Sem meta, aparece "—", sem divisão por zero.
  - As metas de setup e de MRR são separadas e cadastradas pelo administrador por trimestre.
- Lista de negócios com os mesmos filtros dos cards (os números sempre batem). Cada linha abre a oportunidade.
- Gráficos: negócios e valor por etapa atual, por origem e por motivo de perda. O funil histórico só aparece quando existir histórico real de etapas.
- Alertas automáticos, sem IA:
  - sem próximo passo
  - fechamento vencido
  - só uma pessoa envolvida
  - campos faltando
  - ganho ou perdido sem data efetiva (aparece como pendência, fora do trimestre)
  - concentração em uma só origem
- O vendedor não vê esta página (continua só em Conversas).

## 3. Usuários e master
- Em Configurações → Usuários, o administrador:
  - cria um usuário com e-mail e senha provisória (sem envio de e-mail, que segue bloqueado até verificar o domínio);
  - escolhe o papel (administrador, gestor, vendedor ou atendente);
  - pode suspender ou reativar o acesso.
- Ninguém pode rebaixar nem suspender o último administrador da empresa. Também não dá para tirar o próprio acesso de administrador por engano.
- Uma pessoa pode estar em mais de uma empresa sem duplicar a conta.

## Testes
- Limites de trimestre, incluindo a virada de 4º para 1º trimestre, no fuso de São Paulo.
- Somas parciais com vazio e com zero.
- Forecast ponderado.
- Lacuna e cobertura com meta ausente, atingida e superada.
- Ganho ou perdido sem data efetiva fora do trimestre.
- Último administrador protegido.
- O vendedor é bloqueado nos relatórios pelo servidor.
- Conferência da página no computador e no celular.

## Detalhes técnicos
- Migração incremental em `deals`: `setup_amount`, `mrr_amount` (nullable), `closed_at`, `status` (default 'aberto'), com backfill pelas flags is_won/is_lost da etapa. Também `source`, `priority`, `action_plan` e `loss_reason`.
- `stages.probability` (0–100) e nova tabela `deal_stage_history` (deal, de/para, autor, data), gravada por trigger.
- Nova tabela `sales_goals` (tenant, membership, ano, trimestre, métrica setup/mrr, valor).
- Todas as tabelas novas com tenant_id, GRANT, RLS e a política restritiva "seller blocked".
- Regras puras em `src/lib/forecast-core.ts` (trimestres em TZ, cobertura, soma parcial, ponderado, alertas), com testes Vitest.
- Server functions em `src/lib/reports.functions.ts`: o mesmo construtor de consulta serve os cards e a lista.
- Usuários em `src/lib/users.functions.ts` (admin do tenant). A criação usa a API administrativa de autenticação, chamada no servidor somente depois de checar o papel.
- Rota nova `/relatorios` e item no menu.

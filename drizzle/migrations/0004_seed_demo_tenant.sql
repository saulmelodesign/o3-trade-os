WITH src(k,name,company,role,source,score,phone,email) AS (VALUES
 ('c1','Mariana Costa','Nexa Tecnologia','Diretora de operações','Landing page',86,'5511900001001','mariana@example.com'),
 ('c2','Rafael Mendes','CloudBridge','CTO','Evento',74,'5511900001002','rafael@example.com'),
 ('c3','Camila Oliveira','Vertex Digital','Head de vendas','WhatsApp',92,'5511900001003','camila@example.com'),
 ('c4','Pedro Almeida','Lumina Health','Diretor comercial','Indicação',63,'5521900001004','pedro@example.com'),
 ('c5','Juliana Santos','Atlas Finance','CIO','Campanha ABM',81,'5511900001005','juliana@example.com'),
 ('c6','Bruno Rocha','Orbit Solutions','Fundador','WhatsApp',56,'5531900001006','bruno@example.com'),
 ('c7','Ana Ribeiro','Prisma Commerce','CEO','Landing page',89,'5511900001007','ana@example.com'),
 ('c8','Lucas Martins','Delta Labs','Head de tecnologia','Evento',77,'5541900001008','lucas@example.com')
), co AS (
 INSERT INTO public.companies(tenant_id,name) SELECT '00000000-0000-0000-0000-00000000d001', company FROM src RETURNING id, name
), ct AS (
 INSERT INTO public.contacts(tenant_id,company_id,name,role,source_first,source_last,score)
 SELECT '00000000-0000-0000-0000-00000000d001', co.id, s.name, s.role, s.source, s.source, s.score FROM src s JOIN co ON co.name=s.company
 RETURNING id, name, company_id
)
INSERT INTO public.contact_identities(tenant_id,contact_id,channel,normalized_value)
SELECT '00000000-0000-0000-0000-00000000d001', ct.id, x.ch, x.v FROM ct JOIN src s ON s.name=ct.name
CROSS JOIN LATERAL (VALUES ('phone', s.phone), ('email', s.email)) AS x(ch,v);

WITH d(contact,title,stage,amount,owner,dt,nxt) AS (VALUES
 ('Mariana Costa','Automação da operação comercial','qualificacao',24000,'Saul','2026-11-24','Concluir qualificação'),
 ('Bruno Rocha','Assistente inteligente de vendas','qualificacao',18000,'Saul','2026-11-27','Entender o volume de leads'),
 ('Rafael Mendes','Relacionamento e suporte','reuniao_agendada',36000,'Gabriela','2026-11-25','Discovery em 17/11'),
 ('Pedro Almeida','Qualificação de leads','reuniao_agendada',15000,'Saul','2026-11-26','Confirmar presença'),
 ('Camila Oliveira','Operação de pré-vendas','reuniao_realizada',42000,'Gabriela','2026-11-20','Revisar proposta'),
 ('Juliana Santos','CRM e comunidades','proposta',54000,'Saul','2026-11-23','Alinhamento com o comitê'),
 ('Ana Ribeiro','Assistente inteligente comercial','negociacao',30000,'Gabriela','2026-11-12','Iniciar onboarding'),
 ('Lucas Martins','Suporte e relacionamento','reuniao_realizada',28000,'Saul','2026-11-30','Aguardar retorno da proposta')
), ins AS (
 INSERT INTO public.deals(tenant_id,primary_contact_id,company_id,pipeline_id,stage_id,title,amount,owner_name,expected_close_at,next_step)
 SELECT c.tenant_id, c.id, c.company_id, st.pipeline_id, st.id, d.title, d.amount, d.owner, d.dt::date, d.nxt
 FROM d JOIN public.contacts c ON c.name=d.contact AND c.tenant_id='00000000-0000-0000-0000-00000000d001'
 JOIN public.stages st ON st.pipeline_id='00000000-0000-0000-0000-0000000dd001' AND st.slug=d.stage
 RETURNING id, tenant_id, primary_contact_id
)
INSERT INTO public.deal_contacts(tenant_id,deal_id,contact_id,is_primary) SELECT tenant_id,id,primary_contact_id,true FROM ins;

INSERT INTO public.meetings(tenant_id,contact_id,title,starts_at,duration_min,status,owner_name)
SELECT c.tenant_id, c.id, m.title, m.at::timestamptz, m.dur, 'agendada', m.owner FROM (VALUES
 ('Rafael Mendes','Discovery · CloudBridge','2026-11-17 10:00-03',30,'Gabriela'),
 ('Pedro Almeida','Discovery · Lumina Health','2026-11-17 14:30-03',30,'Saul'),
 ('Camila Oliveira','Proposta · Vertex Digital','2026-11-18 11:00-03',30,'Gabriela'),
 ('Ana Ribeiro','Boas-vindas · Prisma Commerce','2026-11-19 09:00-03',60,'Saul')
) AS m(contact,title,at,dur,owner) JOIN public.contacts c ON c.name=m.contact AND c.tenant_id='00000000-0000-0000-0000-00000000d001';

INSERT INTO public.abm_accounts(tenant_id,company_id,primary_contact_id,wave,cluster,phase)
SELECT c.tenant_id, c.company_id, c.id, a.wave, a.cluster, a.phase FROM (VALUES
 ('Juliana Santos',1,'Financeiro','Em relacionamento'),
 ('Rafael Mendes',1,'Tecnologia','Reunião agendada'),
 ('Mariana Costa',1,'Tecnologia','Caixa entregue'),
 ('Lucas Martins',2,'Tecnologia','Dossiê em revisão'),
 ('Pedro Almeida',2,'Saúde','Planejamento')
) AS a(contact,wave,cluster,phase) JOIN public.contacts c ON c.name=a.contact AND c.tenant_id='00000000-0000-0000-0000-00000000d001';
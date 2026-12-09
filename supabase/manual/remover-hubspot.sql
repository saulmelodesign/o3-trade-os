-- Limpeza do HubSpot no banco do O3 Trade OS.
-- NÃO roda sozinho: execute manualmente no SQL Editor do Supabase quando decidir.
-- Apaga de forma definitiva os IDs do HubSpot e o estado da sincronização. Faça backup antes.

begin;

-- 1. IDs de registro do HubSpot
alter table public.contacts      drop column if exists hubspot_id;
alter table public.companies     drop column if exists hubspot_id;
alter table public.deals         drop column if exists hubspot_id;
alter table public.process_cases drop column if exists hubspot_id;

-- 2. Função usada só pela sincronização
drop function if exists public.merge_hubspot_sync_state(jsonb, uuid);

-- 3. Estado da sincronização e responsável importado
update public.tenants set settings = settings - 'hubspotSync' where settings ? 'hubspotSync';
update public.process_cases set "values" = "values" - 'responsavel_hubspot' where "values" ? 'responsavel_hubspot';

-- 4. Propriedades que só existiam para a importação (IDs de associação do HubSpot)
delete from public.crm_select_values v
  using public.crm_select_fields f
  where v.field_id = f.id and (f.internal_name like 'hs\_%' or f.internal_name = 'negocios_associados');
delete from public.crm_select_fields where internal_name like 'hs\_%' or internal_name = 'negocios_associados';
update public.crm_select_fields set source_label = null where source_label is not null;

commit;

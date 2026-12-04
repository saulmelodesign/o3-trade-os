-- Propriedades do CRM no modelo do HubSpot: o catálogo de campos de seleção (0025) passa a aceitar
-- todos os tipos de campo, com grupo, ordem e etapas em que o campo é exigido. Os valores continuam
-- em crm_select_values como lista de textos (um item para campos simples), então formulários públicos,
-- unificação de leads e contagem de uso seguem funcionando sem mudança.
ALTER TABLE public.crm_select_fields
  ADD COLUMN IF NOT EXISTS field_type text NOT NULL DEFAULT 'select',
  ADD COLUMN IF NOT EXISTS group_name text NOT NULL DEFAULT 'Informações adicionais',
  ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 1000,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS required_stage_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_label text,
  ADD COLUMN IF NOT EXISTS read_only boolean NOT NULL DEFAULT false;

UPDATE public.crm_select_fields SET field_type = CASE WHEN multiple THEN 'multiselect' ELSE 'select' END
 WHERE field_type = 'select' AND multiple;

DO $$ BEGIN
  ALTER TABLE public.crm_select_fields ADD CONSTRAINT crm_select_fields_type_chk CHECK (field_type IN
    ('text','textarea','number','currency','date','datetime','boolean','phone','email','url','cnpj','select','multiselect'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.crm_select_fields ADD CONSTRAINT crm_select_fields_group_chk CHECK (length(trim(group_name)) BETWEEN 1 AND 80);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.crm_select_fields ADD CONSTRAINT crm_select_fields_multiple_chk CHECK (multiple = (field_type = 'multiselect') OR field_type = 'select');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS crm_select_fields_order ON public.crm_select_fields(tenant_id, entity_type, group_name, position);

-- Os gestores criam e editam campos pelo servidor (cliente admin após checar o papel); a leitura segue a 0025.

-- ID do registro no HubSpot: chave da importação e da reimportação (atualiza em vez de duplicar).
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS hubspot_id text;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS hubspot_id text;
ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS hubspot_id text;
ALTER TABLE public.process_cases ADD COLUMN IF NOT EXISTS hubspot_id text;
CREATE UNIQUE INDEX IF NOT EXISTS contacts_hubspot_id_key ON public.contacts(tenant_id, hubspot_id) WHERE hubspot_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS companies_hubspot_id_key ON public.companies(tenant_id, hubspot_id) WHERE hubspot_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS deals_hubspot_id_key ON public.deals(tenant_id, hubspot_id) WHERE hubspot_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS process_cases_hubspot_id_key ON public.process_cases(tenant_id, hubspot_id) WHERE hubspot_id IS NOT NULL;

-- Empresa: dados cadastrais usados em busca, duplicidade e compliance.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS cnpj text,
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS state text;
DO $$ BEGIN
  ALTER TABLE public.companies ADD CONSTRAINT companies_cnpj_chk CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]{14}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.companies ADD CONSTRAINT companies_state_chk CHECK (state IS NULL OR state ~ '^[A-Z]{2}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS companies_cnpj_idx ON public.companies(tenant_id, cnpj) WHERE cnpj IS NOT NULL;
CREATE INDEX IF NOT EXISTS companies_domain_idx ON public.companies(tenant_id, lower(domain)) WHERE domain IS NOT NULL;

-- Observações direto na empresa (aba Atividades do registro da empresa).
ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS notes_company_idx ON public.notes(tenant_id, company_id) WHERE company_id IS NOT NULL;

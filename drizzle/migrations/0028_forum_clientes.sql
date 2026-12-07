-- Fórum de Clientes: inteligência dos grupos de suporte (evidências → base tratada → temas relevantes → report executivo).
-- Parâmetros (listas e matriz de criticidade) ficam em tenants.settings.forum.
-- Idempotente: já aplicada direto no banco em 07/12; rodar de novo não altera nada.

CREATE TABLE IF NOT EXISTS public.forum_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  model text,
  status text,
  setup_started_on date,
  note text,
  code_prefix text,
  chat_keys text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_partners ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_partners' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_partners FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_partners' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_partners FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_partners' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_partners FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_partners' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_partners FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_partners' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_partners AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE TABLE IF NOT EXISTS public.forum_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  partner_id uuid REFERENCES public.forum_partners(id) ON DELETE SET NULL,
  partner_name text,
  environment text,
  channel text,
  product text,
  first_report_at timestamptz,
  recurring_theme text,
  description text,
  occurrence_type text,
  category text,
  subcategory text,
  recurrence text,
  criticality smallint,
  regulatory_risk text,
  evidence_refs text,
  area text,
  theme_status text,
  first_response_at timestamptz,
  sla_text text,
  next_action text,
  last_source_update timestamptz,
  blockers text,
  synthesis text,
  root_cause text,
  solution text,
  fix_deadline text,
  normalization_confirmed text,
  human_validation text NOT NULL DEFAULT 'Pendente',
  relevant_theme text,
  validation_note text,
  ai_notes text,
  needs_review boolean NOT NULL DEFAULT false,
  origin text NOT NULL DEFAULT 'manual',
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_occurrences ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_occurrences' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_occurrences FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_occurrences' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_occurrences FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_occurrences' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_occurrences FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_occurrences' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_occurrences FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_occurrences' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_occurrences AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE TABLE IF NOT EXISTS public.forum_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL,
  occurrence_codes text[] NOT NULL DEFAULT '{}',
  sent_at timestamptz,
  author text,
  role text,
  excerpt text,
  line_ref text,
  source text,
  triage_status text,
  partner_id uuid REFERENCES public.forum_partners(id) ON DELETE SET NULL,
  message_id uuid,
  conversation_id uuid,
  origin text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_evidence ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_evidence' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_evidence FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_evidence' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_evidence FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_evidence' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_evidence FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_evidence' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_evidence FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_evidence' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_evidence AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE TABLE IF NOT EXISTS public.forum_themes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  relevance_type text,
  impact_category text,
  impact smallint,
  probability smallint,
  status text,
  owner text,
  next_step text,
  updated_on date,
  source text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_themes ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_themes' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_themes FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_themes' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_themes FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_themes' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_themes FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_themes' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_themes FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_themes' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_themes AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE TABLE IF NOT EXISTS public.forum_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  period_start date,
  period_end date,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_reports ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_reports' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_reports FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_reports' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_reports FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_reports' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_reports FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_reports' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_reports FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_reports' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_reports AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE TABLE IF NOT EXISTS public.forum_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  day date NOT NULL,
  chat_key text,
  group_name text,
  partner_id uuid REFERENCES public.forum_partners(id) ON DELETE SET NULL,
  messages integer NOT NULL DEFAULT 0,
  candidates integer NOT NULL DEFAULT 0,
  evidences integer NOT NULL DEFAULT 0,
  occurrences_new integer NOT NULL DEFAULT 0,
  occurrences_linked integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'concluido',
  error text,
  last_message_at timestamptz,
  trigger text NOT NULL DEFAULT 'agendado',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.forum_runs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_runs' AND policyname = 'members read') THEN EXECUTE 'CREATE POLICY "members read" ON public.forum_runs FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_runs' AND policyname = 'members insert') THEN EXECUTE 'CREATE POLICY "members insert" ON public.forum_runs FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_runs' AND policyname = 'members update') THEN EXECUTE 'CREATE POLICY "members update" ON public.forum_runs FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_runs' AND policyname = 'managers delete') THEN EXECUTE 'CREATE POLICY "managers delete" ON public.forum_runs FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'forum_runs' AND policyname = 'seller blocked') THEN EXECUTE 'CREATE POLICY "seller blocked" ON public.forum_runs AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id))'; END IF; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS forum_partners_name_uniq ON public.forum_partners (tenant_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS forum_occurrences_code_uniq ON public.forum_occurrences (tenant_id, code);
CREATE INDEX IF NOT EXISTS forum_occurrences_partner_idx ON public.forum_occurrences (tenant_id, partner_id, theme_status);
CREATE INDEX IF NOT EXISTS forum_occurrences_updated_idx ON public.forum_occurrences (tenant_id, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS forum_evidence_code_uniq ON public.forum_evidence (tenant_id, code);
-- índice comum (não parcial): o upsert por (tenant_id, message_id) precisa dele; NULLs continuam livres
CREATE UNIQUE INDEX IF NOT EXISTS forum_evidence_message_key ON public.forum_evidence (tenant_id, message_id);
DROP INDEX IF EXISTS public.forum_evidence_message_uniq;
CREATE INDEX IF NOT EXISTS forum_evidence_occ_idx ON public.forum_evidence USING gin (occurrence_codes);
CREATE INDEX IF NOT EXISTS forum_evidence_sent_idx ON public.forum_evidence (tenant_id, sent_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS forum_themes_name_uniq ON public.forum_themes (tenant_id, lower(name));
CREATE INDEX IF NOT EXISTS forum_reports_tenant_idx ON public.forum_reports (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS forum_runs_tenant_idx ON public.forum_runs (tenant_id, chat_key, created_at DESC);

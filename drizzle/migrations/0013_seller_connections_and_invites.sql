ALTER TABLE public.integrations
  ADD COLUMN IF NOT EXISTS is_central boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS owner_membership_id uuid REFERENCES public.memberships(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS last_qr_at timestamptz;
UPDATE public.integrations SET is_central = true WHERE owner_membership_id IS NULL;
ALTER TABLE public.integrations ADD CONSTRAINT integrations_central_no_owner CHECK (NOT (is_central AND owner_membership_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS integrations_owner_uniq ON public.integrations(owner_membership_id) WHERE owner_membership_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS integrations_instance_uniq ON public.integrations(provider, instance_id) WHERE instance_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS conversations_tenant_integration_idx ON public.conversations(tenant_id, integration_id, last_message_at DESC);

CREATE TABLE public.integration_credentials (
  integration_id uuid PRIMARY KEY REFERENCES public.integrations(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  instance_token text NOT NULL,
  client_token text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.integration_credentials TO service_role;
ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.my_membership(_tenant uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.memberships WHERE tenant_id = _tenant AND user_id = auth.uid() AND status = 'active' LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.is_seller(_tenant uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.memberships WHERE tenant_id = _tenant AND user_id = auth.uid() AND status = 'active' AND role = 'vendedor')
     AND NOT EXISTS (SELECT 1 FROM public.memberships WHERE tenant_id = _tenant AND user_id = auth.uid() AND status = 'active' AND role <> 'vendedor')
$$;
CREATE OR REPLACE FUNCTION public.can_access_integration(_tenant uuid, _integration uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_tenant_member(_tenant) AND (
    NOT public.is_seller(_tenant) OR EXISTS (
      SELECT 1 FROM public.integrations i WHERE i.id = _integration AND i.tenant_id = _tenant
        AND i.owner_membership_id IS NOT NULL AND i.owner_membership_id = public.my_membership(_tenant)))
$$;
CREATE OR REPLACE FUNCTION public.can_access_conversation(_conv uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT public.can_access_integration(c.tenant_id, c.integration_id) FROM public.conversations c WHERE c.id = _conv), false)
$$;
REVOKE EXECUTE ON FUNCTION public.my_membership(uuid), public.is_seller(uuid), public.can_access_integration(uuid, uuid), public.can_access_conversation(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.my_membership(uuid), public.is_seller(uuid), public.can_access_integration(uuid, uuid), public.can_access_conversation(uuid) TO authenticated, service_role;

-- integrations: vendedor vê só a própria; escrita só gestão
DROP POLICY IF EXISTS "tenant members read" ON public.integrations;
DROP POLICY IF EXISTS "tenant members insert" ON public.integrations;
DROP POLICY IF EXISTS "tenant members update" ON public.integrations;
CREATE POLICY "members read own scope" ON public.integrations FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id) AND (NOT public.is_seller(tenant_id) OR owner_membership_id = public.my_membership(tenant_id)));
CREATE POLICY "managers insert" ON public.integrations FOR INSERT TO authenticated WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "managers update" ON public.integrations FOR UPDATE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[])) WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));

-- conversas e mensagens por conexão
DROP POLICY IF EXISTS "tenant members read" ON public.conversations;
DROP POLICY IF EXISTS "tenant members insert" ON public.conversations;
DROP POLICY IF EXISTS "tenant members update" ON public.conversations;
CREATE POLICY "scoped read" ON public.conversations FOR SELECT TO authenticated USING (public.can_access_integration(tenant_id, integration_id));
CREATE POLICY "scoped insert" ON public.conversations FOR INSERT TO authenticated WITH CHECK (public.can_access_integration(tenant_id, integration_id));
CREATE POLICY "scoped update" ON public.conversations FOR UPDATE TO authenticated USING (public.can_access_integration(tenant_id, integration_id)) WITH CHECK (public.can_access_integration(tenant_id, integration_id));
DROP POLICY IF EXISTS "tenant members read" ON public.messages;
DROP POLICY IF EXISTS "tenant members insert" ON public.messages;
DROP POLICY IF EXISTS "tenant members update" ON public.messages;
CREATE POLICY "scoped read" ON public.messages FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id) AND public.can_access_conversation(conversation_id));
CREATE POLICY "scoped insert" ON public.messages FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id) AND public.can_access_conversation(conversation_id));
CREATE POLICY "scoped update" ON public.messages FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id) AND public.can_access_conversation(conversation_id)) WITH CHECK (public.is_tenant_member(tenant_id) AND public.can_access_conversation(conversation_id));

-- agendamentos: campos do convite
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS public_token text,
  ADD COLUMN IF NOT EXISTS token_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS owner_membership_id uuid REFERENCES public.memberships(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS meeting_url text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS appointments_public_token_uniq ON public.appointments(public_token) WHERE public_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS appointments_conversation_idx ON public.appointments(tenant_id, conversation_id);

CREATE TABLE public.appointment_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  version integer NOT NULL,
  recipient text NOT NULL CHECK (recipient IN ('cliente','vendedor')),
  channel text NOT NULL CHECK (channel IN ('whatsapp','email')),
  kind text NOT NULL CHECK (kind IN ('convite','remarcacao','cancelamento')),
  status text NOT NULL DEFAULT 'pendente',
  reason text,
  provider_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (appointment_id, version, recipient, channel, kind)
);
GRANT SELECT ON public.appointment_deliveries TO authenticated;
GRANT ALL ON public.appointment_deliveries TO service_role;
ALTER TABLE public.appointment_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scoped read" ON public.appointment_deliveries FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id) AND (NOT public.is_seller(tenant_id) OR EXISTS (
    SELECT 1 FROM public.appointments a WHERE a.id = appointment_id AND a.conversation_id IS NOT NULL AND public.can_access_conversation(a.conversation_id))));

-- restrições para o papel vendedor
CREATE POLICY "seller scope" ON public.appointments AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_seller(tenant_id) OR (conversation_id IS NOT NULL AND public.can_access_conversation(conversation_id)))
  WITH CHECK (NOT public.is_seller(tenant_id) OR (conversation_id IS NOT NULL AND public.can_access_conversation(conversation_id)));
CREATE POLICY "seller scope" ON public.contacts AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT public.is_seller(tenant_id) OR EXISTS (SELECT 1 FROM public.conversations c WHERE c.contact_id = contacts.id AND public.can_access_integration(c.tenant_id, c.integration_id)))
  WITH CHECK (NOT public.is_seller(tenant_id));
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['deals','companies','tasks','notes','activities','campaigns','campaign_recipients','sequences','enrollments','outbox','jobs','webhook_events','message_events','knowledge_sources','agent_versions','qualification_results','ai_runs','usage_ledger','abm_accounts','abm_programs','abm_shipments','abm_stakeholders','abm_touches','pages','page_versions','page_events','form_submissions','event_registrations','community_groups','community_posts','tickets','tracked_links','track_events','message_templates','contact_identities','deal_contacts','meetings','playbook_runs','playbook_suggestions','evaluation_cases','pipelines','stages','contact_delivery_addresses','email_test_sends']
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=t AND column_name='tenant_id') THEN
      EXECUTE format('CREATE POLICY "seller blocked" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id)) WITH CHECK (NOT public.is_seller(tenant_id))', t);
    END IF;
  END LOOP;
END $$;
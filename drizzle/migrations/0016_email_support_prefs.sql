CREATE TABLE public.contact_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email','whatsapp')),
  purpose text NOT NULL CHECK (purpose IN ('marketing','operacional')),
  status text NOT NULL CHECK (status IN ('opt_in','opt_out')),
  source text,
  evidence_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, contact_id, channel, purpose)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_preferences TO authenticated;
GRANT ALL ON public.contact_preferences TO service_role;
ALTER TABLE public.contact_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.contact_preferences FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members write" ON public.contact_preferences FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "members update" ON public.contact_preferences FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "managers delete" ON public.contact_preferences FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "seller blocked" ON public.contact_preferences AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));

CREATE TABLE public.company_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, contact_id)
);
CREATE UNIQUE INDEX company_contacts_one_primary ON public.company_contacts(company_id) WHERE is_primary;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_contacts TO authenticated;
GRANT ALL ON public.company_contacts TO service_role;
ALTER TABLE public.company_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.company_contacts FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members write" ON public.company_contacts FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "members update" ON public.company_contacts FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "members delete" ON public.company_contacts FOR DELETE TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "seller blocked" ON public.company_contacts AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
INSERT INTO public.company_contacts(tenant_id, company_id, contact_id, role)
SELECT c.tenant_id, c.company_id, c.id, c.role FROM public.contacts c JOIN public.companies co ON co.id = c.company_id AND co.tenant_id = c.tenant_id
ON CONFLICT DO NOTHING;

CREATE TABLE public.email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('marketing','transacional')),
  purpose text,
  current_version integer NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX email_templates_purpose_uq ON public.email_templates(tenant_id, purpose) WHERE purpose IS NOT NULL;
CREATE TABLE public.email_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  template_id uuid NOT NULL REFERENCES public.email_templates(id) ON DELETE CASCADE,
  version integer NOT NULL,
  mode text NOT NULL CHECK (mode IN ('simple','html')),
  subject text NOT NULL,
  preheader text,
  blocks jsonb,
  html text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, version)
);
CREATE TABLE public.email_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  template_id uuid REFERENCES public.email_templates(id) ON DELETE SET NULL,
  template_version integer,
  audience jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','agendada','enviando','concluida','cancelada')),
  scheduled_at timestamptz,
  confirmed_by uuid,
  confirmed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.email_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.email_campaigns(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('marketing','transacional')),
  purpose text,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('rascunho','pendente','enviando','aceito','entregue','devolvido','reclamacao','falhou','suprimido','bloqueado','cancelado')),
  reason text,
  idempotency_key text NOT NULL,
  provider_id text,
  attempts integer NOT NULL DEFAULT 0,
  run_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  subject text,
  html text,
  text_body text,
  unsubscribe_token text NOT NULL DEFAULT encode(gen_random_bytes(18), 'hex'),
  related jsonb NOT NULL DEFAULT '{}'::jsonb,
  clicked_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, idempotency_key),
  UNIQUE (unsubscribe_token)
);
CREATE INDEX email_recipients_queue ON public.email_recipients(status, run_at) WHERE status = 'pendente';
CREATE INDEX email_recipients_contact ON public.email_recipients(tenant_id, contact_id, created_at);
CREATE INDEX email_recipients_provider ON public.email_recipients(provider_id);
CREATE TABLE public.email_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  reason text NOT NULL CHECK (reason IN ('descadastro','devolucao','reclamacao','manual')),
  source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);
CREATE TABLE public.email_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider_event_id text NOT NULL UNIQUE,
  type text NOT NULL,
  provider_id text,
  email text,
  payload jsonb,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_templates, public.email_template_versions, public.email_campaigns TO authenticated;
GRANT SELECT ON public.email_recipients, public.email_suppressions, public.email_events TO authenticated;
GRANT ALL ON public.email_templates, public.email_template_versions, public.email_campaigns, public.email_recipients, public.email_suppressions, public.email_events TO service_role;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.email_templates FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "managers write" ON public.email_templates FOR ALL TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[])) WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "members read" ON public.email_template_versions FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "managers insert" ON public.email_template_versions FOR INSERT TO authenticated WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "members read" ON public.email_campaigns FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "managers write" ON public.email_campaigns FOR ALL TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[])) WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "members read" ON public.email_recipients FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members read" ON public.email_suppressions FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members read" ON public.email_events FOR SELECT TO authenticated USING (tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id));
CREATE POLICY "seller blocked" ON public.email_templates AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.email_template_versions AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.email_campaigns AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.email_recipients AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.email_suppressions AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));

CREATE TABLE public.ticket_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('whatsapp_group','conversation','email')),
  ref text NOT NULL,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ticket_id, kind, ref)
);
CREATE TABLE public.ticket_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  body text NOT NULL,
  author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ticket_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  destination text NOT NULL CHECK (destination IN ('whatsapp_group','conversation','email')),
  ref text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pendente',
  detail text,
  author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.ticket_links TO authenticated;
GRANT SELECT, INSERT ON public.ticket_notes TO authenticated;
GRANT SELECT ON public.ticket_replies TO authenticated;
GRANT ALL ON public.ticket_links, public.ticket_notes, public.ticket_replies TO service_role;
ALTER TABLE public.ticket_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.ticket_links FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members insert" ON public.ticket_links FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id) AND EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.tenant_id = ticket_links.tenant_id));
CREATE POLICY "members delete" ON public.ticket_links FOR DELETE TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members read" ON public.ticket_notes FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "members insert" ON public.ticket_notes FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id) AND author_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.tenant_id = ticket_notes.tenant_id));
CREATE POLICY "members read" ON public.ticket_replies FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "seller blocked" ON public.ticket_links AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.ticket_notes AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
CREATE POLICY "seller blocked" ON public.ticket_replies AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));

CREATE TABLE public.forecast_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
  year integer NOT NULL,
  quarter integer NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  metric text NOT NULL CHECK (metric IN ('setup','mrr')),
  amount numeric NOT NULL CHECK (amount >= 0),
  note text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX forecast_submissions_lookup ON public.forecast_submissions(tenant_id, membership_id, year, quarter, metric, created_at DESC);
GRANT SELECT, INSERT ON public.forecast_submissions TO authenticated;
GRANT ALL ON public.forecast_submissions TO service_role;
ALTER TABLE public.forecast_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read" ON public.forecast_submissions FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "own or manager insert" ON public.forecast_submissions FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]) OR EXISTS (SELECT 1 FROM public.memberships m WHERE m.id = membership_id AND m.user_id = auth.uid() AND m.tenant_id = forecast_submissions.tenant_id)));
CREATE POLICY "seller blocked" ON public.forecast_submissions AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));
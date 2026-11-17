CREATE TYPE public.tenant_role AS ENUM ('admin','gestor','vendedor','atendente');

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  is_demo boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  currency text NOT NULL DEFAULT 'BRL',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role public.tenant_role NOT NULL DEFAULT 'vendedor',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);
CREATE INDEX ON public.memberships(user_id);

CREATE OR REPLACE FUNCTION public.is_tenant_member(_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.memberships WHERE tenant_id=_tenant AND user_id=auth.uid() AND status='active')
$$;
CREATE OR REPLACE FUNCTION public.has_tenant_role(_tenant uuid, _roles public.tenant_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.memberships WHERE tenant_id=_tenant AND user_id=auth.uid() AND status='active' AND role = ANY(_roles))
$$;
REVOKE EXECUTE ON FUNCTION public.is_tenant_member(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.has_tenant_role(uuid, public.tenant_role[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_tenant_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_tenant_role(uuid, public.tenant_role[]) TO authenticated;

CREATE TABLE public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL, domain text, segment text, employees integer,
  annual_revenue numeric(14,2), currency text NOT NULL DEFAULT 'BRL', description text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX companies_tenant_name_uq ON public.companies(tenant_id, lower(name));

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_id uuid, name text NOT NULL, role text, owner_id uuid,
  source_first text, source_last text, score integer NOT NULL DEFAULT 0,
  lifecycle text NOT NULL DEFAULT 'lead', status text NOT NULL DEFAULT 'ativo',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, company_id) REFERENCES public.companies(tenant_id, id)
);
CREATE INDEX ON public.contacts(tenant_id, created_at DESC);

CREATE TABLE public.contact_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, contact_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('phone','email','whatsapp')),
  provider text, normalized_value text NOT NULL,
  verification_state text NOT NULL DEFAULT 'unverified',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  UNIQUE (tenant_id, channel, normalized_value)
);

CREATE TABLE public.contact_delivery_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, contact_id uuid NOT NULL,
  recipient text, postal_code text, street text, number text, complement text,
  district text, city text, state text, country text DEFAULT 'Brasil', instructions text,
  confirmation_status text NOT NULL DEFAULT 'draft' CHECK (confirmation_status IN ('draft','confirmed')),
  confirmed_at timestamptz, confirmed_by uuid, version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  UNIQUE (contact_id),
  CHECK (confirmation_status='draft' OR (coalesce(recipient,'')<>'' AND coalesce(postal_code,'')<>'' AND coalesce(street,'')<>'' AND coalesce(number,'')<>'' AND coalesce(district,'')<>'' AND coalesce(city,'')<>'' AND coalesce(state,'')<>'' AND coalesce(country,'')<>''))
);

CREATE TABLE public.pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL, is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE TABLE public.stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, pipeline_id uuid NOT NULL,
  slug text NOT NULL, name text NOT NULL, position integer NOT NULL,
  is_closed boolean NOT NULL DEFAULT false, is_won boolean NOT NULL DEFAULT false, is_lost boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, pipeline_id) REFERENCES public.pipelines(tenant_id, id) ON DELETE CASCADE,
  UNIQUE (pipeline_id, slug), UNIQUE (tenant_id, id)
);

CREATE TABLE public.deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  primary_contact_id uuid, company_id uuid, pipeline_id uuid NOT NULL, stage_id uuid NOT NULL,
  title text NOT NULL, amount numeric(14,2) NOT NULL DEFAULT 0, currency text NOT NULL DEFAULT 'BRL',
  owner_id uuid, owner_name text, expected_close_at date, next_step text, next_step_due_at timestamptz, summary text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, primary_contact_id) REFERENCES public.contacts(tenant_id, id),
  FOREIGN KEY (tenant_id, company_id) REFERENCES public.companies(tenant_id, id),
  FOREIGN KEY (tenant_id, pipeline_id) REFERENCES public.pipelines(tenant_id, id),
  FOREIGN KEY (tenant_id, stage_id) REFERENCES public.stages(tenant_id, id)
);
CREATE INDEX ON public.deals(tenant_id, stage_id);

CREATE TABLE public.deal_contacts (
  tenant_id uuid NOT NULL, deal_id uuid NOT NULL, contact_id uuid NOT NULL,
  buying_role text, is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (deal_id, contact_id),
  FOREIGN KEY (tenant_id, deal_id) REFERENCES public.deals(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX deal_contacts_one_primary ON public.deal_contacts(deal_id) WHERE is_primary;

CREATE TABLE public.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, deal_id uuid, kind text NOT NULL, description text NOT NULL,
  actor_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, deal_id) REFERENCES public.deals(tenant_id, id) ON DELETE CASCADE
);
CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, deal_id uuid, body text NOT NULL, author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, deal_id) REFERENCES public.deals(tenant_id, id) ON DELETE CASCADE
);
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, deal_id uuid, title text NOT NULL, due_at timestamptz,
  done boolean NOT NULL DEFAULT false, assignee_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, deal_id) REFERENCES public.deals(tenant_id, id) ON DELETE CASCADE
);
CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, deal_id uuid, title text NOT NULL, starts_at timestamptz NOT NULL,
  duration_min integer NOT NULL DEFAULT 30,
  status text NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada','confirmada','realizada','cancelada','no_show')),
  owner_name text, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, deal_id) REFERENCES public.deals(tenant_id, id) ON DELETE SET NULL (deal_id)
);
CREATE TABLE public.abm_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  company_id uuid, primary_contact_id uuid, wave integer, cluster text, phase text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, company_id) REFERENCES public.companies(tenant_id, id),
  FOREIGN KEY (tenant_id, primary_contact_id) REFERENCES public.contacts(tenant_id, id)
);

-- grants + RLS
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['companies','contacts','contact_identities','contact_delivery_addresses','pipelines','stages','deals','deal_contacts','activities','notes','tasks','meetings','abm_accounts'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "tenant members read" ON public.%I FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant members insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant members update" ON public.%I FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant managers delete" ON public.%I FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))', t);
  END LOOP;
END $$;

GRANT SELECT, UPDATE ON public.tenants TO authenticated;
GRANT ALL ON public.tenants TO service_role;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read tenant" ON public.tenants FOR SELECT TO authenticated USING (public.is_tenant_member(id));
CREATE POLICY "admins update tenant" ON public.tenants FOR UPDATE TO authenticated USING (public.has_tenant_role(id, ARRAY['admin']::public.tenant_role[]));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.memberships TO authenticated;
GRANT ALL ON public.memberships TO service_role;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read memberships" ON public.memberships FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "admins manage memberships" ON public.memberships FOR ALL TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin']::public.tenant_role[])) WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin']::public.tenant_role[]));

-- seed tenants + pipelines
INSERT INTO public.tenants(id,name,slug,is_demo) VALUES
 ('00000000-0000-0000-0000-00000000a001','Azify','azify',false),
 ('00000000-0000-0000-0000-00000000d001','Demo (dados fictícios)','demo',true);
INSERT INTO public.memberships(tenant_id,user_id,role)
SELECT t.id, u.id, 'admin' FROM auth.users u CROSS JOIN public.tenants t WHERE lower(u.email)='saul.melo@azify.com'
ON CONFLICT DO NOTHING;

INSERT INTO public.pipelines(id,tenant_id,name,is_default) VALUES
 ('00000000-0000-0000-0000-0000000aa001','00000000-0000-0000-0000-00000000a001','Comercial',true),
 ('00000000-0000-0000-0000-0000000dd001','00000000-0000-0000-0000-00000000d001','Comercial',true);
INSERT INTO public.stages(tenant_id,pipeline_id,slug,name,position,is_closed,is_won,is_lost)
SELECT p.tenant_id, p.id, s.slug, s.name, s.pos, s.c, s.w, s.l FROM public.pipelines p CROSS JOIN (VALUES
 ('qualificacao','Qualificação',1,false,false,false),
 ('reuniao_agendada','Reunião agendada',2,false,false,false),
 ('reuniao_realizada','Reunião realizada',3,false,false,false),
 ('proposta','Proposta',4,false,false,false),
 ('negociacao','Negociação',5,false,false,false),
 ('ganho','Ganho',6,true,true,false),
 ('perdido','Perdido',7,true,false,true)) AS s(slug,name,pos,c,w,l);
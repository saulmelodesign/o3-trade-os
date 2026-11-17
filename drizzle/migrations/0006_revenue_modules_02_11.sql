ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS opted_out_at timestamptz;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS ai_budget_monthly numeric NOT NULL DEFAULT 50;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS renewal_at date;

CREATE TABLE public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'zapi', mode text NOT NULL DEFAULT 'demo' CHECK (mode IN ('demo','real')),
  instance_id text, status text NOT NULL DEFAULT 'desconectado', paused boolean NOT NULL DEFAULT false,
  webhook_secret text NOT NULL DEFAULT encode(gen_random_bytes(24),'hex'), human_on_device boolean NOT NULL DEFAULT true,
  last_error text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, id)
);
CREATE UNIQUE INDEX integrations_secret_idx ON public.integrations(webhook_secret);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  integration_id uuid, contact_id uuid, chat_key text NOT NULL, is_group boolean NOT NULL DEFAULT false, title text,
  queue text NOT NULL DEFAULT 'comercial', owner_name text, handling text NOT NULL DEFAULT 'humano' CHECK (handling IN ('ia','humano','espera')),
  status text NOT NULL DEFAULT 'aberta', last_message_at timestamptz, last_preview text, unread integer NOT NULL DEFAULT 0,
  ai_generation_token uuid, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, integration_id, chat_key), UNIQUE (tenant_id, id)
);
CREATE INDEX ON public.conversations(tenant_id, last_message_at DESC);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL, integration_id uuid, provider_message_id text,
  from_me boolean NOT NULL DEFAULT false, internal_note boolean NOT NULL DEFAULT false, sent_by text,
  sender_phone text, sender_lid text, sender_name text, body text, attachment_path text,
  status text NOT NULL DEFAULT 'received', status_rank integer NOT NULL DEFAULT 0, edited_at timestamptz, original_body text,
  sent_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, conversation_id) REFERENCES public.conversations(tenant_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX messages_provider_uniq ON public.messages(tenant_id, integration_id, provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX ON public.messages(tenant_id, conversation_id, sent_at);

CREATE TABLE public.message_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  integration_id uuid, provider_message_id text, event_key text NOT NULL, kind text NOT NULL, status text, payload jsonb,
  occurred_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, event_key)
);
CREATE TABLE public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  integration_id uuid, dedupe_key text NOT NULL, payload jsonb NOT NULL, processed_at timestamptz, error text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, dedupe_key)
);
CREATE TABLE public.outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  action_key text NOT NULL, kind text NOT NULL, target text NOT NULL, conversation_id uuid, payload jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviando','enviado','falhou','incerto','suprimido','cancelado')),
  attempts integer NOT NULL DEFAULT 0, run_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz,
  provider_id text, error text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, action_key)
);
CREATE INDEX ON public.outbox(status, run_at);
CREATE TABLE public.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL, exec_key text NOT NULL, payload jsonb NOT NULL DEFAULT '{}', run_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pendente', attempts integer NOT NULL DEFAULT 0, lease_until timestamptz, error text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, exec_key)
);
CREATE INDEX ON public.jobs(status, run_at);

CREATE TABLE public.agent_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  version integer NOT NULL, config jsonb NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'rascunho',
  auto_enabled boolean NOT NULL DEFAULT false, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, version)
);
CREATE TABLE public.knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL, kind text NOT NULL DEFAULT 'texto', content text NOT NULL, version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovado','revogado')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.qualification_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, conversation_id uuid, profile_pts integer NOT NULL DEFAULT 0, problem_pts integer NOT NULL DEFAULT 0,
  timeline_pts integer NOT NULL DEFAULT 0, authority_pts integer NOT NULL DEFAULT 0, total integer NOT NULL DEFAULT 0,
  facts jsonb NOT NULL DEFAULT '[]', missing jsonb NOT NULL DEFAULT '[]', disc text, meeting_eligible boolean NOT NULL DEFAULT false,
  agent_version integer, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL, model text, agent_version integer, tokens_in integer, tokens_out integer, latency_ms integer,
  cost_estimate numeric NOT NULL DEFAULT 0, sources jsonb, result text, output jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.evaluation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category text NOT NULL, input text NOT NULL, expected text NOT NULL, approved boolean NOT NULL DEFAULT false,
  last_output jsonb, last_pass boolean, last_run_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid, deal_id uuid, title text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'solicitado' CHECK (status IN ('solicitado','reserva','confirmado','falhou','cancelado','remarcado','realizado','no_show')),
  hold_until timestamptz, external_event_id text, calendar_mode text NOT NULL DEFAULT 'interno', replaced_by uuid,
  attendance text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX appointments_slot_uniq ON public.appointments(tenant_id, starts_at) WHERE status IN ('reserva','confirmado','solicitado');
CREATE TABLE public.sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL, trigger text NOT NULL, version integer NOT NULL DEFAULT 1, active boolean NOT NULL DEFAULT true,
  steps jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sequence_id uuid NOT NULL, contact_id uuid NOT NULL, appointment_id uuid, status text NOT NULL DEFAULT 'ativo',
  step_index integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.playbook_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  dedupe_key text NOT NULL, title text NOT NULL, theme text, scope text NOT NULL DEFAULT 'faq', evidence jsonb NOT NULL DEFAULT '[]',
  reason text, guidance text NOT NULL, triggers text, version integer NOT NULL DEFAULT 1, parent_id uuid,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovada','rejeitada','substituida','revogada')),
  snapshot jsonb, approved_by uuid, approved_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, dedupe_key)
);
CREATE TABLE public.playbook_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  range_start timestamptz, range_end timestamptz, messages_analyzed integer NOT NULL DEFAULT 0, suggestions integer NOT NULL DEFAULT 0,
  cost_estimate numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'ok', error text, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL, target_type text NOT NULL DEFAULT 'contato' CHECK (target_type IN ('contato','grupo')),
  template text NOT NULL DEFAULT '', content_version integer NOT NULL DEFAULT 1, rules jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','agendada','em_execucao','pausada','concluida','cancelada')),
  scheduled_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE, contact_id uuid, chat_key text NOT NULL, label text,
  status text NOT NULL DEFAULT 'pendente', reason text, outbox_key text, updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, chat_key)
);

CREATE TABLE public.abm_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL, cluster text, target_total integer NOT NULL DEFAULT 25, kit_cost numeric NOT NULL DEFAULT 0,
  presenter text, owners jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.abm_accounts ADD COLUMN IF NOT EXISTS program_id uuid;
ALTER TABLE public.abm_accounts ADD COLUMN IF NOT EXISTS dossier jsonb NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX IF NOT EXISTS abm_accounts_prog_contact ON public.abm_accounts(tenant_id, program_id, primary_contact_id) WHERE program_id IS NOT NULL;
CREATE TABLE public.abm_stakeholders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.abm_accounts(id) ON DELETE CASCADE, contact_id uuid NOT NULL,
  power_role text NOT NULL DEFAULT 'influenciador' CHECK (power_role IN ('decisor','influenciador')), UNIQUE (account_id, contact_id)
);
CREATE TABLE public.abm_touches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.abm_accounts(id) ON DELETE CASCADE, position integer NOT NULL, name text NOT NULL,
  channel text NOT NULL, status text NOT NULL DEFAULT 'pendente', done_at timestamptz, UNIQUE (account_id, position)
);
CREATE TABLE public.abm_shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.abm_accounts(id) ON DELETE CASCADE, contact_id uuid NOT NULL,
  address_snapshot jsonb NOT NULL, address_version integer, gift text NOT NULL, cost numeric NOT NULL DEFAULT 0, responsible text,
  tracking text, status text NOT NULL DEFAULT 'preparando', shipped_at timestamptz, delivered_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.tracked_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12),'hex'), destination text NOT NULL, account_id uuid, page_id uuid,
  utm jsonb NOT NULL DEFAULT '{}', revoked boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.track_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL, link_id uuid, page_id uuid, account_id uuid, visitor text, is_bot boolean NOT NULL DEFAULT false,
  meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'landing' CHECK (kind IN ('landing','bio','evento')), slug text NOT NULL UNIQUE, title text NOT NULL,
  draft jsonb NOT NULL DEFAULT '{"blocks":[]}', published_version integer, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  page_id uuid NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE, version integer NOT NULL, content jsonb NOT NULL,
  published_by uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (page_id, version)
);
CREATE TABLE public.page_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  page_id uuid NOT NULL UNIQUE REFERENCES public.pages(id) ON DELETE CASCADE, starts_at timestamptz NOT NULL, timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  location text, capacity integer NOT NULL DEFAULT 50, requires_approval boolean NOT NULL DEFAULT false
);
CREATE TABLE public.form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  page_id uuid NOT NULL, idempotency_key text NOT NULL, contact_id uuid, data jsonb NOT NULL, source jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, idempotency_key)
);
CREATE TABLE public.event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  page_id uuid NOT NULL, contact_id uuid NOT NULL, status text NOT NULL DEFAULT 'submetida'
  CHECK (status IN ('submetida','pendente','confirmada','espera','cancelada','compareceu')),
  checkin_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12),'hex'), checked_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (page_id, contact_id)
);

CREATE TABLE public.community_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  chat_key text NOT NULL, name text NOT NULL, monitored boolean NOT NULL DEFAULT true, tags text[] NOT NULL DEFAULT '{}',
  owner_name text, summary text, summary_at timestamptz, insights jsonb, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (tenant_id, chat_key)
);
CREATE TABLE public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE, body text NOT NULL,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','aprovado','agendado','enviado','falhou','cancelado')),
  scheduled_at timestamptz, approved_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL, conversation_id uuid, deal_id uuid, subject text NOT NULL,
  priority text NOT NULL DEFAULT 'media' CHECK (priority IN ('baixa','media','alta','urgente')), owner_name text,
  status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','em_andamento','aguardando','resolvido','reaberto')),
  sla_due_at timestamptz, first_response_at timestamptz, resolved_at timestamptz, resolution text, reopen_count integer NOT NULL DEFAULT 0,
  csat integer, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.usage_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  operation text NOT NULL, model text, tokens_in integer, tokens_out integer, reserved numeric NOT NULL DEFAULT 0, actual numeric,
  status text NOT NULL DEFAULT 'reservado', duration_ms integer, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.usage_ledger(tenant_id, created_at);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['integrations','conversations','messages','message_events','webhook_events','outbox','jobs','agent_versions','knowledge_sources','qualification_results','ai_runs','evaluation_cases','appointments','sequences','enrollments','playbook_suggestions','playbook_runs','campaigns','campaign_recipients','abm_programs','abm_stakeholders','abm_touches','abm_shipments','tracked_links','track_events','pages','page_versions','page_events','form_submissions','event_registrations','community_groups','community_posts','tickets','usage_ledger'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "tenant members read" ON public.%I FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant members insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant members update" ON public.%I FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id))', t);
    EXECUTE format('CREATE POLICY "tenant managers delete" ON public.%I FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY[''admin'',''gestor'']::public.tenant_role[]))', t);
  END LOOP;
END $$;

-- versões publicadas e remessas são imutáveis
CREATE OR REPLACE FUNCTION public.forbid_update() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Registro imutável'; END $$;
CREATE TRIGGER page_versions_immutable BEFORE UPDATE ON public.page_versions FOR EACH ROW EXECUTE FUNCTION public.forbid_update();
CREATE OR REPLACE FUNCTION public.shipment_snapshot_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN IF NEW.address_snapshot IS DISTINCT FROM OLD.address_snapshot THEN RAISE EXCEPTION 'Endereço da remessa é histórico e não pode mudar'; END IF; RETURN NEW; END $$;
CREATE TRIGGER abm_shipments_snapshot BEFORE UPDATE ON public.abm_shipments FOR EACH ROW EXECUTE FUNCTION public.shipment_snapshot_immutable();

-- status de mensagem nunca regride
CREATE OR REPLACE FUNCTION public.messages_no_status_regress() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN IF NEW.status_rank < OLD.status_rank THEN NEW.status := OLD.status; NEW.status_rank := OLD.status_rank; END IF; RETURN NEW; END $$;
CREATE TRIGGER messages_status_guard BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.messages_no_status_regress();

-- claim atômico do outbox/jobs com lease (vários workers não pegam o mesmo item)
CREATE OR REPLACE FUNCTION public.claim_outbox(_limit integer) RETURNS SETOF public.outbox LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.outbox o SET status='enviando', lease_until=now()+interval '2 minutes', attempts=o.attempts+1, updated_at=now()
  WHERE o.id IN (SELECT id FROM public.outbox WHERE status='pendente' AND run_at<=now() ORDER BY run_at LIMIT _limit FOR UPDATE SKIP LOCKED)
  RETURNING o.*;
$$;
CREATE OR REPLACE FUNCTION public.claim_jobs(_limit integer) RETURNS SETOF public.jobs LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.jobs j SET status='executando', lease_until=now()+interval '2 minutes', attempts=j.attempts+1
  WHERE j.id IN (SELECT id FROM public.jobs WHERE (status='pendente' OR (status='executando' AND lease_until<now())) AND run_at<=now() ORDER BY run_at LIMIT _limit FOR UPDATE SKIP LOCKED)
  RETURNING j.*;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_outbox(integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_jobs(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_outbox(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_jobs(integer) TO service_role;

-- inscrição em evento sem sobrelotação (trava a linha do evento)
CREATE OR REPLACE FUNCTION public.register_for_event(_page uuid, _contact uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ev public.page_events; taken integer; st text; existing text;
BEGIN
  SELECT * INTO ev FROM public.page_events WHERE page_id=_page FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Evento não encontrado'; END IF;
  SELECT status INTO existing FROM public.event_registrations WHERE page_id=_page AND contact_id=_contact;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  SELECT count(*) INTO taken FROM public.event_registrations WHERE page_id=_page AND status IN ('confirmada','pendente','submetida','compareceu');
  IF taken >= ev.capacity THEN st := 'espera'; ELSIF ev.requires_approval THEN st := 'pendente'; ELSE st := 'confirmada'; END IF;
  INSERT INTO public.event_registrations(tenant_id,page_id,contact_id,status) VALUES (ev.tenant_id,_page,_contact,st);
  RETURN st;
END $$;
REVOKE EXECUTE ON FUNCTION public.register_for_event(uuid,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_for_event(uuid,uuid) TO service_role;
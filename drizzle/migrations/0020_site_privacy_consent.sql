ALTER TABLE public.contact_preferences ADD COLUMN IF NOT EXISTS legal_basis text;
CREATE TABLE public.contact_privacy_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 contact_id uuid NOT NULL,
 submission_key text NOT NULL,
 legal_basis text,
 marketing_opt_in boolean,
 displayed_text text NOT NULL DEFAULT '',
 privacy_text text NOT NULL DEFAULT '',
 policy_url text NOT NULL DEFAULT '',
 cookie_consent text NOT NULL DEFAULT 'pending',
 occurred_at timestamptz NOT NULL DEFAULT now(),
 page_url text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (tenant_id, submission_key),
 FOREIGN KEY (tenant_id, contact_id) REFERENCES public.contacts(tenant_id, id)
);
GRANT SELECT ON public.contact_privacy_events TO authenticated;
GRANT ALL ON public.contact_privacy_events TO service_role;
ALTER TABLE public.contact_privacy_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant privacy history read" ON public.contact_privacy_events FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id) AND NOT public.is_seller(tenant_id));
CREATE INDEX contact_privacy_events_contact ON public.contact_privacy_events(tenant_id, contact_id, occurred_at DESC);
CREATE OR REPLACE FUNCTION public.get_site_privacy(_key text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('companyName',left(name,120),'cookie_banner',coalesce(settings->'cookie_banner','{}'::jsonb),'data_protection',coalesce(settings->'data_protection','{}'::jsonb)) FROM public.tenants WHERE site_form_key=_key AND _key ~ '^[0-9a-f]{32}$' LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_site_privacy(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_site_privacy(text) TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.save_site_privacy(_tenant uuid, _config jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_tenant_role(_tenant, ARRAY['admin','gestor']::public.tenant_role[]) THEN RAISE EXCEPTION 'Somente admin ou gestor pode editar a privacidade'; END IF;
 IF jsonb_typeof(_config->'cookie_banner') <> 'object' OR jsonb_typeof(_config->'data_protection') <> 'object' OR length(_config::text)>6000 THEN RAISE EXCEPTION 'Configuração inválida'; END IF;
 UPDATE public.tenants SET settings=coalesce(settings,'{}'::jsonb)||jsonb_build_object('cookie_banner',_config->'cookie_banner','data_protection',_config->'data_protection') WHERE id=_tenant;
END;
$$;
REVOKE ALL ON FUNCTION public.save_site_privacy(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_site_privacy(uuid,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.apply_conversion_privacy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _status text;
BEGIN
 PERFORM 1 FROM public.contacts WHERE id=NEW.contact_id AND tenant_id=NEW.tenant_id FOR UPDATE;
 IF NEW.legal_basis IS NULL THEN RETURN NEW; END IF;
 IF NEW.legal_basis NOT IN ('consent','legitimate_interest') OR NEW.cookie_consent NOT IN ('accepted','rejected','pending','disabled') THEN RAISE EXCEPTION 'Evidência inválida'; END IF;
 _status := CASE WHEN NEW.legal_basis='legitimate_interest' THEN 'legitimate_interest' WHEN NEW.marketing_opt_in IS TRUE THEN 'opt_in' ELSE 'opt_out' END;
 INSERT INTO public.contact_preferences(tenant_id,contact_id,channel,purpose,status,source,evidence_at,updated_at,legal_basis)
 VALUES(NEW.tenant_id,NEW.contact_id,'email','marketing',_status,left(NEW.page_url,200),NEW.occurred_at,now(),NEW.legal_basis)
 ON CONFLICT(tenant_id,contact_id,channel,purpose) DO UPDATE SET status=EXCLUDED.status,source=EXCLUDED.source,evidence_at=EXCLUDED.evidence_at,updated_at=now(),legal_basis=EXCLUDED.legal_basis
 WHERE contact_preferences.status <> 'opt_out' AND (contact_preferences.evidence_at IS NULL OR contact_preferences.evidence_at <= EXCLUDED.evidence_at);
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_conversion_privacy() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER conversion_privacy_preference AFTER INSERT ON public.contact_privacy_events FOR EACH ROW EXECUTE FUNCTION public.apply_conversion_privacy();
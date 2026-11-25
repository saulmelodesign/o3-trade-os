CREATE OR REPLACE FUNCTION public.apply_conversion_privacy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _status text;
BEGIN
 PERFORM 1 FROM public.contacts WHERE id=NEW.contact_id AND tenant_id=NEW.tenant_id FOR UPDATE;
 IF NEW.legal_basis IS NULL THEN RETURN NEW; END IF;
 IF NEW.legal_basis NOT IN ('consent','legitimate_interest') OR NEW.cookie_consent NOT IN ('accepted','rejected','pending','disabled') THEN RAISE EXCEPTION 'Evidência inválida'; END IF;
 _status := CASE WHEN NEW.legal_basis='legitimate_interest' OR NEW.marketing_opt_in IS TRUE THEN 'opt_in' ELSE 'opt_out' END;
 INSERT INTO public.contact_preferences(tenant_id,contact_id,channel,purpose,status,source,evidence_at,updated_at,legal_basis)
 VALUES(NEW.tenant_id,NEW.contact_id,'email','marketing',_status,left(NEW.page_url,200),NEW.occurred_at,now(),NEW.legal_basis)
 ON CONFLICT(tenant_id,contact_id,channel,purpose) DO UPDATE SET status=EXCLUDED.status,source=EXCLUDED.source,evidence_at=EXCLUDED.evidence_at,updated_at=now(),legal_basis=EXCLUDED.legal_basis
 WHERE contact_preferences.status <> 'opt_out' AND (contact_preferences.evidence_at IS NULL OR contact_preferences.evidence_at <= EXCLUDED.evidence_at);
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_conversion_privacy() FROM PUBLIC,anon,authenticated;
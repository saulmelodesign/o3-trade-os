-- 1) Não marcar o aceite de e-mail NÃO é descadastro. Antes, um formulário sem a caixa marcada gravava opt_out
--    e bloqueava para sempre um aceite futuro. Agora só aceite (ou legítimo interesse) grava preferência;
--    opt_out continua vindo só do descadastro/recusa explícita, e nunca é sobrescrito.
CREATE OR REPLACE FUNCTION public.apply_conversion_privacy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM public.contacts WHERE id=NEW.contact_id AND tenant_id=NEW.tenant_id FOR UPDATE;
 IF NEW.legal_basis IS NULL THEN RETURN NEW; END IF;
 IF NEW.legal_basis NOT IN ('consent','legitimate_interest') OR NEW.cookie_consent NOT IN ('accepted','rejected','pending','disabled') THEN RAISE EXCEPTION 'Evidência inválida'; END IF;
 IF NEW.legal_basis='consent' AND NEW.marketing_opt_in IS NOT TRUE THEN RETURN NEW; END IF;
 INSERT INTO public.contact_preferences(tenant_id,contact_id,channel,purpose,status,source,evidence_at,updated_at,legal_basis)
 VALUES(NEW.tenant_id,NEW.contact_id,'email','marketing','opt_in',left(NEW.page_url,200),NEW.occurred_at,now(),NEW.legal_basis)
 ON CONFLICT(tenant_id,contact_id,channel,purpose) DO UPDATE SET status=EXCLUDED.status,source=EXCLUDED.source,evidence_at=EXCLUDED.evidence_at,updated_at=now(),legal_basis=EXCLUDED.legal_basis
 WHERE contact_preferences.status <> 'opt_out' AND (contact_preferences.evidence_at IS NULL OR contact_preferences.evidence_at <= EXCLUDED.evidence_at);
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_conversion_privacy() FROM PUBLIC,anon,authenticated;

-- Remove os opt_out criados pela regra antiga (caixa desmarcada), sem tocar em descadastros reais:
-- só linhas cuja evidência é exatamente um evento de formulário sem aceite e sem supressão do e-mail.
DELETE FROM public.contact_preferences p
WHERE p.channel='email' AND p.purpose='marketing' AND p.status='opt_out' AND p.legal_basis='consent'
  AND EXISTS (SELECT 1 FROM public.contact_privacy_events e WHERE e.tenant_id=p.tenant_id AND e.contact_id=p.contact_id
              AND e.legal_basis='consent' AND e.marketing_opt_in IS NOT TRUE AND e.occurred_at=p.evidence_at AND left(e.page_url,200)=coalesce(p.source,''));

-- 2) Métricas por campanha: primeira abertura e descadastro vindo daquele e-mail.
ALTER TABLE public.email_recipients ADD COLUMN IF NOT EXISTS opened_at timestamptz;
ALTER TABLE public.email_recipients ADD COLUMN IF NOT EXISTS unsubscribed_at timestamptz;
CREATE INDEX IF NOT EXISTS email_recipients_campaign ON public.email_recipients(tenant_id, campaign_id) WHERE campaign_id IS NOT NULL;

-- 3) Botões enviados junto com a mensagem (para aparecerem no histórico da conversa).
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS buttons jsonb;

-- 4) Logos da marca: bucket público (clientes de e-mail precisam de URL aberta); upload só pelo servidor.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('brand-assets','brand-assets',true,500000,ARRAY['image/png','image/jpeg'])
ON CONFLICT (id) DO NOTHING;

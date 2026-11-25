BEGIN;
ALTER TABLE public.contacts ADD COLUMN archived_at timestamptz;
CREATE INDEX contacts_active_listing ON public.contacts(tenant_id,created_at DESC,id) WHERE archived_at IS NULL;
CREATE TABLE public.access_email_requests(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,email_hash text NOT NULL,ip_hash text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON public.access_email_requests(email_hash,created_at DESC);
CREATE INDEX ON public.access_email_requests(ip_hash,created_at DESC);
ALTER TABLE public.access_email_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.access_email_requests FROM anon,authenticated;
GRANT ALL ON public.access_email_requests TO service_role;
GRANT USAGE ON SEQUENCE public.access_email_requests_id_seq TO service_role;
CREATE FUNCTION public.reserve_access_email(_email text,_ip text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(_email,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(_ip,1));
 IF (SELECT count(*) FROM access_email_requests WHERE email_hash=_email AND created_at>now()-interval '15 minutes')>=3 OR (SELECT count(*) FROM access_email_requests WHERE ip_hash=_ip AND created_at>now()-interval '1 day')>=20 THEN RETURN false;END IF;
 INSERT INTO access_email_requests(email_hash,ip_hash) VALUES(_email,_ip);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reserve_access_email(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_access_email(text,text) TO service_role;
-- Backfill identities of existing members; no credentials are copied.
INSERT INTO public.profiles(id,email,display_name)
SELECT u.id,u.email,coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',split_part(u.email,'@',1))
FROM auth.users u WHERE EXISTS(SELECT 1 FROM public.memberships m WHERE m.user_id=u.id)
ON CONFLICT(id) DO UPDATE SET email=excluded.email,display_name=coalesce(profiles.display_name,excluded.display_name);
UPDATE public.deals SET setup_amount=35000,mrr_amount=15000,amount=15000
WHERE tenant_id='00000000-0000-0000-0000-00000000a001' AND id='d01e42ef-46d6-4a47-85eb-0fc933237625';
COMMIT;

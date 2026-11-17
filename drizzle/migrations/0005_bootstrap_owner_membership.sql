CREATE OR REPLACE FUNCTION public.bootstrap_owner_membership()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'saul.melo@azify.com' THEN
    INSERT INTO public.memberships(tenant_id, user_id, role)
    SELECT id, NEW.id, 'admin' FROM public.tenants WHERE slug IN ('azify','demo')
    ON CONFLICT (tenant_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.bootstrap_owner_membership() FROM anon, authenticated, public;
DROP TRIGGER IF EXISTS on_auth_user_bootstrap_membership ON auth.users;
CREATE TRIGGER on_auth_user_bootstrap_membership AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.bootstrap_owner_membership();
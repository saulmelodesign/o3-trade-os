
-- Backfill roles into admin_master/analista
INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT user_id, 'admin_master'::public.user_role
FROM public.user_roles
WHERE role IN ('admin','gestor')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT DISTINCT user_id, 'analista'::public.user_role
FROM public.user_roles
WHERE role IN ('sdr','vendedor','marketing','cliente')
  AND user_id NOT IN (
    SELECT user_id FROM public.user_roles WHERE role IN ('admin','gestor','admin_master')
  )
ON CONFLICT (user_id, role) DO NOTHING;

-- Remove legacy role rows
DELETE FROM public.user_roles
WHERE role IN ('admin','gestor','sdr','vendedor','marketing','cliente');

-- Update handle_new_user to use the consolidated roles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _role public.user_role;
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  IF lower(NEW.email) = 'saul.melo@azify.com' THEN
    _role := 'admin_master'::public.user_role;
  ELSE
    _role := 'analista'::public.user_role;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END $function$;

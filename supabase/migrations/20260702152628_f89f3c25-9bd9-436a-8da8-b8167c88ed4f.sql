
-- Restrict SELECT policies to admin/analista roles (server code uses service role and bypasses RLS)
DROP POLICY IF EXISTS "gcom_members read auth" ON public.gcom_members;
CREATE POLICY "gcom_members read admin" ON public.gcom_members FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'analista'));

DROP POLICY IF EXISTS "cm read auth" ON public.community_members;
CREATE POLICY "cm read admin" ON public.community_members FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'analista'));

DROP POLICY IF EXISTS "settings read auth" ON public.gcom_app_settings;
CREATE POLICY "settings read admin" ON public.gcom_app_settings FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "whatsapp_broadcasts read auth" ON public.whatsapp_broadcasts;
CREATE POLICY "whatsapp_broadcasts read gestor" ON public.whatsapp_broadcasts FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'gestor'));

-- Add UPDATE policy on message-attachments storage bucket (admin only)
DROP POLICY IF EXISTS "message-attachments update admin" ON storage.objects;
CREATE POLICY "message-attachments update admin" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'message-attachments' AND (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin')))
WITH CHECK (bucket_id = 'message-attachments' AND (public.has_role(auth.uid(), 'admin_master') OR public.has_role(auth.uid(), 'admin')));

-- Lock down SECURITY DEFINER functions from being directly executable by clients
REVOKE ALL ON FUNCTION public.has_role(uuid, public.user_role) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.user_role) TO service_role;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "podcast_episodes read auth" ON public.podcast_episodes;
DROP POLICY IF EXISTS "seasonal_dates readable to all" ON public.seasonal_dates;
DROP POLICY IF EXISTS "Authenticated users can read contact identity" ON public.whatsapp_contact_identity;
DROP POLICY IF EXISTS "Authenticated users can update contact identity" ON public.whatsapp_contact_identity;
DROP POLICY IF EXISTS "Authenticated users can insert contact identity" ON public.whatsapp_contact_identity;
DROP POLICY IF EXISTS "auth read playbook state" ON public.group_playbook_state;
DROP POLICY IF EXISTS "auth read groups" ON public.whatsapp_groups;
DROP POLICY IF EXISTS "Authenticated can read button events" ON public.whatsapp_button_events;
DROP POLICY IF EXISTS "Authenticated can read workspace settings" ON public.workspace_settings;
DROP POLICY IF EXISTS "community_welcome read auth" ON public.community_welcome;
DROP POLICY IF EXISTS "auth read playbook items" ON public.group_playbook_items;
DROP POLICY IF EXISTS "playbook read auth" ON public.ai_playbook;

CREATE POLICY "podcast_episodes read managers" ON public.podcast_episodes FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "seasonal_dates read managers" ON public.seasonal_dates FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "contact identity read managers" ON public.whatsapp_contact_identity FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "playbook state read managers" ON public.group_playbook_state FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "groups read managers" ON public.whatsapp_groups FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "button events read managers" ON public.whatsapp_button_events FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "workspace settings read managers" ON public.workspace_settings FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "community_welcome read managers" ON public.community_welcome FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "playbook items read managers" ON public.group_playbook_items FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));
CREATE POLICY "playbook read managers" ON public.ai_playbook FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'gestor'::user_role) OR private.has_role(auth.uid(), 'admin_master'::user_role));

CREATE TABLE IF NOT EXISTS public.communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.communities TO authenticated;
GRANT ALL ON public.communities TO service_role;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "communities admin full" ON public.communities FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));
CREATE POLICY "communities analista read" ON public.communities FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'analista'::public.user_role));

CREATE TABLE IF NOT EXISTS public.gcom_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  phone text NOT NULL UNIQUE,
  profile_picture_url text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gcom_members TO authenticated;
GRANT ALL ON public.gcom_members TO service_role;
ALTER TABLE public.gcom_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gcom_members read auth" ON public.gcom_members FOR SELECT TO authenticated USING (true);
CREATE POLICY "gcom_members admin write" ON public.gcom_members FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

CREATE TABLE IF NOT EXISTS public.community_members (
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.gcom_members(id) ON DELETE CASCADE,
  tags text[] NOT NULL DEFAULT '{}',
  last_interaction_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, member_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_members TO authenticated;
GRANT ALL ON public.community_members TO service_role;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cm read auth" ON public.community_members FOR SELECT TO authenticated USING (true);
CREATE POLICY "cm admin write" ON public.community_members FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));
CREATE POLICY "cm analista update tags" ON public.community_members FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'analista'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'analista'::public.user_role));

CREATE TABLE IF NOT EXISTS public.gcom_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid REFERENCES public.gcom_members(id) ON DELETE SET NULL,
  phone text NOT NULL UNIQUE,
  zapi_chat_id text,
  status text NOT NULL DEFAULT 'novo',
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gcom_conv_last_msg ON public.gcom_conversations(last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_gcom_conv_status ON public.gcom_conversations(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gcom_conversations TO authenticated;
GRANT ALL ON public.gcom_conversations TO service_role;
ALTER TABLE public.gcom_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "conv admin only" ON public.gcom_conversations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

CREATE TABLE IF NOT EXISTS public.gcom_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.gcom_conversations(id) ON DELETE CASCADE,
  sender_type text NOT NULL,
  sender_name text,
  phone text,
  message_body text,
  message_type text NOT NULL DEFAULT 'text',
  zapi_message_id text UNIQUE,
  direction text NOT NULL,
  delivery_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gcom_msg_conv_created ON public.gcom_messages(conversation_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gcom_messages TO authenticated;
GRANT ALL ON public.gcom_messages TO service_role;
ALTER TABLE public.gcom_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "msg admin only" ON public.gcom_messages FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

CREATE TABLE IF NOT EXISTS public.ai_playbooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  objective text,
  instructions text NOT NULL,
  tone text,
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_responses jsonb NOT NULL DEFAULT '[]'::jsonb,
  context_scope text NOT NULL DEFAULT 'global',
  community_id uuid REFERENCES public.communities(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active',
  authorized_for_analysts boolean NOT NULL DEFAULT false,
  analyst_can_edit boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_playbooks TO authenticated;
GRANT ALL ON public.ai_playbooks TO service_role;
ALTER TABLE public.ai_playbooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pb admin full" ON public.ai_playbooks FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));
CREATE POLICY "pb analista read authorized" ON public.ai_playbooks FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'analista'::public.user_role) AND authorized_for_analysts = true);
CREATE POLICY "pb analista update if allowed" ON public.ai_playbooks FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'analista'::public.user_role) AND analyst_can_edit = true)
  WITH CHECK (public.has_role(auth.uid(),'analista'::public.user_role) AND analyst_can_edit = true);

CREATE TABLE IF NOT EXISTS public.ai_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  playbook_id uuid REFERENCES public.ai_playbooks(id) ON DELETE SET NULL,
  source_type text,
  source_id text,
  prompt_hash text NOT NULL UNIQUE,
  prompt text NOT NULL,
  generated_content text NOT NULL,
  generation_type text NOT NULL,
  credits_used numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_gen_user ON public.ai_generations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_gen_type ON public.ai_generations(generation_type);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_generations TO authenticated;
GRANT ALL ON public.ai_generations TO service_role;
ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "gen owner or admin read" ON public.ai_generations FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));
CREATE POLICY "gen insert own" ON public.ai_generations FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.credit_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  credits_used numeric NOT NULL DEFAULT 0,
  reference_type text,
  reference_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_credit_user ON public.credit_usage(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_action ON public.credit_usage(action_type);
GRANT SELECT, INSERT ON public.credit_usage TO authenticated;
GRANT ALL ON public.credit_usage TO service_role;
ALTER TABLE public.credit_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "credit owner read" ON public.credit_usage FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));
CREATE POLICY "credit insert own" ON public.credit_usage FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.gcom_app_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.gcom_app_settings TO authenticated;
GRANT ALL ON public.gcom_app_settings TO service_role;
ALTER TABLE public.gcom_app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings read auth" ON public.gcom_app_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "settings admin write" ON public.gcom_app_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

CREATE TABLE IF NOT EXISTS public.zapi_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id text,
  webhook_url text,
  status text,
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.zapi_settings TO authenticated;
GRANT ALL ON public.zapi_settings TO service_role;
ALTER TABLE public.zapi_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "zapi admin only" ON public.zapi_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role))
  WITH CHECK (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

CREATE TABLE IF NOT EXISTS public.app_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level text NOT NULL DEFAULT 'info',
  scope text,
  message text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_logs TO authenticated;
GRANT ALL ON public.app_logs TO service_role;
ALTER TABLE public.app_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "logs admin read" ON public.app_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin_master'::public.user_role) OR public.has_role(auth.uid(),'admin'::public.user_role));

DO $$ BEGIN
  CREATE TRIGGER trg_communities_updated BEFORE UPDATE ON public.communities
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER trg_gcom_members_updated BEFORE UPDATE ON public.gcom_members
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER trg_cm_updated BEFORE UPDATE ON public.community_members
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER trg_gcom_conv_updated BEFORE UPDATE ON public.gcom_conversations
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER trg_ai_playbooks_updated BEFORE UPDATE ON public.ai_playbooks
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER trg_zapi_settings_updated BEFORE UPDATE ON public.zapi_settings
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

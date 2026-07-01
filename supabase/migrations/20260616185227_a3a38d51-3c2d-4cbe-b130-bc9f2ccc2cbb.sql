
-- Comunidade
CREATE TABLE public.community_member_profile (
  phone text PRIMARY KEY,
  display_name text,
  birthday date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_member_profile TO authenticated;
GRANT ALL ON public.community_member_profile TO service_role;
ALTER TABLE public.community_member_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth all community_member_profile" ON public.community_member_profile FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.community_welcome (
  group_id text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  template text NOT NULL DEFAULT 'Olá {nome}! Boas-vindas ao grupo 👋',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_welcome TO authenticated;
GRANT ALL ON public.community_welcome TO service_role;
ALTER TABLE public.community_welcome ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth all community_welcome" ON public.community_welcome FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Podcast
CREATE TABLE public.podcast_episodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  record_at timestamptz,
  publish_at timestamptz,
  location text,
  status text NOT NULL DEFAULT 'scheduled',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcast_episodes TO authenticated;
GRANT ALL ON public.podcast_episodes TO service_role;
ALTER TABLE public.podcast_episodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth all podcast_episodes" ON public.podcast_episodes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.podcast_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id uuid NOT NULL REFERENCES public.podcast_episodes(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'convidado',
  confirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX podcast_guests_episode_idx ON public.podcast_guests(episode_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcast_guests TO authenticated;
GRANT ALL ON public.podcast_guests TO service_role;
ALTER TABLE public.podcast_guests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth all podcast_guests" ON public.podcast_guests FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.podcast_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id uuid NOT NULL REFERENCES public.podcast_episodes(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.podcast_guests(id) ON DELETE CASCADE,
  send_at timestamptz NOT NULL,
  kind text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  sent_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX podcast_reminders_due_idx ON public.podcast_reminders(status, send_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcast_reminders TO authenticated;
GRANT ALL ON public.podcast_reminders TO service_role;
ALTER TABLE public.podcast_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth all podcast_reminders" ON public.podcast_reminders FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- updated_at triggers
CREATE TRIGGER trg_cmp_updated BEFORE UPDATE ON public.community_member_profile FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_cw_updated BEFORE UPDATE ON public.community_welcome FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_pe_updated BEFORE UPDATE ON public.podcast_episodes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

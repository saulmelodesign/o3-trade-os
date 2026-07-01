
TRUNCATE TABLE public.whatsapp_messages, public.whatsapp_events;

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS delivery_status text,
  ADD COLUMN IF NOT EXISTS reaction text,
  ADD COLUMN IF NOT EXISTS reply_to_message_id text,
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS media_mime text,
  ADD COLUMN IF NOT EXISTS profile_pic_url text,
  ADD COLUMN IF NOT EXISTS from_me boolean DEFAULT false;

CREATE INDEX IF NOT EXISTS whatsapp_messages_chat_id_sent_at_idx
  ON public.whatsapp_messages (chat_id, sent_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_message_id_uidx
  ON public.whatsapp_messages (message_id) WHERE message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.whatsapp_groups (
  group_id text PRIMARY KEY,
  name text NOT NULL,
  description text,
  picture_url text,
  owner_phone text,
  participants_count integer NOT NULL DEFAULT 0,
  is_admin boolean NOT NULL DEFAULT false,
  last_sync_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.whatsapp_groups TO authenticated;
GRANT ALL ON public.whatsapp_groups TO service_role;
ALTER TABLE public.whatsapp_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read groups" ON public.whatsapp_groups
  FOR SELECT TO authenticated USING (true);
CREATE TRIGGER trg_whatsapp_groups_updated_at
  BEFORE UPDATE ON public.whatsapp_groups
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.whatsapp_group_participants (
  group_id text NOT NULL REFERENCES public.whatsapp_groups(group_id) ON DELETE CASCADE,
  phone text NOT NULL,
  name text,
  is_admin boolean NOT NULL DEFAULT false,
  is_super_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, phone)
);
GRANT SELECT ON public.whatsapp_group_participants TO authenticated;
GRANT ALL ON public.whatsapp_group_participants TO service_role;
ALTER TABLE public.whatsapp_group_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read participants" ON public.whatsapp_group_participants
  FOR SELECT TO authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.whatsapp_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id text NOT NULL,
  phone text NOT NULL,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.whatsapp_reactions TO authenticated;
GRANT ALL ON public.whatsapp_reactions TO service_role;
ALTER TABLE public.whatsapp_reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read reactions" ON public.whatsapp_reactions
  FOR SELECT TO authenticated USING (true);
CREATE INDEX IF NOT EXISTS whatsapp_reactions_message_idx
  ON public.whatsapp_reactions (message_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_groups;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_events;

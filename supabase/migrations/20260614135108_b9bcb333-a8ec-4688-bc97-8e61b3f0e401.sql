
CREATE TABLE public.whatsapp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text,
  instance_id text,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.whatsapp_events TO authenticated;
GRANT ALL ON public.whatsapp_events TO service_role;
ALTER TABLE public.whatsapp_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read events" ON public.whatsapp_events FOR SELECT TO authenticated USING (true);

CREATE TABLE public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id text UNIQUE,
  chat_id text NOT NULL,
  is_group boolean NOT NULL DEFAULT false,
  group_id text,
  sender_phone text,
  sender_name text,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  body text,
  message_type text,
  sentiment text,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX whatsapp_messages_chat_idx ON public.whatsapp_messages(chat_id, sent_at DESC);
CREATE INDEX whatsapp_messages_group_idx ON public.whatsapp_messages(group_id, sent_at DESC) WHERE is_group = true;
GRANT SELECT ON public.whatsapp_messages TO authenticated;
GRANT ALL ON public.whatsapp_messages TO service_role;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read messages" ON public.whatsapp_messages FOR SELECT TO authenticated USING (true);

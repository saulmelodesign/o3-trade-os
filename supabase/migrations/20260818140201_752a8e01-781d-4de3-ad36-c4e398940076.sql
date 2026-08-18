CREATE TABLE public.whatsapp_button_events (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id text,
  chat_id text NOT NULL,
  phone text,
  message_id text,
  source_message_id text,
  button_id text,
  button_text text,
  clicked_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX whatsapp_button_events_msg_uniq ON public.whatsapp_button_events (message_id) WHERE message_id IS NOT NULL;
CREATE INDEX whatsapp_button_events_group_idx ON public.whatsapp_button_events (group_id, clicked_at DESC);
CREATE INDEX whatsapp_button_events_phone_idx ON public.whatsapp_button_events (phone, clicked_at DESC);

GRANT SELECT ON public.whatsapp_button_events TO authenticated;
GRANT ALL ON public.whatsapp_button_events TO service_role;

ALTER TABLE public.whatsapp_button_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read button events"
ON public.whatsapp_button_events FOR SELECT TO authenticated USING (true);
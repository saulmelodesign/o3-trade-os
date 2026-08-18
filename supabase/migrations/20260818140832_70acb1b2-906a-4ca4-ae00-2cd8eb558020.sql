DROP INDEX IF EXISTS public.whatsapp_button_events_msg_uniq;
CREATE UNIQUE INDEX whatsapp_button_events_msg_uniq ON public.whatsapp_button_events (message_id);
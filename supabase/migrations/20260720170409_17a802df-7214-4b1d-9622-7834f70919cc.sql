ALTER TABLE public.whatsapp_contact_aliases
  ADD COLUMN IF NOT EXISTS name_source text
  CHECK (name_source IN ('manual','pushname','contact_api','group_meta','chat_meta','phone_fallback'));
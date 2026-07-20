ALTER TABLE public.whatsapp_group_participants
  ADD COLUMN IF NOT EXISTS lid text;

ALTER TABLE public.whatsapp_contact_aliases
  ADD COLUMN IF NOT EXISTS lid text;

CREATE INDEX IF NOT EXISTS idx_whatsapp_group_participants_lid
  ON public.whatsapp_group_participants (lid)
  WHERE lid IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_contact_aliases_lid
  ON public.whatsapp_contact_aliases (lid)
  WHERE lid IS NOT NULL;
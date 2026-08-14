ALTER TABLE public.whatsapp_broadcasts
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS payload jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.whatsapp_broadcasts
  DROP CONSTRAINT IF EXISTS whatsapp_broadcasts_kind_check;

ALTER TABLE public.whatsapp_broadcasts
  ADD CONSTRAINT whatsapp_broadcasts_kind_check
  CHECK (kind IN ('text','image','document','link','poll','buttons','birthday'));
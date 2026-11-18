ALTER TABLE public.pages DROP CONSTRAINT IF EXISTS pages_kind_check;
ALTER TABLE public.pages ADD CONSTRAINT pages_kind_check CHECK (kind IN ('landing','bio','evento','material','webinar'));
ALTER TABLE public.page_events ADD COLUMN IF NOT EXISTS platform text;
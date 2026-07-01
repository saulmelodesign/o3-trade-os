CREATE TABLE public.whatsapp_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_group_ids text[] NOT NULL DEFAULT '{}',
  body text NOT NULL,
  media_url text,
  media_type text,
  media_filename text,
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'scheduled',
  sent_count integer NOT NULL DEFAULT 0,
  total_count integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_broadcasts TO authenticated;
GRANT ALL ON public.whatsapp_broadcasts TO service_role;

ALTER TABLE public.whatsapp_broadcasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read broadcasts"
  ON public.whatsapp_broadcasts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can insert broadcasts"
  ON public.whatsapp_broadcasts FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated can update broadcasts"
  ON public.whatsapp_broadcasts FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated can delete broadcasts"
  ON public.whatsapp_broadcasts FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_whatsapp_broadcasts_updated_at
  BEFORE UPDATE ON public.whatsapp_broadcasts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX whatsapp_broadcasts_due_idx
  ON public.whatsapp_broadcasts (status, scheduled_at);
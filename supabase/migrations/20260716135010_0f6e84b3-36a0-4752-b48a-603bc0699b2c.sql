CREATE TABLE public.sdr_leads (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  phone text NOT NULL,
  name text,
  source text,
  notes text,
  tags text[] NOT NULL DEFAULT '{}',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, phone)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sdr_leads TO authenticated;
GRANT ALL ON public.sdr_leads TO service_role;

ALTER TABLE public.sdr_leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own SDR leads"
  ON public.sdr_leads
  FOR ALL
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE TRIGGER update_sdr_leads_updated_at
  BEFORE UPDATE ON public.sdr_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX sdr_leads_phone_idx ON public.sdr_leads (phone);
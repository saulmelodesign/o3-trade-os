CREATE TABLE public.whatsapp_autopilot (
  chat_id text PRIMARY KEY,
  phone text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_autopilot TO authenticated;
GRANT ALL ON public.whatsapp_autopilot TO service_role;

ALTER TABLE public.whatsapp_autopilot ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth read autopilot" ON public.whatsapp_autopilot FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth write autopilot" ON public.whatsapp_autopilot FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_whatsapp_autopilot_updated_at
  BEFORE UPDATE ON public.whatsapp_autopilot
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_autopilot;
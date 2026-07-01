CREATE TABLE public.whatsapp_contact_aliases (
  id uuid not null default gen_random_uuid() primary key,
  phone text not null unique,
  alias text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_contact_aliases TO authenticated;
GRANT ALL ON public.whatsapp_contact_aliases TO service_role;
ALTER TABLE public.whatsapp_contact_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read aliases" ON public.whatsapp_contact_aliases FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth write aliases" ON public.whatsapp_contact_aliases FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER trg_aliases_updated_at BEFORE UPDATE ON public.whatsapp_contact_aliases FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- seed example given by the user
INSERT INTO public.whatsapp_contact_aliases (phone, alias) VALUES ('5511999227272','Saul') ON CONFLICT (phone) DO UPDATE SET alias = EXCLUDED.alias;
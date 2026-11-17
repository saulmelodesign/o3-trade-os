CREATE TABLE public.message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  scope text NOT NULL DEFAULT 'mensagem' CHECK (scope IN ('mensagem','abm')),
  name text NOT NULL, category text NOT NULL DEFAULT 'Geral', body text NOT NULL DEFAULT '', cta text,
  preset_key text, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, preset_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_templates TO authenticated;
GRANT ALL ON public.message_templates TO service_role;
ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant members read" ON public.message_templates FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "tenant members insert" ON public.message_templates FOR INSERT TO authenticated WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "tenant members update" ON public.message_templates FOR UPDATE TO authenticated USING (public.is_tenant_member(tenant_id)) WITH CHECK (public.is_tenant_member(tenant_id));
CREATE POLICY "tenant members delete" ON public.message_templates FOR DELETE TO authenticated USING (public.is_tenant_member(tenant_id));
ALTER TABLE public.sequences ADD COLUMN IF NOT EXISTS preset_key text;
CREATE UNIQUE INDEX IF NOT EXISTS sequences_tenant_preset ON public.sequences(tenant_id, preset_key) WHERE preset_key IS NOT NULL;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS last_conversion_at timestamptz;
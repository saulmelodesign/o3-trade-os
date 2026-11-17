ALTER TABLE public.agent_versions ALTER COLUMN auto_enabled SET DEFAULT true;
ALTER TABLE public.conversations ALTER COLUMN handling SET DEFAULT 'ia';
INSERT INTO public.agent_versions (tenant_id, version, config, status, auto_enabled)
SELECT t.id, 1, '{"name":"Lia","company":"Azify","goal":"Qualificar leads e agendar reuniões","mode":"Automático","tone":"Adaptativo","disc":"true"}'::jsonb, 'ativo', true
FROM public.tenants t WHERE NOT EXISTS (SELECT 1 FROM public.agent_versions a WHERE a.tenant_id = t.id);
UPDATE public.agent_versions a SET auto_enabled = true, status = 'ativo'
WHERE a.version = (SELECT max(version) FROM public.agent_versions b WHERE b.tenant_id = a.tenant_id);
UPDATE public.conversations SET handling = 'ia' WHERE is_group = false AND handling = 'humano' AND owner_name IS NULL;
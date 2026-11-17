ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS site_form_key text UNIQUE DEFAULT encode(extensions.gen_random_bytes(16),'hex');
UPDATE public.tenants SET site_form_key = encode(extensions.gen_random_bytes(16),'hex') WHERE site_form_key IS NULL;
ALTER TABLE public.form_submissions ALTER COLUMN page_id DROP NOT NULL;
ALTER TABLE public.form_submissions ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'pagina';
CREATE INDEX IF NOT EXISTS form_submissions_tenant_created ON public.form_submissions(tenant_id, created_at DESC);
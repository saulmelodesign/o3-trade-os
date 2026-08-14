CREATE TABLE IF NOT EXISTS public.whatsapp_contact_identity (
  phone TEXT PRIMARY KEY,
  lid TEXT,
  name TEXT,
  name_source TEXT NOT NULL DEFAULT 'missing',
  confidence SMALLINT NOT NULL DEFAULT 0,
  avatar_url TEXT,
  awaiting_first_message BOOLEAN NOT NULL DEFAULT TRUE,
  last_attempt_at TIMESTAMP WITH TIME ZONE,
  first_seen_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  last_confirmed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_contact_identity TO authenticated;
GRANT ALL ON public.whatsapp_contact_identity TO service_role;

ALTER TABLE public.whatsapp_contact_identity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read contact identity"
  ON public.whatsapp_contact_identity FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert contact identity"
  ON public.whatsapp_contact_identity FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update contact identity"
  ON public.whatsapp_contact_identity FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_wa_contact_identity_lid ON public.whatsapp_contact_identity (lid);
CREATE INDEX IF NOT EXISTS idx_wa_contact_identity_awaiting ON public.whatsapp_contact_identity (awaiting_first_message);

CREATE TRIGGER trg_wa_contact_identity_updated_at
  BEFORE UPDATE ON public.whatsapp_contact_identity
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.whatsapp_contact_identity (phone, lid, name, name_source, confidence, avatar_url, awaiting_first_message, last_confirmed_at)
SELECT
  src.phone,
  MAX(src.lid) FILTER (WHERE src.lid IS NOT NULL),
  MAX(src.name) FILTER (WHERE src.name IS NOT NULL AND btrim(src.name) <> ''),
  CASE WHEN MAX(src.name) FILTER (WHERE src.name IS NOT NULL AND btrim(src.name) <> '') IS NULL THEN 'missing' ELSE 'imported' END,
  CASE WHEN MAX(src.name) FILTER (WHERE src.name IS NOT NULL AND btrim(src.name) <> '') IS NULL THEN 0 ELSE 30 END,
  MAX(src.avatar_url) FILTER (WHERE src.avatar_url IS NOT NULL),
  TRUE,
  NULL
FROM (
  SELECT regexp_replace(a.phone, '\D', '', 'g') AS phone, a.lid AS lid, a.alias AS name, a.avatar_url AS avatar_url
  FROM public.whatsapp_contact_aliases a
  UNION ALL
  SELECT regexp_replace(p.phone, '\D', '', 'g') AS phone, p.lid AS lid, p.name AS name, NULL AS avatar_url
  FROM public.whatsapp_group_participants p
) src
WHERE src.phone <> ''
GROUP BY src.phone
ON CONFLICT (phone) DO NOTHING;
ALTER TABLE public.community_groups ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.community_groups ALTER COLUMN monitored SET DEFAULT true;
UPDATE public.community_groups cg SET category = wg.category FROM public.whatsapp_groups wg WHERE wg.group_id = cg.chat_key AND wg.category IS NOT NULL AND cg.category IS NULL;

DO $$
DECLARE r record; cols text; nm text;
BEGIN
  FOR r IN
    SELECT c.oid, c.conrelid, c.conkey FROM pg_constraint c
    WHERE c.contype='f' AND c.connamespace='public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid=c.conrelid
        AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] @> c.conkey
        AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] <@ c.conkey)
  LOOP
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY k.ord), string_agg(a.attname, '_' ORDER BY k.ord)
      INTO cols, nm
      FROM unnest(r.conkey) WITH ORDINALITY k(attnum, ord)
      JOIN pg_attribute a ON a.attrelid=r.conrelid AND a.attnum=k.attnum;
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %s (%s)', left('idx_fk_'||replace(r.conrelid::regclass::text,'public.','')||'_'||nm, 63), r.conrelid::regclass, cols);
  END LOOP;
END $$;

DROP INDEX IF EXISTS public.whatsapp_messages_chat_id_sent_at_idx;
CREATE INDEX IF NOT EXISTS idx_messages_tenant_fromme_created ON public.messages (tenant_id, from_me, created_at DESC);

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.user_role) FROM anon, public;

COMMENT ON TABLE public.integration_credentials IS 'Server-only credentials: RLS enabled with no policies on purpose.';
COMMENT ON TABLE public.podcast_episodes IS 'DEPRECATED: legacy podcast module removed from the app';
COMMENT ON TABLE public.podcast_guests IS 'DEPRECATED: legacy podcast module removed from the app';
COMMENT ON TABLE public.podcast_reminders IS 'DEPRECATED: legacy podcast module removed from the app';
COMMENT ON TABLE public.carrosseis IS 'DEPRECATED: legacy module removed from the app';
COMMENT ON TABLE public.baas_calculator_runs IS 'DEPRECATED: legacy module removed from the app';
COMMENT ON TABLE public.strategic_reports IS 'DEPRECATED: strategic analysis module removed from the app';
COMMENT ON COLUMN public.whatsapp_groups.category IS 'DEPRECATED: replaced by community_groups.category';
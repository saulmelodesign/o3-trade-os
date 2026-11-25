-- Onda 2/3: tempo real nas conversas, humor guardado por grupo, índice por conversa e limpeza de logs.
BEGIN;

-- humor do suporte calculado 2x ao dia (resumo dos grupos) e lido pela lista do Suporte e pelo resumo diário
ALTER TABLE public.community_groups
  ADD COLUMN IF NOT EXISTS mood_index smallint,
  ADD COLUMN IF NOT EXISTS mood_label text,
  ADD COLUMN IF NOT EXISTS mood_at timestamptz;

-- tempo real: o Supabase só entrega a quem passa na RLS de SELECT dessas tabelas
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversations') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  END IF;
END $$;

-- telas e worker buscam mensagens por conversa sem filtrar empresa (o índice existente começa por tenant_id)
CREATE INDEX IF NOT EXISTS messages_conversation_sent_idx ON public.messages (conversation_id, sent_at DESC);

COMMIT;

-- limpeza diária de logs que só cresciam (03:30 UTC)
SELECT cron.unschedule('cleanup-logs-daily') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-logs-daily');
SELECT cron.schedule('cleanup-logs-daily', '30 3 * * *', $cleanup$
  DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days';
  DELETE FROM net._http_response WHERE created < now() - interval '7 days';
  DELETE FROM public.webhook_events WHERE created_at < now() - interval '30 days';
  DELETE FROM public.whatsapp_events WHERE received_at < now() - interval '30 days';
  DELETE FROM public.jobs WHERE status IN ('concluido', 'cancelado') AND created_at < now() - interval '30 days';
$cleanup$);

NOTIFY pgrst, 'reload schema';

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'run-whatsapp-broadcasts-daily-8am') THEN
    PERFORM cron.unschedule('run-whatsapp-broadcasts-daily-8am');
  END IF;
END $$;

SELECT cron.schedule(
  'run-whatsapp-broadcasts-daily-8am',
  '0 8 * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--4bafbe0b-416b-4a89-a468-b376a76713fd.lovable.app/api/public/hooks/run-broadcasts',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhtcndma2dzbWFhY2l0ZWFkanpmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5MDU1NjYsImV4cCI6MjA5ODQ4MTU2Nn0.Ye0N4KANeWiE0fenlMECIcUi8IYnFGfiLfCHHM1J5Ww"}'::jsonb,
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
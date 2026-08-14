SELECT cron.unschedule('sync-contact-names') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sync-contact-names');

SELECT cron.schedule(
  'sync-contact-names',
  '20 * * * *',
  $$
  SELECT extensions.http_post(
    url := 'https://project--4bafbe0b-416b-4a89-a468-b376a76713fd-dev.lovable.app/api/public/hooks/sync-contact-names',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhtcndma2dzbWFhY2l0ZWFkanpmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5MDU1NjYsImV4cCI6MjA5ODQ4MTU2Nn0.Ye0N4KANeWiE0fenlMECIcUi8IYnFGfiLfCHHM1J5Ww"}'::jsonb,
    body := '{"source": "cron"}'::jsonb
  );
  $$
);
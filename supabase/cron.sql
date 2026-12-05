-- =====================================================================
--  Teachmeet : envoi automatique des mails toutes les 10 minutes
--  (confirmations, annulations, rappels la veille).
--  1. Database > Extensions : activez "pg_cron" et "pg_net".
--  2. Remplacez VOTRE-PROJET et VOTRE-CLE-ANON ci-dessous
--     (Project Settings > API), puis "Run".
-- =====================================================================
select cron.schedule(
  'teachmeet-mailer',
  '*/10 * * * *',
  $$
  select net.http_post(
    url     := 'https://VOTRE-PROJET.supabase.co/functions/v1/mailer',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer VOTRE-CLE-ANON'),
    body    := '{}'::jsonb
  );
  $$
);

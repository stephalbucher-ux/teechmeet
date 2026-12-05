-- =====================================================================
--  Teachmeet : envoi automatique des mails toutes les 10 minutes
--  (confirmations, annulations, invitations, rappels la veille).
--  Avant : Database > Extensions, activez "pg_cron" et "pg_net".
--  Remplacez VOTRE-PROJET par l'identifiant de votre projet, puis "Run".
--  (Dans Edge Functions > mailer > Details, désactivez "Verify JWT" :
--   la fonction ne fait que vider la file d'envoi, elle n'expose aucune donnée.)
-- =====================================================================
select cron.schedule(
  'teachmeet-mailer',
  '*/10 * * * *',
  $$
  select net.http_post(
    url     := 'https://VOTRE-PROJET.supabase.co/functions/v1/mailer',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{}'::jsonb
  );
  $$
);

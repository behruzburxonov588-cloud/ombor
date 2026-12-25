-- TELEGRAM JADVALI. Faqat yangi bazada, bot va "telegram" funksiyasi qo'yilgandan KEYIN bir marta ishga tushiriladi.
-- Ikki joyni almashtiring: LOYIHA (Supabase loyiha kodi) va SIR (CRON_SECRET bilan bir xil so'z).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('SIR', 'cron_secret');
select cron.schedule('ombor-telegram', '* * * * *', $$
  select net.http_post(
    url := 'https://LOYIHA.supabase.co/functions/v1/telegram',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);

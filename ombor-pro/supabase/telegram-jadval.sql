-- TELEGRAM JADVALI: har daqiqa "telegram" funksiyasini chaqiradi (hisobot vaqti, navbatdagi xabarlar, onlayn buyurtma muddatlari).
-- "telegram" funksiyasi joylangandan KEYIN bir marta ishga tushiriladi. Bitta joyni almashtiring: LOYIHA (Supabase loyiha kodi).
-- Maxfiy so'zni baza o'zi yaratadi va Vault'da saqlaydi: uni hech kim ko'rmaydi va qo'lda yozilmaydi.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $s$ begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret'); end if;
end $s$;
create or replace function public.tg_cron_ok(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select extensions.digest(decrypted_secret, 'sha256') = extensions.digest(p_secret, 'sha256') from vault.decrypted_secrets where name = 'cron_secret'), false) $$;
revoke execute on function public.tg_cron_ok(text) from public, anon, authenticated;
grant execute on function public.tg_cron_ok(text) to service_role;
select cron.schedule('ombor-telegram', '* * * * *', $$
  select net.http_post(
    url := 'https://LOYIHA.supabase.co/functions/v1/telegram',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);
-- Jadval jurnali bazani to'ldirib yubormasin: 3 kunligi qoladi
select cron.schedule('ombor-jurnal', '17 22 * * *', $$ delete from cron.job_run_details where end_time < now() - interval '3 days' $$);

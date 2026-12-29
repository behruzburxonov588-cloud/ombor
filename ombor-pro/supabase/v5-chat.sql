-- OMBOR PRO v5: chatda xabarni va suhbatni o'chirish.
-- v4.sql dan KEYIN bir marta ishga tushiriladi, qayta ishga tushirsa ham zarar qilmaydi. Mavjud xabarlarga tegmaydi.
-- Qoidalar:
--   "Hammada o'chirish" faqat o'zi yozgan xabarga. Matni va rasmi bazadan ham o'chadi. Narigi tomon o'qigan bo'lsa, o'rnida "Xabar o'chirildi" qoladi.
--   "Faqat menda" va suhbatni o'chirish faqat bosgan tomondan yashiradi, narigi tomonda hammasi turadi.
--   To'lov cheki pul hujjati: hammada o'chmaydi, do'kon esa uni tekshirmaguncha yashira olmaydi.
begin;

alter table public.web_messages add column if not exists c_hide boolean not null default false, add column if not exists s_hide boolean not null default false, add column if not exists gone boolean not null default false, add column if not exists cut_at timestamptz;
-- Shu raqamgacha bo'lgan xabarlar bu tomonda ko'rinmaydi
alter table public.web_chats add column if not exists c_from bigint not null default 0, add column if not exists s_from bigint not null default 0;
create index if not exists web_messages_cut_idx on public.web_messages(shop_id, user_id, cut_at desc) where cut_at is not null;

create or replace function public.web_msg_json(m public.web_messages, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'n', m.n, 'side', m.side, 'body', case when m.gone then 'Xabar o''chirildi' else m.body end, 'photo', m.photo, 'check', m.pay_check, 'at', m.at, 'gone', m.gone,
    'order', (select jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'sum', case when o.dep_status <> 'none' then o.dep else o.total end, 'status', o.status) from web_orders o where o.id = m.order_id),
    'product', (select jsonb_build_object('id', p.id, 'name', p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, ''), 'photo', p.photo_url, 'unit', p.unit, 'price', web_price(p.sell_price, w)) from products p join web_products w on w.product_id = p.id where p.id = m.product_id))
    || case when p_staff then jsonb_build_object('who', m.who) else '{}' end $$;

create or replace function public.web_msgs(p_shop uuid, p_user uuid, p_after bigint, p_before bigint, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(web_msg_json(m, p_staff) order by m.n), '[]') from (select * from web_messages where shop_id = p_shop and user_id = p_user and n < coalesce(p_before, 9223372036854775807)
    and n > greatest(coalesce(p_after, 0), coalesce((select case when p_staff then h.s_from else h.c_from end from web_chats h where h.shop_id = p_shop and h.user_id = p_user), 0)) and not (case when p_staff then s_hide else c_hide end)
    order by n desc limit case when p_after is null then 40 else 300 end) m $$;

/* Ochiq turgan oynalar shu ro'yxat orqali biladi: true matni o'chgan, false butunlay yashirilgan */
create or replace function public.web_cuts(p_shop uuid, p_user uuid, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(id, not hid), '{}') from (select id, case when p_staff then s_hide else c_hide end hid from web_messages where shop_id = p_shop and user_id = p_user and cut_at is not null
    and (gone or case when p_staff then s_hide else c_hide end) order by cut_at desc limit 200) x $$;

create or replace function public.web_chat(p_slug text, p_after bigint default null, p_before bigint default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid; r jsonb; h web_chats;
begin
  select shop_id into v from web_stores where slug = lower(p_slug);
  select * into h from web_chats where shop_id = v and user_id = auth.uid();
  if not found then return '{"msgs":[],"seen":0,"checks":{}}'; end if;
  r := web_msgs(v, auth.uid(), p_after, p_before, false);
  update web_chats set c_seen = greatest(c_seen, (r->-1->>'n')::bigint) where shop_id = v and user_id = auth.uid() and c_seen < (r->-1->>'n')::bigint;
  return jsonb_build_object('msgs', r, 'seen', h.s_seen, 'checks', web_checks(v, auth.uid()), 'from', h.c_from, 'cut', web_cuts(v, auth.uid(), false));
end $$;

create or replace function public.web_chat_new(p_slug text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from web_stores s join web_chats h on h.shop_id = s.shop_id and h.user_id = auth.uid() join web_messages m on m.shop_id = h.shop_id and m.user_id = h.user_id and m.n > greatest(h.c_seen, h.c_from) and m.side <> 'c' and not m.c_hide where s.slug = lower(p_slug) $$;

create or replace function public.web_chat_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', h.user_id, 'n', h.last_n, 'name', coalesce(nullif(trim(c.first_name || ' ' || coalesce(c.last_name, '')), ''), (select name from web_orders where shop_id = p_shop and user_id = h.user_id order by created_at desc limit 1), 'Mijoz'),
      'phone', coalesce(c.phone, (select phone from web_orders where shop_id = p_shop and user_id = h.user_id order by created_at desc limit 1)), 'photo', c.photo, 'blocked', coalesce(c.blocked, false), 'at', l.at,
      'last', jsonb_build_object('side', l.side, 'body', case when l.gone then 'Xabar o''chirildi' else l.body end, 'photo', l.photo is not null, 'check', l.pay_check, 'seen', l.n <= h.c_seen),
      'new', (select count(*) from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.n > greatest(h.s_seen, h.s_from) and m.side = 'c' and not m.s_hide),
      'wait', exists (select 1 from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.pay_check = 'wait')) order by l.at desc)
    from (select * from web_chats where shop_id = p_shop and last_n > s_from order by last_at desc limit 300) h
      join lateral (select * from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.n > h.s_from and not m.s_hide order by m.n desc limit 1) l on true
      left join web_customers c on c.shop_id = h.shop_id and c.user_id = h.user_id), '[]');
end $$;

create or replace function public.web_chat_open(p_shop uuid, p_user uuid, p_after bigint default null, p_before bigint default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; c web_customers; l web_orders; h web_chats;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from web_customers where shop_id = p_shop and user_id = p_user; select * into l from web_orders where shop_id = p_shop and user_id = p_user order by created_at desc limit 1;
  if c.user_id is null and l.id is null then raise exception 'Mijoz topilmadi'; end if;
  r := web_msgs(p_shop, p_user, p_after, p_before, true);
  update web_chats set s_seen = (r->-1->>'n')::bigint where shop_id = p_shop and user_id = p_user and s_seen < (r->-1->>'n')::bigint;
  select * into h from web_chats where shop_id = p_shop and user_id = p_user;
  return jsonb_build_object('msgs', r, 'seen', coalesce(h.c_seen, 0), 'checks', web_checks(p_shop, p_user), 'from', coalesce(h.s_from, 0), 'cut', web_cuts(p_shop, p_user, true),
    'user', jsonb_build_object('user_id', p_user, 'name', coalesce(nullif(trim(c.first_name || ' ' || coalesce(c.last_name, '')), ''), l.name), 'phone', coalesce(c.phone, l.phone), 'photo', c.photo, 'blocked', web_bar(c) is not null, 'gone', c.user_id is null, 'seen', c.last_seen, 'verified', coalesce(c.verified, false)),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'status', o.status, 'pay', o.pay, 'pay_status', o.pay_status, 'dep_status', o.dep_status, 'due', web_due(o), 'at', o.created_at) order by o.created_at desc) from (select * from web_orders where shop_id = p_shop and user_id = p_user order by created_at desc limit 6) o), '[]'));
end $$;

create or replace function public.web_poll(p_shop uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if not exists (select 1 from web_stores where shop_id = p_shop) then return null; end if;
  perform web_sweep(p_shop);
  return (select jsonb_build_object('chat', (select count(*) from web_chats h where h.shop_id = p_shop and exists (select 1 from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.n > greatest(h.s_seen, h.s_from) and m.side = 'c' and not m.s_hide)),
    'msg', (select jsonb_build_object('n', m.n, 'user_id', m.user_id, 'name', coalesce((select trim(c.first_name || ' ' || coalesce(c.last_name, '')) from web_customers c where c.shop_id = p_shop and c.user_id = m.user_id), 'Mijoz'), 'body', left(m.body, 140), 'photo', m.photo is not null, 'check', m.pay_check = 'wait', 'at', m.at)
      from web_messages m join web_chats h on h.shop_id = m.shop_id and h.user_id = m.user_id where m.shop_id = p_shop and m.side = 'c' and m.n > greatest(h.s_seen, h.s_from) and not m.s_hide order by m.n desc limit 1),
    'new', count(*) filter (where status = 'new'), 'open', count(*), 'last', (select jsonb_build_object('id', o.id, 'number', o.number, 'name', o.name, 'total', o.total, 'kind', o.kind, 'at', o.created_at, 'items', (select count(*) from web_order_items where order_id = o.id))
    from web_orders o where o.shop_id = p_shop and o.status = 'new' order by o.created_at desc limit 1)) from web_orders where shop_id = p_shop and status not in ('done','canceled','rejected'));
end $$;

-- ============ O'chirish ============
/* Ichki: huquqni chaqirgan funksiya tekshiradi. Bo'shagan rasmlar ro'yxatini qaytaradi, faylni sahifa o'chiradi */
create or replace function public.web_cut(p_shop uuid, p_user uuid, p_ids uuid[], p_all boolean, p_side text) returns jsonb language plpgsql security definer set search_path = public as $$
declare h web_chats; r jsonb := '[]';
begin
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Xabarni tanlang'; end if;
  if cardinality(p_ids) > 200 then raise exception 'Bir martada 200 tagacha xabar o''chiriladi'; end if;
  select * into h from web_chats where shop_id = p_shop and user_id = p_user for update; if not found then raise exception 'Suhbat topilmadi'; end if;
  if p_all then
    if exists (select 1 from web_messages where shop_id = p_shop and user_id = p_user and id = any(p_ids) and side <> p_side) then raise exception 'Hammada faqat o''zingiz yozgan xabar o''chadi'; end if;
    if exists (select 1 from web_messages where shop_id = p_shop and user_id = p_user and id = any(p_ids) and pay_check is not null) then raise exception 'To''lov cheki hammada o''chirilmaydi'; end if;
    select coalesce(jsonb_agg(photo), '[]') into r from web_messages where shop_id = p_shop and user_id = p_user and id = any(p_ids) and photo is not null;
    update web_messages set body = null, photo = null, order_id = null, product_id = null, gone = true, cut_at = now(),
      c_hide = c_hide or p_side = 'c' or n > h.c_seen, s_hide = s_hide or p_side = 's' or n > h.s_seen where shop_id = p_shop and user_id = p_user and id = any(p_ids) and not gone;
  end if;
  if p_side = 's' and exists (select 1 from web_messages where shop_id = p_shop and user_id = p_user and id = any(p_ids) and pay_check = 'wait') then raise exception 'Avval to''lov chekini tekshiring, keyin o''chirasiz'; end if;
  update web_messages set c_hide = c_hide or p_side = 'c', s_hide = s_hide or p_side = 's', cut_at = now() where shop_id = p_shop and user_id = p_user and id = any(p_ids) and not (case when p_side = 'c' then c_hide else s_hide end);
  return r;
end $$;

/* Mijoz tomoni */
create or replace function public.web_msg_cut(p_slug text, p_ids uuid[], p_all boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Ruxsat yo''q'; end if;
  select shop_id into v from web_stores where slug = lower(p_slug); if v is null then raise exception 'Do''kon topilmadi'; end if;
  return web_cut(v, auth.uid(), p_ids, coalesce(p_all, false), 'c');
end $$;
/* p_to: ekranda ko'ringan oxirgi xabar. Shu payt kelgan yangi xabar yo'qolib ketmaydi */
create or replace function public.web_chat_clear(p_slug text, p_to bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Ruxsat yo''q'; end if;
  update web_chats h set c_from = greatest(h.c_from, least(coalesce(p_to, 0), h.last_n)), c_seen = greatest(h.c_seen, least(coalesce(p_to, 0), h.last_n)) from web_stores s where s.slug = lower(p_slug) and h.shop_id = s.shop_id and h.user_id = auth.uid();
end $$;

/* Do'kon tomoni. Kim o'chirgani faoliyat tarixida qoladi */
create or replace function public.web_chat_name(p_shop uuid, p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(trim(first_name || ' ' || coalesce(last_name, '')), '') from web_customers where shop_id = p_shop and user_id = p_user), (select name from web_orders where shop_id = p_shop and user_id = p_user order by created_at desc limit 1), 'Mijoz') $$;
create or replace function public.web_chat_cut(p_shop uuid, p_user uuid, p_ids uuid[], p_all boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  r := web_cut(p_shop, p_user, p_ids, coalesce(p_all, false), 's');
  perform act(p_shop, 'onlayn', 'Chat, ' || web_chat_name(p_shop, p_user) || ': ' || cardinality(p_ids) || ' ta xabar o''chirildi' || case when p_all then ' (mijozda ham)' else '' end);
  return r;
end $$;
create or replace function public.web_chat_wipe(p_shop uuid, p_user uuid, p_to bigint) returns void language plpgsql security definer set search_path = public as $$
declare h web_chats; t bigint;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into h from web_chats where shop_id = p_shop and user_id = p_user for update; if not found then raise exception 'Suhbat topilmadi'; end if;
  if exists (select 1 from web_messages where shop_id = p_shop and user_id = p_user and pay_check = 'wait') then raise exception 'Avval to''lov chekini tekshiring, keyin o''chirasiz'; end if;
  t := least(coalesce(p_to, 0), h.last_n); if t <= h.s_from then return; end if;
  update web_chats set s_from = t, s_seen = greatest(s_seen, t) where shop_id = p_shop and user_id = p_user;
  perform act(p_shop, 'onlayn', 'Chat: ' || web_chat_name(p_shop, p_user) || ' bilan suhbat o''chirildi');
end $$;

revoke execute on function public.web_cut(uuid, uuid, uuid[], boolean, text), public.web_cuts(uuid, uuid, boolean), public.web_chat_name(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.web_msg_cut(text, uuid[], boolean), public.web_chat_clear(text, bigint), public.web_chat_cut(uuid, uuid, uuid[], boolean), public.web_chat_wipe(uuid, uuid, bigint) from public, anon;
grant execute on function public.web_msg_cut(text, uuid[], boolean), public.web_chat_clear(text, bigint), public.web_chat_cut(uuid, uuid, uuid[], boolean), public.web_chat_wipe(uuid, uuid, bigint) to authenticated;

-- Do'kon ham o'chirilgan xabar rasmini o'chira oladi, lekin faqat hech qaysi xabarda turmagan rasmni
drop policy if exists "chat photos delete" on storage.objects;
create policy "chat photos delete" on storage.objects for delete to authenticated using (bucket_id = 'chat-photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_member(public.web_uuid((storage.foldername(name))[1]))) and public.web_photo_free(name));

commit;

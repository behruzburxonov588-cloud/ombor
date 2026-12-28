-- OMBOR PRO: Onlayn do'kon moduli.
-- yangi-baza.sql ichiga o'zi qo'shiladi (node supabase/yigish.mjs). Ishlab turgan bazaga: avval v3.sql, keyin shu fayl.
-- Qayta ishga tushirish xavfsiz: mavjud ma'lumot o'chmaydi.
-- Mijozlar jadvallarni o'qiy olmaydi: hamma narsa quyidagi funksiyalar orqali.
begin;

-- ============ 1. Onlayn do'kon jadvallari ============
create table if not exists public.web_stores (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9](-?[a-z0-9])+$' and length(slug) between 3 and 40),
  name text not null, logo text, banner text, about text, phone text, address text,
  lat double precision, lng double precision,
  color text not null default '#4F46E5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  welcome text not null default 'Xush kelibsiz!',
  hours jsonb not null default '{}', social jsonb not null default '{}', conf jsonb not null default '{}', banners jsonb not null default '[]',
  closed boolean not null default false, close_note text,
  trial_from timestamptz, trial_until timestamptz, paid_until timestamptz, canceled_at timestamptz,
  suspended boolean not null default false, suspend_note text,
  next_no int not null default 1001, created_at timestamptz not null default now()
);
create table if not exists public.web_products (
  product_id uuid primary key references public.products(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  on_sale boolean not null default false,
  price numeric(14,2) check (price > 0), off_price numeric(14,2) check (off_price > 0), off_until date,
  about text, photos jsonb not null default '[]', featured boolean not null default false,
  max_qty numeric(14,3) check (max_qty > 0), published_at timestamptz
);
create index if not exists web_products_shop_idx on public.web_products(shop_id) where on_sale;
create table if not exists public.web_customers (
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  first_name text not null, last_name text, phone text, photo text, address text, lat double precision, lng double precision,
  addresses jsonb not null default '[]', contact_id uuid, note text,
  blocked boolean not null default false, block_reason text,
  created_at timestamptz not null default now(), last_seen timestamptz not null default now(),
  primary key (shop_id, user_id)
);
-- product_id, sale_id va user_id ataylab bog'lanmagan: nusxadan tiklash yoki hisob o'chirilishi buyurtma tarixini o'chirmaydi
create table if not exists public.web_orders (
  id uuid primary key, shop_id uuid not null references public.shops(id) on delete cascade, number int not null, user_id uuid,
  status text not null default 'new' check (status in ('new','accepted','preparing','ready','delivering','done','canceled','rejected')),
  name text not null, phone text not null, kind text not null check (kind in ('pickup','delivery')),
  address text, lat double precision, lng double precision, zone text, slot text, comment text,
  pay text not null check (pay in ('cash','card','online')), pay_status text not null default 'unpaid' check (pay_status in ('unpaid','paid','debt','refunded')),
  items_total numeric(14,2) not null, off numeric(14,2) not null default 0, fee numeric(14,2) not null default 0, total numeric(14,2) not null,
  sale_id uuid, eta timestamptz, need_call boolean not null default false, reason text, ended_by text, no_show boolean not null default false,
  created_at timestamptz not null default now(), done_at timestamptz, unique (shop_id, number)
);
create index if not exists web_orders_shop_idx on public.web_orders(shop_id, created_at desc);
create index if not exists web_orders_user_idx on public.web_orders(user_id, shop_id, created_at desc);
create index if not exists web_orders_open_idx on public.web_orders(shop_id) where status not in ('done','canceled','rejected');
create table if not exists public.web_order_items (
  id bigint generated always as identity primary key, order_id uuid not null references public.web_orders(id) on delete cascade,
  product_id uuid not null, name text not null, unit text not null, photo text, qty numeric(14,3) not null check (qty > 0),
  price numeric(14,2) not null, list numeric(14,2) not null, total numeric(14,2) not null
);
create index if not exists web_order_items_idx on public.web_order_items(order_id);
create table if not exists public.web_order_events (
  id bigint generated always as identity primary key, order_id uuid not null references public.web_orders(id) on delete cascade,
  status text not null, who text, note text, at timestamptz not null default now()
);
create index if not exists web_order_events_idx on public.web_order_events(order_id);
create table if not exists public.web_visits (
  shop_id uuid not null references public.shops(id) on delete cascade, day date not null, visitor text not null, views int not null default 1,
  primary key (shop_id, day, visitor)
);
-- Mijoz bilan yozishma: har do'kon va mijozga bitta suhbat. side: c = mijoz, s = do'kon, x = tizim. pay_check: to'lov chekining holati
create table if not exists public.web_chats (
  shop_id uuid not null references public.shops(id) on delete cascade, user_id uuid not null,
  c_seen bigint not null default 0, s_seen bigint not null default 0, last_n bigint not null default 0, last_at timestamptz not null default now(), primary key (shop_id, user_id)
);
create index if not exists web_chats_last_idx on public.web_chats(shop_id, last_at desc);
create table if not exists public.web_messages (
  n bigint generated always as identity primary key, id uuid not null unique, shop_id uuid not null, user_id uuid not null,
  side text not null check (side in ('c','s','x')), who text, body text, photo text,
  order_id uuid references public.web_orders(id) on delete set null, product_id uuid, pay_check text check (pay_check in ('wait','ok','no')),
  at timestamptz not null default now(), foreign key (shop_id, user_id) references public.web_chats(shop_id, user_id) on delete cascade
);
create index if not exists web_messages_chat_idx on public.web_messages(shop_id, user_id, n desc);
create index if not exists web_messages_check_idx on public.web_messages(order_id, n desc) where pay_check is not null;
alter table public.web_orders drop constraint if exists web_orders_pay_check;
alter table public.web_orders add constraint web_orders_pay_check check (pay in ('cash','card','online','transfer'));
-- Raqami SMS bilan tasdiqlangan mijoz. SMS ulanmagan bo'lsa ham buyurtma beriladi, lekin do'kon raqam tasdiqlanmaganini ko'radi
alter table public.web_customers add column if not exists verified boolean not null default false;
update public.web_customers c set verified = true from auth.users u where u.id = c.user_id and u.phone_confirmed_at is not null and not c.verified;
-- Oldindan to'lov: dep = summa, holati: none so'ralmagan, unpaid kutilmoqda, paid tushgan, refunded qaytarilgan, kept mijoz kelmagani uchun qolgan. agreed: mijoz shartga rozi bo'lgan vaqt
alter table public.web_orders add column if not exists dep numeric(14,2) not null default 0, add column if not exists dep_status text not null default 'none', add column if not exists agreed timestamptz;
alter table public.web_orders drop constraint if exists web_orders_dep_check;
alter table public.web_orders add constraint web_orders_dep_check check (dep_status in ('none','unpaid','paid','refunded','kept') and dep >= 0 and dep <= total);
create index if not exists web_orders_phone_idx on public.web_orders(shop_id, phone);
-- To'lov tizimidan kelgan tasdiqlar: bir xil raqam ikki marta hisoblanmaydi
create table if not exists public.web_payments (
  provider text not null, ref text not null, shop_id uuid not null references public.shops(id) on delete cascade, order_id uuid, months int,
  amount numeric(14,2) not null, created_at timestamptz not null default now(), primary key (provider, ref)
);
create table if not exists public.web_log (
  id bigint generated always as identity primary key, shop_id uuid references public.shops(id) on delete set null, shop_name text,
  who uuid, what text not null, note text, at timestamptz not null default now()
);
alter table public.products add column if not exists reserved numeric(14,3) not null default 0;
alter table public.shop_requests drop constraint if exists shop_requests_kind_check;
alter table public.shop_requests add constraint shop_requests_kind_check check (kind in ('device','extend','plan','ai','pay','web'));
do $rls$ declare t text; begin
  foreach t in array array['web_stores','web_products','web_customers','web_orders','web_order_items','web_order_events','web_visits','web_payments','web_log','web_chats','web_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $rls$;

-- ============ 2. Yordamchilar ============
create or replace function public.wn(d jsonb, k text, dflt numeric default null) returns numeric language plpgsql immutable set search_path = public as $$
begin return coalesce(nullif(trim(d->>k), '')::numeric, dflt); exception when others then raise exception 'Son noto''g''ri yozilgan'; end $$;
create or replace function public.web_conf(c jsonb) returns jsonb language sql immutable set search_path = public as $$
  select '{"pickup":true,"delivery":false,"fee":0,"free_from":0,"min_order":0,"max_km":0,"zones":[],"prep_min":60,"cash":true,"card":true,"transfer":false,"card_no":"","card_name":"","photo":"off","login_first":false,"max_pending":3,"expire_hours":24,"cancel":"accepted","confirm":"new","dep_for":"off","dep_pct":20,"dep_from":0,"season":"auto","ads_auto":true}'::jsonb || coalesce(c, '{}') $$;
create or replace function public.web_url(p text) returns text language plpgsql immutable set search_path = public as $$
begin
  p := nullif(trim(p), ''); if p is null then return null; end if;
  if p !~* '^https?://[^\s"<>]+$' or length(p) > 1000 then raise exception 'Havola https:// bilan boshlansin'; end if;
  return p;
end $$;
create or replace function public.web_slugify(p text) returns text language sql immutable set search_path = public as $$
  select coalesce(nullif(left(trim(both '-' from regexp_replace(regexp_replace(lower(coalesce(p, '')), '[''‘’ʻʼ`]', '', 'g'), '[^a-z0-9]+', '-', 'g')), 34), ''), 'dokon') $$;
create or replace function public.web_km(a1 double precision, o1 double precision, a2 double precision, o2 double precision) returns double precision language sql immutable set search_path = public as $$
  select 12742 * asin(sqrt(least(1, power(sin(radians(a2 - a1) / 2), 2) + cos(radians(a1)) * cos(radians(a2)) * power(sin(radians(o2 - o1) / 2), 2)))) $$;
-- Obuna holati. Vaqti bor bo'lsa, bekor qilingan yoki to'lov kutilayotgan bo'lsa ham do'kon ishlayveradi
create or replace function public.web_state(s public.web_stores) returns text language sql stable security definer set search_path = public as $$
  select case when s.shop_id is null then 'none' when s.suspended then 'suspended'
    when s.paid_until > now() then 'active' when s.trial_until > now() then 'trial'
    when exists (select 1 from shop_requests where shop_id = s.shop_id and kind = 'web' and status = 'pending') then 'pending'
    when s.canceled_at is not null then 'cancelled' else 'expired' end $$;
-- Buyurtma olishi mumkinmi. Asosiy tarif tugagan bo'lsa savdo yozilmaydi, shuning uchun u ham tekshiriladi
create or replace function public.web_live(s public.web_stores) returns boolean language sql stable security definer set search_path = public as $$
  select web_state(s) in ('active','trial') and exists (select 1 from shops where id = s.shop_id and not blocked and paid_until >= tk_today()) $$;
create or replace function public.web_push(p_shop uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select settings->'tg'->>'web' from shops where id = p_shop), 'true') = 'false' then return; end if;
  insert into tg_outbox(shop_id, chat_id, body) select p_shop, chat_id, left(p_body, 4000) from tg_chats where shop_id = p_shop;
end $$;
create or replace function public.web_event(p_order uuid, p_status text, p_who text, p_note text default null) returns void language sql security definer set search_path = public as $$
  insert into web_order_events(order_id, status, who, note) values (p_order, p_status, p_who, nullif(trim(p_note), '')) $$;
create or replace function public.web_release(p_order uuid) returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select product_id, sum(qty) q from web_order_items where order_id = p_order group by 1 order by 1 loop
    update products set reserved = greatest(0, reserved - r.q) where id = r.product_id;
  end loop;
end $$;
-- Vaqtida tasdiqlanmagan buyurtma yopiladi, tovari bo'shaydi. Puli yoki cheki kelgani o'zi yopilmaydi: uni do'kon hal qiladi
create or replace function public.web_sweep(p_shop uuid) returns int language plpgsql security definer set search_path = public as $$
declare o record; n int := 0;
begin
  for o in select w.id from web_orders w join web_stores s on s.shop_id = w.shop_id
    where w.shop_id = p_shop and w.status = 'new' and w.pay_status <> 'paid' and w.dep_status <> 'paid' and not exists (select 1 from web_messages where order_id = w.id and (pay_check = 'wait' or (pay_check = 'no' and at > now() - ((web_conf(s.conf)->>'expire_hours')::numeric * interval '1 hour')))) and w.created_at < now() - ((web_conf(s.conf)->>'expire_hours')::numeric * interval '1 hour') order by w.id for update of w skip locked loop
    update web_orders set status = 'canceled', ended_by = 'tizim', reason = 'Do''kon vaqtida javob bermadi' where id = o.id;
    perform web_release(o.id); perform web_event(o.id, 'canceled', 'Tizim', 'Do''kon vaqtida javob bermadi'); n := n + 1;
  end loop;
  return n;
end $$;
-- Kartaga hozir o'tkazilishi kerak bo'lgan summa: to'liq o'tkazma yoki oldindan to'lov
create or replace function public.web_due(o public.web_orders) returns numeric language sql immutable set search_path = public as $$
  select case when o.status in ('done','canceled','rejected') then 0 when o.pay = 'transfer' and o.pay_status = 'unpaid' then o.total when o.dep_status = 'unpaid' then o.dep else 0 end $$;
-- Cheklash sababi. Raqam tasdiqlanmagan bo'lsa, shu do'konda cheklangan raqam bilan qayta kirish ham o'tmaydi
create or replace function public.web_bar(c public.web_customers) returns text language sql stable security definer set search_path = public as $$
  select case when c.blocked then coalesce(c.block_reason, 'yozilmagan') when not c.verified then (select coalesce(x.block_reason, 'yozilmagan') from web_customers x where x.shop_id = c.shop_id and x.phone = c.phone and x.blocked limit 1) end $$;
-- Ishonchli mijoz: shu do'kondan kamida bitta buyurtmasini olgan va birortasini ham olmay ketmagan
create or replace function public.web_trust(p_shop uuid, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(bool_or(status = 'done'), false) and not coalesce(bool_or(no_show), false) from web_orders where shop_id = p_shop and user_id = p_user $$;
-- Shu buyurtmaga qancha oldindan to'lov so'raladi
create or replace function public.web_dep(s public.web_stores, p_total numeric, p_pay text) returns numeric language sql stable security definer set search_path = public as $$
  select case when c->>'dep_for' = 'off' or p_pay = 'transfer' or p_total <= 0 or p_total < wn(c, 'dep_from', 0) or length(c->>'card_no') <> 16 then 0
    when c->>'dep_for' = 'new' and web_trust(s.shop_id, auth.uid()) then 0
    else least(p_total, ceil(p_total * wn(c, 'dep_pct', 20) / 100 / 1000) * 1000) end from (select web_conf(s.conf) c) z $$;
create or replace function public.web_order_json(o public.web_orders, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(o) - 'user_id' - 'need_call' - 'no_show' - 'sale_id'
    || jsonb_build_object('pay_check', (select m.pay_check from web_messages m where m.order_id = o.id and m.pay_check is not null order by m.n desc limit 1),
      'pay_to', case when web_due(o) > 0 then (select jsonb_build_object('no', web_conf(s.conf)->>'card_no', 'name', web_conf(s.conf)->>'card_name', 'sum', web_due(o)) from web_stores s where s.shop_id = o.shop_id) end)
    || jsonb_build_object('items', (select coalesce(jsonb_agg(to_jsonb(i) - 'order_id' order by i.id), '[]') from web_order_items i where i.order_id = o.id),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'at', e.at, 'note', e.note, 'who', case when p_staff or e.who in ('Mijoz','Tizim') then e.who else 'Do''kon' end) order by e.id), '[]') from web_order_events e where e.order_id = o.id))
    || case when not p_staff then '{}'::jsonb else jsonb_build_object('user_id', o.user_id, 'need_call', o.need_call, 'no_show', o.no_show, 'sale_id', o.sale_id,
      'sale_no', (select number from sales where id = o.sale_id),
      'customer', (select jsonb_build_object('photo', c.photo, 'note', c.note, 'blocked', web_bar(c) is not null, 'since', c.created_at, 'verified', c.verified,
          'done', (select count(*) from web_orders x where x.shop_id = o.shop_id and (x.user_id = o.user_id or x.phone = o.phone) and x.status = 'done'),
          'canceled', (select count(*) from web_orders x where x.shop_id = o.shop_id and (x.user_id = o.user_id or x.phone = o.phone) and x.status = 'canceled'),
          'no_show', (select count(*) from web_orders x where x.shop_id = o.shop_id and (x.user_id = o.user_id or x.phone = o.phone) and x.no_show))
        from web_customers c where c.shop_id = o.shop_id and c.user_id = o.user_id)) end $$;

-- ============ 3. Qoldiq himoyasi ============
-- reserved ustunini faqat buyurtma funksiyalari o'zgartiradi; kassa va ko'chirish band tovarni ololmaydi
create or replace function public.web_guard_product() returns trigger language plpgsql set search_path = public as $$
declare k text := coalesce(current_setting('ombor.kind', true), '');
begin
  if current_user in ('authenticated','anon') then new.reserved := case when tg_op = 'INSERT' then 0 else old.reserved end; end if;
  if tg_op = 'UPDATE' and new.stock < old.stock and new.reserved > new.stock and k in ('sotuv','kochdi') then
    raise exception '%: % % onlayn buyurtma uchun band. Olish mumkin: %', new.name, new.reserved::float8, new.unit, greatest(0, old.stock - new.reserved)::float8;
  end if;
  return new;
end $$;
drop trigger if exists products_web_guard on public.products;
create trigger products_web_guard before insert or update on public.products for each row execute function public.web_guard_product();

-- ============ 4. Mijoz ko'radigan qism (kirish shart emas) ============
create or replace function public.web_store(p_slug text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s web_stores; c jsonb;
begin
  select * into s from web_stores where slug = lower(p_slug); if not found then return null; end if;
  if not web_live(s) then return jsonb_build_object('slug', s.slug, 'name', s.name, 'logo', s.logo, 'color', s.color, 'welcome', s.welcome, 'state', 'off'); end if;
  c := web_conf(s.conf);
  return jsonb_build_object('id', s.shop_id, 'slug', s.slug, 'name', s.name, 'logo', s.logo, 'banner', s.banner, 'about', s.about, 'phone', s.phone, 'address', s.address, 'lat', s.lat, 'lng', s.lng,
    'color', s.color, 'welcome', s.welcome, 'hours', s.hours, 'social', s.social, 'banners', s.banners, 'close_note', s.close_note, 'state', case when s.closed then 'closed' else 'open' end,
    'cats', coalesce((select settings->'cats' from shops where id = s.shop_id), '[]'), 'shop_type', (select shop_type from shops where id = s.shop_id),
    'conf', c - 'max_pending' - 'expire_hours' - 'confirm' - 'card_no' - 'card_name');
end $$;

-- Hozirgi narx: chegirma faqat asosiy narxdan arzon va muddati o'tmagan bo'lsa
create or replace function public.web_price(p_sell numeric, w public.web_products) returns numeric language sql stable set search_path = public as $$
  select case when w.off_price < coalesce(w.price, p_sell) and coalesce(w.off_until, tk_today()) >= tk_today() then w.off_price else coalesce(w.price, p_sell) end $$;

create or replace function public.web_catalog(p_slug text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s web_stores;
begin
  select * into s from web_stores where slug = lower(p_slug);
  if not found or not web_live(s) then raise exception 'Do''kon hozir ishlamayapti'; end if;
  if (web_conf(s.conf)->>'login_first')::boolean and not exists (select 1 from web_customers where shop_id = s.shop_id and user_id = auth.uid()) then return jsonb_build_object('need_login', true, 'items', '[]'::jsonb); end if;
  perform web_sweep(s.shop_id);
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, ''), 'base', p.name, 'size', p.size, 'unit', p.unit, 'cat', p.category,
      'price', web_price(p.sell_price, w), 'old', nullif(coalesce(w.price, p.sell_price), web_price(p.sell_price, w)), 'photo', p.photo_url, 'photos', w.photos, 'about', w.about, 'featured', w.featured, 'max', w.max_qty,
      'has', p.stock > p.reserved, 'left', case when p.stock - p.reserved between 0.001 and 10 then p.stock - p.reserved end, 'at', w.published_at, 'pop', coalesce(k.rank, 0)) order by p.name)
    from web_products w join products p on p.id = w.product_id
    left join (select i.product_id, rank() over (order by count(*)) rank from sale_items i join sales x on x.id = i.sale_id where x.shop_id = s.shop_id and x.returned_at is null and x.created_at > now() - interval '30 days' group by 1) k on k.product_id = p.id
    where w.shop_id = s.shop_id and w.on_sale and not p.archived and p.sell_price > 0), '[]'));
end $$;

-- Do'kon sahifasi bitta so'rovda ochiladi. p_ver o'zgarmagan bo'lsa, ma'lumot qayta yuborilmaydi
create or replace function public.web_open(p_slug text, p_ver text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb := web_store(p_slug); d jsonb; v text;
begin
  if s is null then return jsonb_build_object('ver', 'yoq', 'store', null); end if;
  d := jsonb_build_object('store', s) || case when s->>'state' = 'off' then '{"items": []}'::jsonb else web_catalog(p_slug) end;
  v := md5(d::text);
  return case when v = p_ver then jsonb_build_object('ver', v, 'same', true) else d || jsonb_build_object('ver', v) end;
end $$;

create or replace function public.web_visit(p_slug text, p_key text) returns void language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select shop_id into v from web_stores where slug = lower(p_slug);
  if v is null or coalesce(p_key, '') !~ '^[a-zA-Z0-9-]{8,40}$' then return; end if;
  -- Soxta tashriflar jadvalni to'ldirmasligi uchun kunlik chegara
  if not exists (select 1 from web_visits where shop_id = v and day = tk_today() and visitor = p_key) and (select count(*) from web_visits where shop_id = v and day = tk_today()) >= 20000 then return; end if;
  insert into web_visits(shop_id, day, visitor) values (v, tk_today(), p_key) on conflict (shop_id, day, visitor) do update set views = web_visits.views + 1;
end $$;

-- Savatni serverdagi narx va qoldiq bilan hisoblaydi
create or replace function public.web_calc(s public.web_stores, p_items jsonb, p_d jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record; c jsonb := web_conf(s.conf); js jsonb := '[]'; tot numeric := 0; full_ numeric := 0; fee numeric := 0; ok boolean := true; pr numeric; ls numeric; msg text; free_ numeric; z jsonb; km double precision; note text; dl boolean := p_d->>'kind' = 'delivery';
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Savat bo''sh'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'Bitta buyurtmada 100 xildan ko''p tovar bo''lmaydi'; end if;
  for r in select x.id, x.q, p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, '') as name, p.unit, p.stock, p.reserved, p.photo_url, p.sell_price, w as w, (p.id is not null and w.on_sale and not p.archived and p.sell_price > 0) as live
    from (select (e->>'id')::uuid id, round(sum((e->>'qty')::numeric), 3) q from jsonb_array_elements(p_items) e group by 1) x
    left join products p on p.id = x.id and p.shop_id = s.shop_id left join web_products w on w.product_id = p.id order by p.name loop
    msg := null; free_ := greatest(0, coalesce(r.stock - r.reserved, 0));
    if not coalesce(r.live, false) then js := js || jsonb_build_object('id', r.id, 'name', coalesce(r.name, 'Tovar'), 'qty', r.q, 'left', 0, 'msg', 'Endi sotilmaydi'); ok := false; continue; end if;
    pr := web_price(r.sell_price, r.w); ls := coalesce((r.w).price, r.sell_price);
    if r.q is null or r.q <= 0 or r.q > 100000 or (r.unit = 'dona' and r.q <> trunc(r.q)) then msg := 'Soni noto''g''ri';
    elsif free_ <= 0 then msg := 'Qolmagan'; elsif r.q > free_ then msg := 'Faqat ' || free_::float8 || ' ' || r.unit || ' qoldi';
    elsif r.q > (r.w).max_qty then msg := 'Bitta buyurtmada ko''pi bilan ' || (r.w).max_qty::float8 || ' ' || r.unit; end if;
    if msg is not null then ok := false; end if;
    js := js || jsonb_build_object('id', r.id, 'name', r.name, 'unit', r.unit, 'photo', r.photo_url, 'price', pr, 'list', ls, 'qty', r.q, 'total', round(pr * coalesce(r.q, 0)), 'msg', msg, 'left', case when msg is not null then least(free_, coalesce((r.w).max_qty, free_)) end);
    tot := tot + round(pr * coalesce(r.q, 0)); full_ := full_ + round(ls * coalesce(r.q, 0));
  end loop;
  if dl then
    if not (c->>'delivery')::boolean then note := 'Bu do''kon yetkazib bermaydi'; end if;
    fee := wn(c, 'fee', 0);
    if jsonb_array_length(c->'zones') > 0 then
      select e into z from jsonb_array_elements(c->'zones') e where e->>'name' = p_d->>'zone';
      if z is null then note := coalesce(note, 'Yetkazish hududini tanlang'); else fee := wn(z, 'fee', 0); end if;
    end if;
    if wn(c, 'max_km', 0) > 0 and s.lat is not null then
      if wn(p_d, 'lat') is null then note := coalesce(note, 'Xaritada joyingizni belgilang');
      else km := web_km(s.lat, s.lng, wn(p_d, 'lat')::double precision, wn(p_d, 'lng')::double precision);
        if km > wn(c, 'max_km') then note := coalesce(note, 'Manzil uzoq: ' || round(km::numeric, 1)::float8 || ' km. Do''kon ' || wn(c, 'max_km')::float8 || ' km gacha yetkazadi'); end if; end if;
    end if;
    if wn(c, 'free_from', 0) > 0 and tot >= wn(c, 'free_from') then fee := 0; end if;
  elsif not (c->>'pickup')::boolean then note := 'Do''kondan olib ketish yoqilmagan'; end if;
  if tot < wn(c, 'min_order', 0) then note := coalesce(note, 'Eng kam buyurtma: ' || fmt(wn(c, 'min_order')) || ' so''m'); end if;
  return jsonb_build_object('items', js, 'items_total', tot, 'off', full_ - tot, 'fee', fee, 'total', tot + fee, 'dep', web_dep(s, tot + fee, p_d->>'pay'), 'ok', ok and note is null, 'note', note);
end $$;
create or replace function public.web_quote(p_slug text, p_items jsonb, p_data jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s web_stores;
begin
  select * into s from web_stores where slug = lower(p_slug);
  if not found or not web_live(s) then raise exception 'Do''kon hozir ishlamayapti'; end if;
  return web_calc(s, p_items, p_data);
end $$;

-- ============ 5. Mijoz hisobi va buyurtmasi (kirgan bo'lishi kerak) ============
-- Tasdiqlangan raqam faqat Supabase SMS tekshiruvidan olinadi. SMS'siz kirgan mijoz raqamini o'zi yozadi va u "tasdiqlanmagan" bo'lib turadi.
-- Bunday hisob shu telefondagi brauzerga bog'langan: birovning raqamini yozgan odam uning buyurtma va suhbatini ko'rmaydi
create or replace function public.web_phone() returns text language sql stable security definer set search_path = public as $$
  select '+' || regexp_replace(phone, '\D', '', 'g') from auth.users where id = auth.uid() and phone_confirmed_at is not null and coalesce(phone, '') <> '' $$;
create or replace function public.web_tel() returns text language sql stable security definer set search_path = public as $$
  select coalesce(web_phone(), (select phone from web_customers where user_id = auth.uid() and phone is not null order by last_seen desc limit 1)) $$;
create or replace function public.web_me(p_slug text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('phone', web_tel(), 'me', (select to_jsonb(c) - 'note' - 'contact_id' - 'shop_id' || jsonb_build_object('blocked', web_bar(c) is not null, 'block_reason', web_bar(c)) from web_customers c join web_stores s on s.shop_id = c.shop_id where s.slug = lower(p_slug) and c.user_id = auth.uid())) $$;
create or replace function public.web_me_save(p_slug text, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare s web_stores; ok boolean := web_phone() is not null; ph text := coalesce(web_phone(), '+' || nullif(regexp_replace(regexp_replace(coalesce(p_data->>'phone', ''), '\D', '', 'g'), '^(\d{9})$', '998\1'), ''), web_tel()); f text := left(trim(p_data->>'first_name'), 60); a jsonb := coalesce(p_data->'addresses', '[]'); pic text := nullif(p_data->>'photo', '');
begin
  if auth.uid() is null or ph is null then raise exception 'Avval telefon raqamingizni yozing'; end if;
  if not ok and ph !~ '^\+998\d{9}$' then raise exception 'Telefon raqamni to''liq yozing'; end if;
  select * into s from web_stores where slug = lower(p_slug); if not found then raise exception 'Do''kon topilmadi'; end if;
  if coalesce(f, '') = '' then raise exception 'Ismingizni yozing'; end if;
  if pic is not null and pic not like s.shop_id || '/' || auth.uid() || '/%' then raise exception 'Rasm noto''g''ri'; end if;
  if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 10 or length(a::text) > 6000 then raise exception 'Manzillar juda ko''p'; end if;
  insert into web_customers(shop_id, user_id, first_name, last_name, phone, verified, photo, address, lat, lng, addresses)
    values (s.shop_id, auth.uid(), f, nullif(left(trim(p_data->>'last_name'), 60), ''), ph, ok, pic, nullif(left(trim(p_data->>'address'), 300), ''), wn(p_data, 'lat'), wn(p_data, 'lng'), a)
    on conflict (shop_id, user_id) do update set first_name = excluded.first_name, last_name = excluded.last_name, phone = excluded.phone, verified = excluded.verified, photo = excluded.photo, address = excluded.address, lat = excluded.lat, lng = excluded.lng, addresses = excluded.addresses, last_seen = now();
  -- Adashib yozilgan raqam tuzatilsa, hali tasdiqlanmagan buyurtmada ham to'g'rilanadi
  update web_orders set phone = ph where shop_id = s.shop_id and user_id = auth.uid() and status = 'new' and phone <> ph;
  return web_me(p_slug);
end $$;
-- Mijoz o'z ma'lumotini o'chiradi. Buyurtmalar do'kon hisobida qoladi, lekin profil va rasm yo'qoladi
drop function if exists public.web_me_delete(text);
create function public.web_me_delete(p_slug text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid; r jsonb;
begin
  select shop_id into v from web_stores where slug = lower(p_slug);
  if exists (select 1 from web_orders o join web_stores s on s.shop_id = o.shop_id where s.slug = lower(p_slug) and o.user_id = auth.uid() and o.status not in ('done','canceled','rejected')) then raise exception 'Ochiq buyurtmangiz bor. U tugagach o''chirasiz'; end if;
  update web_customers c set first_name = 'O''chirilgan', last_name = null, photo = null, address = null, lat = null, lng = null, addresses = '[]' from web_stores s where s.shop_id = c.shop_id and s.slug = lower(p_slug) and c.user_id = auth.uid() and c.blocked;
  delete from web_customers c using web_stores s where s.shop_id = c.shop_id and s.slug = lower(p_slug) and c.user_id = auth.uid() and not c.blocked;
  -- Yozishma ham o'chadi, faqat to'lov cheklari buyurtma hujjati sifatida qoladi. Qaytgan rasmlarni sahifa o'chiradi
  with d as (delete from web_messages where shop_id = v and user_id = auth.uid() and pay_check is null returning photo) select coalesce(jsonb_agg(photo) filter (where photo is not null), '[]') into r from d;
  delete from web_chats h where h.shop_id = v and h.user_id = auth.uid() and not exists (select 1 from web_messages where shop_id = v and user_id = auth.uid());
  update web_chats h set last_n = (select max(n) from web_messages where shop_id = v and user_id = auth.uid()) where h.shop_id = v and h.user_id = auth.uid();
  return r;
end $$;

create or replace function public.web_place(p_slug text, p_id uuid, p_items jsonb, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare s web_stores; c jsonb; me web_customers; o web_orders; k jsonb; e jsonb; ph text; dp numeric; n int; dl boolean := p_data->>'kind' = 'delivery';
begin
  if auth.uid() is null then raise exception 'Avval telefon raqamingizni yozing'; end if;
  if p_id is null then raise exception 'Buyurtma raqami yo''q'; end if;
  perform pg_advisory_xact_lock(hashtext('web' || auth.uid()::text));
  select * into o from web_orders where id = p_id;
  if found then if o.user_id is distinct from auth.uid() then raise exception 'Ruxsat yo''q'; end if; return jsonb_build_object('order', web_order_json(o, false), 'again', true); end if;
  select * into s from web_stores where slug = lower(p_slug);
  if not found or not web_live(s) then raise exception 'Do''kon hozir ishlamayapti'; end if;
  if s.closed then raise exception 'Do''kon vaqtincha yopiq%', coalesce('. ' || s.close_note, ''); end if;
  c := web_conf(s.conf);
  select * into me from web_customers where shop_id = s.shop_id and user_id = auth.uid(); if not found then raise exception 'Avval ismingizni yozib, ro''yxatdan o''ting'; end if;
  if web_bar(me) is not null then raise exception 'Do''kon sizdan buyurtma olmayapti. Sababi: %. Savol bo''lsa, do''konga qo''ng''iroq qiling%', web_bar(me), coalesce(': ' || s.phone, ''); end if;
  ph := coalesce(web_phone(), me.phone); if ph is null then raise exception 'Avval telefon raqamingizni yozing'; end if;
  if c->>'photo' = 'must' and me.photo is null then raise exception 'Bu do''kon profil rasmini so''raydi. Profilga rasm qo''ying'; end if;
  select count(*) into n from web_orders y where y.shop_id = s.shop_id and (y.user_id = auth.uid() or (not me.verified and y.phone = ph)) and y.status not in ('done','canceled','rejected');
  if n >= wn(c, 'max_pending', 3) then raise exception 'Sizda % ta ochiq buyurtma bor. Avval ular tugasin', n; end if;
  -- Tasdiqlanmagan raqamlar bilan to'da buyurtma tashlab, hamma tovarni band qilib qo'yishning oldi olinadi
  if not me.verified and (select count(*) from web_orders y join web_customers x on x.shop_id = y.shop_id and x.user_id = y.user_id where y.shop_id = s.shop_id and y.status = 'new' and y.created_at > now() - interval '10 minutes' and not x.verified) >= 30 then raise exception 'Hozir buyurtma juda ko''p. Birozdan keyin urinib ko''ring yoki do''konga qo''ng''iroq qiling%', coalesce(': ' || s.phone, ''); end if;
  if (select count(*) from web_orders where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 5 then raise exception 'Juda ko''p buyurtma berildi. 10 daqiqadan keyin urinib ko''ring'; end if;
  if p_data->>'pay' = 'online' then raise exception 'Onlayn to''lov hali ulanmagan'; end if;
  if coalesce(p_data->>'pay', '') not in ('cash','card','transfer') or not (c->>(p_data->>'pay'))::boolean then raise exception 'To''lov turini tanlang'; end if;
  if dl and coalesce(trim(p_data->>'address'), '') = '' then raise exception 'Yetkazish manzilini yozing'; end if;
  -- Tovarlar band qilinadi: shu yerdan oxirigacha boshqa hech kim ularni ololmaydi
  perform 1 from products where shop_id = s.shop_id and id in (select (x->>'id')::uuid from jsonb_array_elements(p_items) x) order by id for update;
  k := web_calc(s, p_items, p_data);
  if not (k->>'ok')::boolean or (k->>'total')::numeric is distinct from wn(p_data, 'expect') or (k->>'dep')::numeric <> wn(p_data, 'expect_dep', (k->>'dep')::numeric) then return jsonb_build_object('changed', true, 'quote', k); end if;
  update web_stores set next_no = next_no + 1 where shop_id = s.shop_id returning next_no - 1 into n; dp := (k->>'dep')::numeric;
  insert into web_orders(id, shop_id, number, user_id, name, phone, kind, address, lat, lng, zone, slot, comment, pay, items_total, off, fee, total, dep, dep_status, agreed, need_call)
    values (p_id, s.shop_id, n, auth.uid(), trim(me.first_name || ' ' || coalesce(me.last_name, '')), ph, case when dl then 'delivery' else 'pickup' end, case when dl then left(trim(p_data->>'address'), 300) end,
      case when dl then wn(p_data, 'lat') end, case when dl then wn(p_data, 'lng') end, case when dl then nullif(left(p_data->>'zone', 80), '') end, nullif(left(trim(p_data->>'slot'), 60), ''), nullif(left(trim(p_data->>'comment'), 500), ''), p_data->>'pay',
      (k->>'items_total')::numeric, (k->>'off')::numeric, (k->>'fee')::numeric, (k->>'total')::numeric, dp, case when dp > 0 then 'unpaid' else 'none' end, case when p_data->>'agree' = 'true' then now() end,
      c->>'confirm' = 'always' or (c->>'confirm' = 'new' and not web_trust(s.shop_id, auth.uid()))) returning * into o;
  for e in select * from jsonb_array_elements(k->'items') loop
    insert into web_order_items(order_id, product_id, name, unit, photo, qty, price, list, total) values (p_id, (e->>'id')::uuid, e->>'name', e->>'unit', e->>'photo', (e->>'qty')::numeric, (e->>'price')::numeric, (e->>'list')::numeric, (e->>'total')::numeric);
    update products set reserved = reserved + (e->>'qty')::numeric where id = (e->>'id')::uuid;
  end loop;
  perform web_event(p_id, 'new', 'Mijoz');
  update web_customers set last_seen = now() where shop_id = s.shop_id and user_id = auth.uid();
  perform act(s.shop_id, 'onlayn', 'Onlayn buyurtma #' || n || ': ' || o.name, o.total);
  perform web_push(s.shop_id, '🛒 Yangi onlayn buyurtma #' || n || E'\n' || o.name || ', ' || ph || E'\n' || fmt(o.total) || ' so''m, ' || case when dl then 'yetkazib berish' else 'olib ketadi' end || case when o.pay = 'transfer' then ', kartaga o''tkazadi' else '' end || case when dp > 0 then E'\nOldindan to''lov: ' || fmt(dp) || ' so''m' else '' end || case when me.verified then '' else E'\nRaqam tasdiqlanmagan, qo''ng''iroq qilib tekshiring' end);
  return jsonb_build_object('order', web_order_json(o, false));
end $$;
create or replace function public.web_my_orders(p_slug text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select shop_id into v from web_stores where slug = lower(p_slug); if v is null or auth.uid() is null then return '[]'; end if;
  perform web_sweep(v);
  return coalesce((select jsonb_agg(web_order_json(o, false) order by o.created_at desc) from (select * from web_orders where shop_id = v and user_id = auth.uid() order by created_at desc limit 200) o), '[]');
end $$;
create or replace function public.web_cancel(p_order uuid, p_reason text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare o web_orders; r text;
begin
  select * into o from web_orders where id = p_order and user_id = auth.uid() for update; if not found then raise exception 'Buyurtma topilmadi'; end if;
  if o.status = 'canceled' then return web_order_json(o, false); end if;
  if o.pay_status = 'paid' or o.dep_status = 'paid' or exists (select 1 from web_messages where order_id = o.id and pay_check = 'wait') then raise exception 'To''lov yuborgansiz. Bekor qilish uchun do''konga yozing'; end if;
  select web_conf(conf)->>'cancel' into r from web_stores where shop_id = o.shop_id;
  if r = 'never' or not (o.status = 'new' or (r = 'accepted' and o.status = 'accepted')) then raise exception 'Bu bosqichda buyurtmani faqat do''kon bekor qiladi. Do''konga qo''ng''iroq qiling'; end if;
  update web_orders set status = 'canceled', ended_by = 'mijoz', reason = nullif(left(trim(p_reason), 200), '') where id = o.id returning * into o;
  perform web_release(o.id); perform web_event(o.id, 'canceled', 'Mijoz', p_reason);
  perform web_push(o.shop_id, '✖️ Buyurtma #' || o.number || ' ni mijoz bekor qildi');
  return web_order_json(o, false);
end $$;

-- ============ 5b. Mijoz va do'kon suhbati, kartaga o'tkazma cheki ============
create or replace function public.web_msg_json(m public.web_messages, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'n', m.n, 'side', m.side, 'body', m.body, 'photo', m.photo, 'check', m.pay_check, 'at', m.at,
    'order', (select jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'sum', case when o.dep_status <> 'none' then o.dep else o.total end, 'status', o.status) from web_orders o where o.id = m.order_id),
    'product', (select jsonb_build_object('id', p.id, 'name', p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, ''), 'photo', p.photo_url, 'unit', p.unit, 'price', web_price(p.sell_price, w)) from products p join web_products w on w.product_id = p.id where p.id = m.product_id))
    || case when p_staff then jsonb_build_object('who', m.who) else '{}' end $$;
create or replace function public.web_msgs(p_shop uuid, p_user uuid, p_after bigint, p_before bigint, p_staff boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(web_msg_json(m, p_staff) order by m.n), '[]') from (select * from web_messages where shop_id = p_shop and user_id = p_user and n > coalesce(p_after, 0) and n < coalesce(p_before, 9223372036854775807)
    order by n desc limit case when p_after is null then 40 else 300 end) m $$;
create or replace function public.web_checks(p_shop uuid, p_user uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(id, pay_check), '{}') from (select id, pay_check from web_messages where shop_id = p_shop and user_id = p_user and pay_check is not null order by n desc limit 40) x $$;
-- Yozishning yagona yo'li. Suhbat qatori qulflanadi: xabarlar tartibi buzilmaydi
create or replace function public.web_msg_add(p_shop uuid, p_user uuid, p_id uuid, p_side text, p_who text, p_data jsonb) returns public.web_messages language plpgsql security definer set search_path = public as $$
declare m web_messages; b text := nullif(left(trim(p_data->>'body'), 2000), ''); ph text := nullif(p_data->>'photo', ''); o web_orders; pr uuid := nullif(p_data->>'product', '')::uuid; ck text;
begin
  insert into web_chats(shop_id, user_id) values (p_shop, p_user) on conflict do nothing;
  perform 1 from web_chats where shop_id = p_shop and user_id = p_user for update;
  select * into m from web_messages where id = p_id;
  if found then if m.shop_id <> p_shop or m.user_id <> p_user or m.side <> p_side then raise exception 'Ruxsat yo''q'; end if; return m; end if;
  if ph is not null and (ph not like p_shop || '/' || p_user || '/%' or not exists (select 1 from storage.objects where bucket_id = 'chat-photos' and name = ph)) then raise exception 'Rasm yuklanmadi. Qayta tanlang'; end if;
  if nullif(p_data->>'order', '') is not null then select * into o from web_orders where id = (p_data->>'order')::uuid and shop_id = p_shop and user_id = p_user; if not found then raise exception 'Buyurtma topilmadi'; end if; end if;
  if pr is not null and not exists (select 1 from web_products where product_id = pr and shop_id = p_shop) then raise exception 'Tovar topilmadi'; end if;
  if b is null and ph is null and o.id is null and pr is null then raise exception 'Xabar bo''sh'; end if;
  if p_side = 'c' then
    if (select count(*) from web_messages where shop_id = p_shop and user_id = p_user and side = 'c' and at > now() - interval '1 minute') >= 20 or (select count(*) from web_messages where shop_id = p_shop and user_id = p_user and side = 'c' and at > now() - interval '1 day') >= 300 then
      raise exception 'Juda ko''p xabar yuborildi. Birozdan keyin yozing'; end if;
    if p_data->>'check' = 'true' then
      if ph is null or o.id is null then raise exception 'Chek rasmini va buyurtmani tanlang'; end if;
      if web_due(o) > 0 then ck := 'wait'; end if;
    end if;
  end if;
  insert into web_messages(id, shop_id, user_id, side, who, body, photo, order_id, product_id, pay_check) values (p_id, p_shop, p_user, p_side, p_who, b, ph, o.id, pr, ck) returning * into m;
  update web_chats set last_n = m.n, last_at = m.at, c_seen = case when p_side = 'c' then m.n else c_seen end, s_seen = case when p_side = 's' then m.n else s_seen end where shop_id = p_shop and user_id = p_user;
  return m;
end $$;
create or replace function public.web_chat(p_slug text, p_after bigint default null, p_before bigint default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid; r jsonb; h web_chats;
begin
  select shop_id into v from web_stores where slug = lower(p_slug);
  select * into h from web_chats where shop_id = v and user_id = auth.uid();
  if not found then return '{"msgs":[],"seen":0,"checks":{}}'; end if;
  r := web_msgs(v, auth.uid(), p_after, p_before, false);
  update web_chats set c_seen = greatest(c_seen, (r->-1->>'n')::bigint) where shop_id = v and user_id = auth.uid() and c_seen < (r->-1->>'n')::bigint;
  return jsonb_build_object('msgs', r, 'seen', h.s_seen, 'checks', web_checks(v, auth.uid()));
end $$;
create or replace function public.web_chat_new(p_slug text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from web_stores s join web_chats h on h.shop_id = s.shop_id and h.user_id = auth.uid() join web_messages m on m.shop_id = h.shop_id and m.user_id = h.user_id and m.n > h.c_seen and m.side <> 'c' where s.slug = lower(p_slug) $$;
create or replace function public.web_say(p_slug text, p_id uuid, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid; me web_customers; m web_messages; fresh boolean; o web_orders; nm text;
begin
  select shop_id into v from web_stores where slug = lower(p_slug); if v is null then raise exception 'Do''kon topilmadi'; end if;
  if auth.uid() is null then raise exception 'Avval telefon raqamingizni yozing'; end if;
  if p_id is null then raise exception 'Xabar raqami yo''q'; end if;
  select * into me from web_customers where shop_id = v and user_id = auth.uid(); if not found then raise exception 'Avval ismingizni yozib, ro''yxatdan o''ting'; end if;
  if web_bar(me) is not null and not exists (select 1 from web_orders where shop_id = v and user_id = auth.uid() and (status not in ('done','canceled','rejected') or ((pay_status = 'paid' or dep_status = 'paid') and status <> 'done'))) then raise exception 'Do''kon sizdan xabar olmayapti. Sababi: %', web_bar(me); end if;
  if exists (select 1 from web_messages where id = p_id) then return web_msg_json(web_msg_add(v, auth.uid(), p_id, 'c', null, p_data), false); end if;
  fresh := not exists (select 1 from web_chats h join web_messages x on x.shop_id = h.shop_id and x.user_id = h.user_id and x.n > h.s_seen and x.side = 'c' where h.shop_id = v and h.user_id = auth.uid());
  m := web_msg_add(v, auth.uid(), p_id, 'c', null, p_data); nm := trim(me.first_name || ' ' || coalesce(me.last_name, ''));
  update web_customers set last_seen = now() where shop_id = v and user_id = auth.uid();
  -- Telegramga har xabar emas, faqat javobsiz suhbatning birinchisi boradi. To'lov cheki doim boradi
  if m.pay_check = 'wait' then select * into o from web_orders where id = m.order_id; perform web_push(v, '💳 To''lov cheki keldi: #' || o.number || ', ' || fmt(web_due(o)) || E' so''m\n' || nm || E'\nPul tushganini tekshirib, saytda tasdiqlang');
  elsif fresh then perform web_push(v, '💬 ' || nm || ': ' || coalesce(left(m.body, 300), case when m.photo is not null then 'rasm yubordi' else 'savol berdi' end)); end if;
  return web_msg_json(m, false);
end $$;

-- Do'kon tomoni
create or replace function public.web_chat_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', h.user_id, 'name', coalesce(nullif(trim(c.first_name || ' ' || coalesce(c.last_name, '')), ''), (select name from web_orders where shop_id = p_shop and user_id = h.user_id order by created_at desc limit 1), 'Mijoz'),
      'phone', coalesce(c.phone, (select phone from web_orders where shop_id = p_shop and user_id = h.user_id order by created_at desc limit 1)), 'photo', c.photo, 'blocked', coalesce(c.blocked, false), 'at', h.last_at,
      'last', (select jsonb_build_object('side', m.side, 'body', m.body, 'photo', m.photo is not null, 'check', m.pay_check, 'seen', m.n <= h.c_seen) from web_messages m where m.n = h.last_n),
      'new', (select count(*) from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.n > h.s_seen and m.side = 'c'),
      'wait', exists (select 1 from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.pay_check = 'wait')) order by h.last_at desc)
    from (select * from web_chats where shop_id = p_shop and last_n > 0 order by last_at desc limit 300) h left join web_customers c on c.shop_id = h.shop_id and c.user_id = h.user_id), '[]');
end $$;
create or replace function public.web_chat_open(p_shop uuid, p_user uuid, p_after bigint default null, p_before bigint default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; c web_customers; l web_orders;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from web_customers where shop_id = p_shop and user_id = p_user; select * into l from web_orders where shop_id = p_shop and user_id = p_user order by created_at desc limit 1;
  if c.user_id is null and l.id is null then raise exception 'Mijoz topilmadi'; end if;
  r := web_msgs(p_shop, p_user, p_after, p_before, true);
  update web_chats set s_seen = (r->-1->>'n')::bigint where shop_id = p_shop and user_id = p_user and s_seen < (r->-1->>'n')::bigint;
  return jsonb_build_object('msgs', r, 'seen', coalesce((select c_seen from web_chats where shop_id = p_shop and user_id = p_user), 0), 'checks', web_checks(p_shop, p_user),
    'user', jsonb_build_object('user_id', p_user, 'name', coalesce(nullif(trim(c.first_name || ' ' || coalesce(c.last_name, '')), ''), l.name), 'phone', coalesce(c.phone, l.phone), 'photo', c.photo, 'blocked', web_bar(c) is not null, 'gone', c.user_id is null, 'seen', c.last_seen, 'verified', coalesce(c.verified, false)),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'status', o.status, 'pay', o.pay, 'pay_status', o.pay_status, 'dep_status', o.dep_status, 'due', web_due(o), 'at', o.created_at) order by o.created_at desc) from (select * from web_orders where shop_id = p_shop and user_id = p_user order by created_at desc limit 6) o), '[]'));
end $$;
create or replace function public.web_chat_send(p_shop uuid, p_user uuid, p_id uuid, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_id is null then raise exception 'Xabar raqami yo''q'; end if;
  if not exists (select 1 from web_customers where shop_id = p_shop and user_id = p_user) then raise exception 'Mijoz hisobini o''chirgan, unga yozib bo''lmaydi'; end if;
  return web_msg_json(web_msg_add(p_shop, p_user, p_id, 's', coalesce(my_name(p_shop), 'Do''kon'), p_data), true);
end $$;
-- To'lovni faqat do'kon tasdiqlaydi: chek rasmi pul tushganini isbotlamaydi
create or replace function public.web_pay_set(p_order uuid, p_to text, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare o web_orders; t text; nt text := nullif(left(trim(p_note), 200), ''); m web_messages; d boolean; v numeric; st text;
begin
  select * into o from web_orders where id = p_order for update; if not found or not is_member(o.shop_id) then raise exception 'Buyurtma topilmadi'; end if;
  -- d: gap butun buyurtma emas, oldindan to'lov haqida
  d := o.dep_status <> 'none'; v := case when d then o.dep else o.total end; st := case when d then o.dep_status else o.pay_status end;
  if p_to = 'paid' then
    if st = 'paid' then return web_order_json(o, true); end if;
    if st <> 'unpaid' or o.status = 'done' then raise exception 'Bu buyurtma to''lovi yopilgan'; end if;
    t := case when d then 'Oldindan to''lov qabul qilindi: ' else 'To''lov qabul qilindi: ' end || fmt(v) || ' so''m';
  elsif p_to = 'no' then
    if not exists (select 1 from web_messages where order_id = o.id and pay_check = 'wait') then raise exception 'Tekshiriladigan chek yo''q'; end if;
    t := 'Chek tasdiqlanmadi' || coalesce(': ' || nt, '. Pul hali tushmagan');
  elsif p_to = 'unpaid' then
    if st <> 'paid' or o.status = 'done' then raise exception 'Bu to''lovni bekor qilib bo''lmaydi'; end if;
    t := 'To''lov tasdig''i bekor qilindi' || coalesce(': ' || nt, '');
  elsif p_to = 'refunded' then
    if st <> 'paid' or o.status not in ('canceled','rejected') then raise exception 'Faqat bekor bo''lgan buyurtma puli qaytariladi'; end if;
    t := 'Pul qaytarildi: ' || fmt(v) || ' so''m';
  elsif p_to = 'kept' then
    if o.dep_status <> 'paid' or o.status <> 'canceled' then raise exception 'Faqat mijoz olmagan buyurtmaning oldindan to''lovi ushlab qolinadi'; end if;
    if not is_owner(o.shop_id) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
    t := 'Oldindan to''lov qaytarilmaydi: ' || fmt(v) || ' so''m' || coalesce('. ' || nt, '');
  elsif p_to = 'waive' then
    if o.dep_status <> 'unpaid' or o.status in ('done','canceled','rejected') then raise exception 'Kutilayotgan oldindan to''lov yo''q'; end if;
    t := 'Do''kon oldindan to''lovsiz qabul qildi';
  else raise exception 'Noto''g''ri tanlov'; end if;
  if p_to = 'waive' then update web_orders set dep = 0, dep_status = 'none' where id = o.id returning * into o;
  elsif p_to <> 'no' and d then update web_orders set dep_status = p_to where id = o.id returning * into o;
  elsif p_to <> 'no' then update web_orders set pay_status = p_to where id = o.id returning * into o; end if;
  if p_to in ('paid','no','waive') then update web_messages set pay_check = case when p_to = 'paid' then 'ok' else 'no' end where order_id = o.id and pay_check = 'wait'; end if;
  perform act(o.shop_id, 'onlayn', 'Buyurtma #' || o.number || '. ' || t, v);
  if exists (select 1 from web_customers where shop_id = o.shop_id and user_id = o.user_id) then m := web_msg_add(o.shop_id, o.user_id, gen_random_uuid(), 'x', coalesce(my_name(o.shop_id), 'Do''kon'), jsonb_build_object('body', t, 'order', o.id)); end if;
  return web_order_json(o, true);
end $$;

-- ============ 6. Do'kon tomoni ============
create or replace function public.web_admin(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s web_stores; i jsonb := pay_info();
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into s from web_stores where shop_id = p_shop;
  return jsonb_build_object('price', wn(i, 'web_price', 20), 'trial_days', wn(i, 'web_trial', 7), 'rate', wn(i, 'rate', 0), 'state', case when s.shop_id is null then 'none' else web_state(s) end,
    'pending', exists (select 1 from shop_requests where shop_id = p_shop and kind = 'web' and status = 'pending'),
    'store', case when s.shop_id is not null then to_jsonb(s) || jsonb_build_object('conf', web_conf(s.conf)) end,
    'payments', case when is_owner(p_shop) then coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'months', r.amount, 'sum', r.sum, 'status', r.status, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc) from shop_requests r where r.shop_id = p_shop and r.kind = 'web'), '[]') else '[]'::jsonb end);
end $$;
create or replace function public.web_start(p_shop uuid, p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare sh shops%rowtype; b text; v text; n int := 1; d numeric;
begin
  if not is_owner(p_shop) then raise exception 'Onlayn do''konni faqat do''kon egasi yoqadi'; end if;
  select * into sh from shops where id = p_shop for update;
  if sh.blocked or sh.paid_until < tk_today() then raise exception 'Avval asosiy tarif muddatini uzaytiring'; end if;
  if exists (select 1 from web_stores where shop_id = p_shop) then return web_admin(p_shop); end if;
  b := web_slugify(coalesce(nullif(trim(p_name), ''), sh.name)); if length(b) < 3 then b := 'dokon-' || b; end if; v := b;
  while v = 'namuna' or exists (select 1 from web_stores where slug = v) loop n := n + 1; v := b || '-' || n; end loop;
  d := wn(pay_info(), 'web_trial', 7);
  insert into web_stores(shop_id, slug, name, phone, address, logo, trial_from, trial_until)
    values (p_shop, v, left(coalesce(nullif(trim(p_name), ''), sh.name), 80), sh.phone, sh.address, case when sh.settings->>'logo' ~* '^https?://' then sh.settings->>'logo' end, now(), now() + d * interval '1 day');
  insert into web_log(shop_id, shop_name, who, what, note) values (p_shop, sh.name, auth.uid(), 'Sinov boshlandi', d || ' kun');
  perform act(p_shop, 'onlayn', 'Onlayn do''kon yoqildi: ' || d || ' kun bepul sinov');
  return web_admin(p_shop);
end $$;
create or replace function public.web_save(p_shop uuid, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare s web_stores; c jsonb; v text; e jsonb; z jsonb := '[]'; b jsonb := '[]'; soc jsonb := '{}'; k text; h jsonb := '{}'; x text;
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi o''zgartiradi'; end if;
  select * into s from web_stores where shop_id = p_shop for update; if not found then raise exception 'Avval onlayn do''konni yoqing'; end if;
  if p_data ? 'slug' then
    v := lower(trim(p_data->>'slug'));
    if v !~ '^[a-z0-9](-?[a-z0-9])+$' or length(v) not between 3 and 40 then raise exception 'Havola faqat lotin harfi, raqam va chiziqchadan iborat bo''lsin, kamida 3 ta belgi'; end if;
    if v = 'namuna' or exists (select 1 from web_stores where slug = v and shop_id <> p_shop) then raise exception 'Bu havola band. Boshqasini yozing'; end if;
    s.slug := v;
  end if;
  if p_data ? 'name' then s.name := left(trim(p_data->>'name'), 80); if s.name = '' then raise exception 'Do''kon nomini yozing'; end if; end if;
  if p_data ? 'logo' then s.logo := web_url(p_data->>'logo'); end if;
  if p_data ? 'banner' then s.banner := web_url(p_data->>'banner'); end if;
  if p_data ? 'about' then s.about := nullif(left(trim(p_data->>'about'), 1000), ''); end if;
  if p_data ? 'phone' then s.phone := nullif(left(trim(p_data->>'phone'), 30), ''); end if;
  if p_data ? 'address' then s.address := nullif(left(trim(p_data->>'address'), 300), ''); end if;
  if p_data ? 'lat' then s.lat := wn(p_data, 'lat'); s.lng := wn(p_data, 'lng'); if s.lat not between -90 and 90 or s.lng not between -180 and 180 then raise exception 'Joylashuv noto''g''ri'; end if; end if;
  if p_data ? 'color' then s.color := p_data->>'color'; end if;
  if p_data ? 'welcome' then s.welcome := coalesce(nullif(left(trim(p_data->>'welcome'), 60), ''), 'Xush kelibsiz!'); end if;
  if p_data ? 'closed' then s.closed := (p_data->>'closed')::boolean; s.close_note := nullif(left(trim(p_data->>'close_note'), 200), ''); end if;
  if p_data ? 'hours' then
    for k in select jsonb_object_keys(p_data->'hours') loop
      e := p_data->'hours'->k; if k !~ '^[1-7]$' then continue; end if;
      if coalesce(e->>0, '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or coalesce(e->>1, '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or e->>0 >= e->>1 then raise exception 'Ish vaqti noto''g''ri: ochilish yopilishdan oldin bo''lsin'; end if;
      h := h || jsonb_build_object(k, jsonb_build_array(e->>0, e->>1));
    end loop; s.hours := h;
  end if;
  if p_data ? 'social' then
    foreach k in array array['telegram','instagram','facebook','youtube'] loop x := web_url(p_data->'social'->>k); if x is not null then soc := soc || jsonb_build_object(k, x); end if; end loop; s.social := soc;
  end if;
  if p_data ? 'banners' then
    if jsonb_array_length(p_data->'banners') > 12 then raise exception 'Ko''pi bilan 12 ta reklama'; end if;
    for e in select * from jsonb_array_elements(p_data->'banners') loop b := b || (jsonb_build_object('photo', web_url(e->>'photo'), 'title', left(coalesce(e->>'title', ''), 80), 'text', left(coalesce(e->>'text', ''), 140), 'cat', nullif(left(e->>'cat', 60), ''), 'product', nullif(left(e->>'product', 40), ''))
      || jsonb_strip_nulls(jsonb_build_object('place', case when e->>'place' in ('katta','kichik','panel') then e->>'place' end, 'look', case when e->>'look' ~ '^[a-z]{2,12}$' then e->>'look' end, 'until', case when e->>'until' ~ '^\d{4}-\d\d-\d\d$' then e->>'until' end,
        'items', (select jsonb_agg(i) from (select i from jsonb_array_elements_text(case when jsonb_typeof(e->'items') = 'array' then e->'items' else '[]' end) i where i ~ '^[0-9a-f-]{36}$' limit 12) q)))); end loop; s.banners := b;
  end if;
  if p_data ? 'conf' then
    c := web_conf(s.conf);
    foreach k in array array['pickup','delivery','cash','card','transfer','login_first','ads_auto'] loop if p_data->'conf' ? k then c := c || jsonb_build_object(k, (p_data->'conf'->>k)::boolean); end if; end loop;
    foreach k in array array['fee','free_from','min_order','max_km','prep_min','max_pending','expire_hours','dep_pct','dep_from'] loop
      if p_data->'conf' ? k then if wn(p_data->'conf', k, 0) not between 0 and 1000000000 then raise exception 'Son noto''g''ri'; end if; c := c || jsonb_build_object(k, wn(p_data->'conf', k, 0)); end if; end loop;
    c := c || jsonb_build_object('max_pending', greatest(1, wn(c, 'max_pending', 3)), 'expire_hours', least(720, greatest(1, wn(c, 'expire_hours', 24))), 'dep_pct', least(100, greatest(5, wn(c, 'dep_pct', 20))));
    if p_data->'conf'->>'season' in ('auto','off') then c := c || jsonb_build_object('season', p_data->'conf'->>'season'); end if;
    if p_data->'conf'->>'dep_for' in ('off','new','all') then c := c || jsonb_build_object('dep_for', p_data->'conf'->>'dep_for'); end if;
    if p_data->'conf'->>'photo' in ('off','ask','must') then c := c || jsonb_build_object('photo', p_data->'conf'->>'photo'); end if;
    if p_data->'conf'->>'cancel' in ('new','accepted','never') then c := c || jsonb_build_object('cancel', p_data->'conf'->>'cancel'); end if;
    if p_data->'conf'->>'confirm' in ('new','always','off') then c := c || jsonb_build_object('confirm', p_data->'conf'->>'confirm'); end if;
    if p_data->'conf' ? 'zones' then
      if jsonb_array_length(p_data->'conf'->'zones') > 40 then raise exception 'Ko''pi bilan 40 ta hudud'; end if;
      for e in select * from jsonb_array_elements(p_data->'conf'->'zones') loop
        if coalesce(trim(e->>'name'), '') = '' or wn(e, 'fee', 0) < 0 then raise exception 'Hudud nomi va narxini yozing'; end if;
        z := z || jsonb_build_object('name', left(trim(e->>'name'), 80), 'fee', wn(e, 'fee', 0)); end loop;
      c := c || jsonb_build_object('zones', z);
    end if;
    if not ((c->>'pickup')::boolean or (c->>'delivery')::boolean) then raise exception 'Olib ketish yoki yetkazishdan kamida bittasi yoqiq bo''lsin'; end if;
    if p_data->'conf' ? 'card_no' then c := c || jsonb_build_object('card_no', left(regexp_replace(coalesce(p_data->'conf'->>'card_no', ''), '\D', '', 'g'), 19)); end if;
    if p_data->'conf' ? 'card_name' then c := c || jsonb_build_object('card_name', left(trim(coalesce(p_data->'conf'->>'card_name', '')), 60)); end if;
    if ((c->>'transfer')::boolean or c->>'dep_for' <> 'off') and (length(c->>'card_no') <> 16 or c->>'card_name' = '') then raise exception 'Karta raqami 16 xonali bo''lsin va egasining ismi yozilsin'; end if;
    if not ((c->>'cash')::boolean or (c->>'card')::boolean or (c->>'transfer')::boolean) then raise exception 'Kamida bitta to''lov turi yoqiq bo''lsin'; end if;
    s.conf := c;
  end if;
  update web_stores set slug = s.slug, name = s.name, logo = s.logo, banner = s.banner, about = s.about, phone = s.phone, address = s.address, lat = s.lat, lng = s.lng, color = s.color, welcome = s.welcome,
    hours = s.hours, social = s.social, conf = s.conf, banners = s.banners, closed = s.closed, close_note = s.close_note where shop_id = p_shop;
  return web_admin(p_shop);
end $$;
create or replace function public.web_items(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(to_jsonb(w) - 'shop_id') from web_products w where w.shop_id = p_shop), '[]');
end $$;
create or replace function public.web_publish(p_shop uuid, p_ids jsonb, p_on boolean) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
  if not exists (select 1 from web_stores where shop_id = p_shop) then raise exception 'Avval onlayn do''konni yoqing'; end if;
  insert into web_products(product_id, shop_id, on_sale, published_at) select id, shop_id, p_on, case when p_on then now() end from products
    where shop_id = p_shop and not archived and id in (select x::uuid from jsonb_array_elements_text(p_ids) x) and (not p_on or sell_price > 0)
    on conflict (product_id) do update set on_sale = p_on, published_at = case when p_on then coalesce(web_products.published_at, now()) else web_products.published_at end;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.web_item_save(p_shop uuid, p_product uuid, p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
declare base numeric; ph jsonb := '[]'; u text;
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
  select sell_price into base from products where id = p_product and shop_id = p_shop and not archived; if not found then raise exception 'Mahsulot topilmadi'; end if;
  if wn(p_data, 'price') <= 0 or wn(p_data, 'off_price') <= 0 or wn(p_data, 'max_qty') <= 0 then raise exception 'Narx va son noldan katta bo''lsin'; end if;
  if wn(p_data, 'off_price') >= coalesce(wn(p_data, 'price'), base) then raise exception 'Chegirmali narx asosiy narxdan arzon bo''lsin'; end if;
  if jsonb_array_length(coalesce(p_data->'photos', '[]')) > 8 then raise exception 'Ko''pi bilan 8 ta rasm'; end if;
  for u in select jsonb_array_elements_text(coalesce(p_data->'photos', '[]')) loop ph := ph || to_jsonb(web_url(u)); end loop;
  insert into web_products(product_id, shop_id, on_sale, price, off_price, off_until, about, photos, featured, max_qty, published_at)
    values (p_product, p_shop, coalesce((p_data->>'on_sale')::boolean, false), wn(p_data, 'price'), wn(p_data, 'off_price'), nullif(p_data->>'off_until', '')::date, nullif(left(trim(p_data->>'about'), 2000), ''), ph, coalesce((p_data->>'featured')::boolean, false), wn(p_data, 'max_qty'), now())
    on conflict (product_id) do update set on_sale = excluded.on_sale, price = excluded.price, off_price = excluded.off_price, off_until = excluded.off_until, about = excluded.about, photos = excluded.photos, featured = excluded.featured, max_qty = excluded.max_qty, published_at = coalesce(web_products.published_at, now());
end $$;

create or replace function public.web_poll(p_shop uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if not exists (select 1 from web_stores where shop_id = p_shop) then return null; end if;
  perform web_sweep(p_shop);
  return (select jsonb_build_object('chat', (select count(*) from web_chats h where h.shop_id = p_shop and exists (select 1 from web_messages m where m.shop_id = p_shop and m.user_id = h.user_id and m.n > h.s_seen and m.side = 'c')),
    'msg', (select jsonb_build_object('n', m.n, 'user_id', m.user_id, 'name', coalesce((select trim(c.first_name || ' ' || coalesce(c.last_name, '')) from web_customers c where c.shop_id = p_shop and c.user_id = m.user_id), 'Mijoz'), 'body', left(m.body, 140), 'photo', m.photo is not null, 'check', m.pay_check = 'wait', 'at', m.at)
      from web_messages m join web_chats h on h.shop_id = m.shop_id and h.user_id = m.user_id where m.shop_id = p_shop and m.side = 'c' and m.n > h.s_seen order by m.n desc limit 1),
    'new', count(*) filter (where status = 'new'), 'open', count(*), 'last', (select jsonb_build_object('id', o.id, 'number', o.number, 'name', o.name, 'total', o.total, 'kind', o.kind, 'at', o.created_at, 'items', (select count(*) from web_order_items where order_id = o.id))
    from web_orders o where o.shop_id = p_shop and o.status = 'new' order by o.created_at desc limit 1)) from web_orders where shop_id = p_shop and status not in ('done','canceled','rejected'));
end $$;
create or replace function public.web_orders_list(p_shop uuid, p_open boolean, p_before timestamptz default null) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  perform web_sweep(p_shop);
  return coalesce((select jsonb_agg(web_order_json(o, true) order by o.created_at desc) from (select * from web_orders where shop_id = p_shop and (status not in ('done','canceled','rejected')) = p_open and created_at < coalesce(p_before, 'infinity') order by created_at desc limit case when p_open then 500 else 50 end) o), '[]');
end $$;
create or replace function public.web_order_step(p_order uuid, p_to text, p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path = public as $$
declare o web_orders; good boolean; nt text := nullif(left(trim(p_data->>'reason'), 200), '');
begin
  select * into o from web_orders where id = p_order for update; if not found or not is_member(o.shop_id) then raise exception 'Buyurtma topilmadi'; end if;
  if o.status = p_to then return web_order_json(o, true); end if;
  good := case p_to when 'accepted' then o.status = 'new' when 'rejected' then o.status = 'new' when 'preparing' then o.status = 'accepted' when 'ready' then o.status in ('accepted','preparing')
    when 'delivering' then o.status = 'ready' and o.kind = 'delivery' when 'canceled' then o.status in ('accepted','preparing','ready','delivering') else false end;
  if not good then raise exception 'Buyurtma holati allaqachon o''zgargan. Ro''yxatni yangilang'; end if;
  if p_to = 'accepted' and o.need_call and coalesce(p_data->>'called', '') <> 'true' then raise exception 'Avval mijozga qo''ng''iroq qilib, buyurtmani tasdiqlating'; end if;
  if p_to = 'accepted' and o.dep_status = 'unpaid' then raise exception 'Oldindan to''lov hali tushmagan. Pul tushganini belgilang yoki «Oldindan to''lovsiz qabul qilish»ni tanlang'; end if;
  if p_to in ('rejected','canceled') and nt is null then raise exception 'Sababini yozing: mijoz uni ko''radi'; end if;
  update web_orders set status = p_to, reason = case when p_to in ('rejected','canceled') then nt else reason end, ended_by = case when p_to in ('rejected','canceled') then 'dokon' end,
    no_show = p_to = 'canceled' and coalesce((p_data->>'no_show')::boolean, false),
    eta = case when wn(p_data, 'eta_min') > 0 then now() + least(wn(p_data, 'eta_min'), 20160) * interval '1 minute' else eta end where id = o.id returning * into o;
  if p_to in ('rejected','canceled') then perform web_release(o.id); end if;
  perform web_event(o.id, p_to, coalesce(my_name(o.shop_id), 'Do''kon'), nt);
  return web_order_json(o, true);
end $$;
-- Topshirildi: band tovar bo'shatilib, shu zahoti oddiy savdo yoziladi. Savdo raqami = buyurtma raqami, shuning uchun faqat bir marta
create or replace function public.web_order_done(p_order uuid, p_method text, p_due date default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare o web_orders; it jsonb; c uuid; r jsonb; m text := p_method; d numeric := 0; di numeric; ri numeric; rf numeric;
begin
  select * into o from web_orders where id = p_order for update; if not found or not is_member(o.shop_id) then raise exception 'Buyurtma topilmadi'; end if;
  if o.status = 'done' then return web_order_json(o, true); end if;
  if o.status not in ('ready','delivering') then raise exception 'Avval buyurtmani tayyor deb belgilang'; end if;
  if o.dep_status = 'paid' then d := o.dep; end if;
  if o.pay_status = 'paid' or d >= o.total then m := 'card'; end if;
  if m not in ('cash','card','debt') then raise exception 'To''lov turini tanlang'; end if;
  if m = 'debt' and not is_owner(o.shop_id) then raise exception 'Onlayn buyurtmani qarzga faqat do''kon egasi beradi'; end if;
  select contact_id into c from web_customers where shop_id = o.shop_id and user_id = o.user_id;
  if c is null or not exists (select 1 from contacts where id = c and shop_id = o.shop_id) then
    select id into c from contacts where shop_id = o.shop_id and kind = 'customer' and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(o.phone, '\D', '', 'g'), 9) order by created_at limit 1;
    if c is null then insert into contacts(shop_id, kind, name, phone, address) values (o.shop_id, 'customer', o.name, o.phone, o.address) returning id into c; end if;
    update web_customers set contact_id = c where shop_id = o.shop_id and user_id = o.user_id;
  end if;
  select jsonb_agg(jsonb_build_object('product_id', product_id, 'qty', qty, 'price', price) order by product_id) into it from web_order_items where order_id = o.id;
  perform lock_products(o.shop_id, it); perform web_release(o.id);
  -- Oldindan to'langan qismi kartaga, qolgani mijoz hozir bergan usulda yoziladi: avval tovarga, ortgani yetkazishga
  di := least(d, o.items_total); ri := o.items_total - di; rf := o.fee - (d - di);
  r := create_sale(o.shop_id, it, case when di = 0 or m = 'card' then m when ri = 0 then 'card' else 'mix' end, c, null, case when di > 0 and ri > 0 and m <> 'card' then jsonb_build_object('card', di, 'cash', case when m = 'cash' then ri else 0 end, 'debt', case when m = 'debt' then ri else 0 end) end,
    0, case when m = 'debt' then coalesce(p_due, tk_today() + 30) end, 'Onlayn buyurtma #' || o.number, o.id);
  if o.fee > 0 then
    insert into sale_items(sale_id, product_id, name, unit, qty, price, buy_price, total) values (o.id, null, 'Yetkazib berish', 'dona', 1, o.fee, 0, o.fee);
    update sales set total = total + o.fee, pay_cash = pay_cash + case when m = 'cash' then rf else 0 end, pay_card = pay_card + (o.fee - rf) + case when m = 'card' then rf else 0 end, pay_debt = pay_debt + case when m = 'debt' then rf else 0 end,
      due_on = case when m = 'debt' and rf > 0 then coalesce(due_on, p_due, tk_today() + 30) else due_on end where id = o.id;
    update sales set pay_method = case when (pay_cash > 0)::int + (pay_card > 0)::int + (pay_debt > 0)::int > 1 then 'mix' when pay_card > 0 then 'card' when pay_debt > 0 then 'debt' else 'cash' end where id = o.id;
    if m = 'debt' then update contacts set balance = balance + rf where id = c; end if;
    perform act(o.shop_id, 'onlayn', 'Yetkazib berish haqi, buyurtma #' || o.number, o.fee);
  end if;
  update web_orders set status = 'done', done_at = now(), sale_id = o.id, pay_status = case when m = 'debt' then 'debt' else 'paid' end where id = o.id returning * into o;
  perform web_event(o.id, 'done', coalesce(my_name(o.shop_id), 'Do''kon'));
  return web_order_json(o, true);
end $$;
create or replace function public.web_customers_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(x order by x.last_seen desc) from (select c.user_id, c.first_name, c.last_name, c.phone, c.photo, c.address, c.note, c.verified, web_bar(c) is not null blocked, web_bar(c) block_reason, c.created_at, c.last_seen,
      count(o.id) orders, count(o.id) filter (where o.status = 'done') done, count(o.id) filter (where o.status = 'canceled') canceled, count(o.id) filter (where o.no_show) no_show, coalesce(sum(o.total) filter (where o.status = 'done'), 0) spent
    from web_customers c left join web_orders o on o.shop_id = c.shop_id and (o.user_id = c.user_id or o.phone = c.phone) where c.shop_id = p_shop group by c.shop_id, c.user_id) x), '[]');
end $$;
create or replace function public.web_customer_set(p_shop uuid, p_user uuid, p_note text, p_blocked boolean, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
  if p_blocked and coalesce(trim(p_reason), '') = '' then raise exception 'Cheklash sababini yozing: mijoz uni ko''radi'; end if;
  update web_customers set note = nullif(left(trim(p_note), 500), ''), blocked = p_blocked, block_reason = case when p_blocked then left(trim(p_reason), 200) end where shop_id = p_shop and user_id = p_user;
  if not found then raise exception 'Mijoz topilmadi'; end if;
  -- Cheklov olinganda shu raqamdagi boshqa hisob ham ochiladi, aks holda mijoz baribir kira olmaydi
  if not p_blocked then update web_customers x set blocked = false, block_reason = null from web_customers c where c.shop_id = p_shop and c.user_id = p_user and not c.verified and x.shop_id = p_shop and x.phone = c.phone and x.blocked; end if;
end $$;
create or replace function public.web_stats(p_shop uuid, p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner(p_shop) then raise exception 'Statistikani faqat do''kon egasi ko''radi'; end if;
  return (with o as (select * from web_orders where shop_id = p_shop and created_at >= p_from and created_at < p_to),
    -- Tushum savdo yozuvidan olinadi: keyin qaytarilgan tovar ayirilgan bo'ladi
    d as (select w.*, case when s.returned_at is null then coalesce(s.total, w.total) else 0 end net from web_orders w left join sales s on s.id = w.sale_id where w.shop_id = p_shop and w.status = 'done' and w.done_at >= p_from and w.done_at < p_to),
    v as (select day, visitor from web_visits where shop_id = p_shop and day >= (p_from at time zone 'Asia/Tashkent')::date and day <= ((p_to - interval '1 second') at time zone 'Asia/Tashkent')::date)
    select jsonb_build_object('visitors', (select count(distinct visitor) from v), 'orders', (select count(*) from o), 'buyers', (select count(distinct user_id) from o), 'done', (select count(*) from d), 'canceled', (select count(*) from o where status in ('canceled','rejected')),
      'revenue', (select coalesce(sum(net), 0) from d), 'delivery', (select coalesce(sum(fee), 0) from d where net > 0),
      'returning', (select count(distinct user_id) from d where exists (select 1 from web_orders x where x.shop_id = p_shop and x.user_id = d.user_id and x.status = 'done' and x.done_at < d.done_at)),
      'top', (select coalesce(jsonb_agg(t order by t.sum desc), '[]') from (select i.name, i.unit, sum(i.qty) qty, sum(i.total) sum from sale_items i join d on d.sale_id = i.sale_id where i.product_id is not null and i.qty > 0 and d.net > 0 group by 1, 2 order by 4 desc limit 10) t),
      'days', (select coalesce(jsonb_agg(jsonb_build_object('day', g::date, 'orders', (select count(*) from o where (created_at at time zone 'Asia/Tashkent')::date = g::date), 'revenue', (select coalesce(sum(net), 0) from d where (done_at at time zone 'Asia/Tashkent')::date = g::date), 'visitors', (select count(*) from v where day = g::date)) order by g), '[]')
        from generate_series((p_from at time zone 'Asia/Tashkent')::date, least(((p_to - interval '1 second') at time zone 'Asia/Tashkent')::date, tk_today()), interval '1 day') g)));
end $$;

-- ============ 7. Obuna ============
create or replace function public.web_sum(p_months int) returns numeric language sql stable security definer set search_path = public as $$
  select round(wn(pay_info(), 'web_price', 20) * p_months * wn(pay_info(), 'rate', 0) / 100) * 100 $$;
create or replace function public.web_sub_request(p_shop uuid, p_months int, p_photo text) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; s numeric;
begin
  if not is_owner(p_shop) then raise exception 'To''lovni faqat do''kon egasi yuboradi'; end if;
  perform 1 from web_stores where shop_id = p_shop for update; if not found then raise exception 'Avval onlayn do''konni yoqing'; end if;
  if p_months not in (1,3,6,12) then raise exception 'Noto''g''ri tanlov'; end if;
  if p_photo is null or split_part(p_photo, '/', 1) <> p_shop::text then raise exception 'Chek rasmini yuklang'; end if;
  if exists (select 1 from shop_requests where shop_id = p_shop and kind = 'web' and status = 'pending') then raise exception 'Chek allaqachon yuborilgan. Admin javobini kuting'; end if;
  s := web_sum(p_months); if coalesce(s, 0) <= 0 then raise exception 'Narx hali belgilanmagan. Admin bilan bog''laning'; end if;
  insert into shop_requests(shop_id, kind, amount, sum, photo, created_by) values (p_shop, 'web', p_months, s, p_photo, auth.uid()) returning id into v;
  return v;
end $$;
create or replace function public.web_sub_cancel(p_shop uuid, p_cancel boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
  update web_stores set canceled_at = case when p_cancel then now() end where shop_id = p_shop;
  insert into web_log(shop_id, shop_name, who, what) select id, name, auth.uid(), case when p_cancel then 'Ega obunani to''xtatdi' else 'Ega obunani davom ettirdi' end from shops where id = p_shop;
  return web_admin(p_shop);
end $$;
-- Qolgan sinov yoki to'langan kunlar yo'qolmaydi: muddat ustiga qo'shiladi
create or replace function public.web_extend(p_shop uuid, p_add interval) returns void language sql security definer set search_path = public as $$
  update web_stores set paid_until = greatest(now(), paid_until, trial_until) + p_add, canceled_at = null where shop_id = p_shop $$;

do $wrap$
declare src text; f record;
begin
  for f in select * from (values ('admin_decide','uuid,boolean,text'),('backup_shop','uuid'),('restore_shop','uuid,jsonb'),('tg_tick','')) x(n, a) loop
    select prosrc into src from pg_proc where oid = to_regprocedure('public.' || f.n || '(' || f.a || ')');
    -- Fayl qayta ishga tushsa, o'rami o'ramga o'ralmaydi
    if src is not null and position(f.n || '_1(' in src) = 0 then
      execute 'drop function if exists public.' || f.n || '_1(' || f.a || ')'; execute 'alter function public.' || f.n || '(' || f.a || ') rename to ' || f.n || '_1';
    end if;
  end loop;
end $wrap$;
create or replace function public.admin_decide(p_req uuid, p_ok boolean, p_reason text default null) returns void language plpgsql security definer set search_path = public as $$
declare r shop_requests%rowtype;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  select * into r from shop_requests where id = p_req for update;
  if r.kind is distinct from 'web' then perform admin_decide_1(p_req, p_ok, p_reason); return; end if;
  if r.status <> 'pending' then raise exception 'So''rov topilmadi yoki allaqachon ko''rib chiqilgan'; end if;
  if p_ok then perform web_extend(r.shop_id, r.amount * interval '1 month'); end if;
  update shop_requests set status = case when p_ok then 'approved' else 'rejected' end, reason = nullif(trim(p_reason), ''), decided_at = now() where id = p_req;
  insert into web_log(shop_id, shop_name, who, what, note) select id, name, auth.uid(), case when p_ok then 'To''lov tasdiqlandi' else 'To''lov rad etildi' end, r.amount || ' oy, ' || fmt(r.sum) || ' so''m' || coalesce('. ' || nullif(trim(p_reason), ''), '') from shops where id = r.shop_id;
end $$;
-- Sozlama saqlanganda boshqa kalitlar yo'qolmaydi
create or replace function public.admin_set_settings(p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  if least((p_data->>'p1')::numeric, (p_data->>'p2')::numeric, (p_data->>'p3')::numeric) <= 0 then raise exception 'Narxlarni kiriting'; end if;
  update app_settings set data = data || (p_data - 'web_price' - 'web_trial') where id = 1;
end $$;
create or replace function public.web_admin_price(p_price numeric, p_trial int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000 or p_trial is null or p_trial not between 1 and 90 then raise exception 'Narx yoki sinov kuni noto''g''ri'; end if;
  update app_settings set data = data || jsonb_build_object('web_price', p_price, 'web_trial', p_trial) where id = 1;
  insert into web_log(who, what, note) values (auth.uid(), 'Narx o''zgardi', p_price::float8 || ' $ / oy, sinov ' || p_trial || ' kun');
end $$;
create or replace function public.web_admin_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent';
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  return jsonb_build_object('price', wn(pay_info(), 'web_price', 20), 'trial', wn(pay_info(), 'web_trial', 7), 'shops', (select count(*) from shops),
    'month', (select coalesce(sum(sum), 0) from shop_requests where kind = 'web' and status = 'approved' and decided_at >= m0),
    'stores', coalesce((select jsonb_agg(jsonb_build_object('shop_id', s.shop_id, 'slug', s.slug, 'name', s.name, 'shop', h.name, 'phone', (select phone from members where shop_id = s.shop_id and role = 'owner' limit 1), 'state', web_state(s), 'closed', s.closed, 'canceled', s.canceled_at is not null,
      'trial_from', s.trial_from, 'trial_until', s.trial_until, 'paid_until', s.paid_until, 'suspend_note', s.suspend_note, 'orders', (select count(*) from web_orders where shop_id = s.shop_id),
      'paid', (select coalesce(sum(sum), 0) from shop_requests where shop_id = s.shop_id and kind = 'web' and status = 'approved')) order by s.created_at desc) from web_stores s join shops h on h.id = s.shop_id), '[]'),
    'payments', coalesce((select jsonb_agg(x) from (select r.id, h.name shop, r.amount months, r.sum, r.status, r.created_at at from shop_requests r join shops h on h.id = r.shop_id where r.kind = 'web' order by r.created_at desc limit 200) x), '[]'),
    'log', coalesce((select jsonb_agg(x) from (select l.id, l.shop_name shop, l.shop_id, l.what, l.note, l.at, coalesce((select full_name from members where user_id = l.who limit 1), 'Tizim') who from web_log l order by l.id desc limit 200) x), '[]'));
end $$;
-- Hamma admin amali jurnalga yoziladi. paid = true bo'lsa, qo'lda olingan pul to'lovlar tarixiga tushadi
create or replace function public.web_admin_act(p_shop uuid, p_act text, p_data jsonb default '{}') returns void language plpgsql security definer set search_path = public as $$
declare nm text; nt text := nullif(left(trim(p_data->>'note'), 200), ''); m int := wn(p_data, 'months', 0); d int := wn(p_data, 'days', 0); s numeric;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  select h.name into nm from web_stores w join shops h on h.id = w.shop_id where w.shop_id = p_shop for update of w; if not found then raise exception 'Onlayn do''kon topilmadi'; end if;
  if p_act = 'extend' then
    if m not between 0 and 36 or d not between 0 and 365 or m + d = 0 then raise exception 'Muddatni tanlang'; end if;
    perform web_extend(p_shop, m * interval '1 month' + d * interval '1 day');
    if coalesce((p_data->>'paid')::boolean, false) then
      s := coalesce(wn(p_data, 'sum'), web_sum(m)); if coalesce(s, 0) <= 0 or m = 0 then raise exception 'To''langan summa va oyni yozing'; end if;
      insert into shop_requests(shop_id, kind, amount, sum, status, decided_at, created_by, reason) values (p_shop, 'web', m, s, 'approved', now(), auth.uid(), nt);
    end if;
    nt := concat_ws(', ', case when m > 0 then m || ' oy' end, case when d > 0 then d || ' kun' end, case when s is not null then fmt(s) || ' so''m olindi' else 'to''lovsiz' end, nt);
  elsif p_act = 'suspend' then if nt is null then raise exception 'Sababini yozing'; end if; update web_stores set suspended = true, suspend_note = nt where shop_id = p_shop;
  elsif p_act = 'restore' then update web_stores set suspended = false, suspend_note = null where shop_id = p_shop;
  else raise exception 'Noma''lum amal'; end if;
  insert into web_log(shop_id, shop_name, who, what, note) values (p_shop, nm, auth.uid(), case p_act when 'extend' then 'Muddat uzaytirildi' when 'suspend' then 'To''xtatildi' else 'Qayta yoqildi' end, nt);
end $$;

-- To'lov tizimi ulanganda server funksiyasi chaqiradi (Click, Payme). Brauzerdan chaqirib bo'lmaydi
create or replace function public.web_order_paid(p_order uuid, p_provider text, p_ref text, p_amount numeric) returns boolean language plpgsql security definer set search_path = public as $$
declare o web_orders;
begin
  select * into o from web_orders where id = p_order for update; if not found then raise exception 'Buyurtma topilmadi'; end if;
  if p_amount is distinct from o.total then raise exception 'Summa mos emas'; end if;
  insert into web_payments(provider, ref, shop_id, order_id, amount) values (p_provider, p_ref, o.shop_id, o.id, p_amount) on conflict do nothing;
  if not found then return false; end if;
  if o.status in ('canceled','rejected') or o.pay_status <> 'unpaid' then raise exception 'Buyurtma yopilgan yoki to''langan'; end if;
  update web_orders set pay_status = 'paid', pay = 'online' where id = o.id; return true;
end $$;
create or replace function public.web_sub_paid(p_shop uuid, p_months int, p_provider text, p_ref text, p_amount numeric) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_months not in (1,3,6,12) or p_amount is distinct from web_sum(p_months) then raise exception 'Summa mos emas'; end if;
  insert into web_payments(provider, ref, shop_id, months, amount) values (p_provider, p_ref, p_shop, p_months, p_amount) on conflict do nothing;
  if not found then return false; end if;
  perform web_extend(p_shop, p_months * interval '1 month');
  insert into shop_requests(shop_id, kind, amount, sum, status, decided_at, reason) values (p_shop, 'web', p_months, p_amount, 'approved', now(), p_provider || ' ' || p_ref);
  insert into web_log(shop_id, shop_name, what, note) select id, name, 'To''lov tizimi orqali to''landi', p_provider || ', ' || p_months || ' oy, ' || fmt(p_amount) || ' so''m' from shops where id = p_shop;
  return true;
end $$;
-- Har 5 daqiqada (telegram-jadval.sql): eskirgan buyurtmalar yopiladi, muddat tugashidan 3 va 1 kun oldin eslatiladi
create or replace function public.web_tick() returns int language plpgsql security definer set search_path = public as $$
declare s record; e timestamptz; k text; n int := 0;
begin
  for s in select * from web_stores where not suspended loop
    n := n + web_sweep(s.shop_id); e := greatest(s.paid_until, s.trial_until);
    k := case when e is null or s.canceled_at is not null then null when e <= now() and e > now() - interval '1 day' then 'web0' when e > now() and e <= now() + interval '1 day' then 'web1' when e > now() and e <= now() + interval '3 days' then 'web3' end;
    if k is not null then
      insert into tg_marks values (s.shop_id, k, (e at time zone 'Asia/Tashkent')::date) on conflict do nothing;
      if found then perform web_push(s.shop_id, case k when 'web0' then '⛔️ Onlayn do''kon muddati tugadi. Buyurtmalar to''xtadi, ma''lumotlar saqlangan. Uzaytirish: Menyu › Onlayn do''kon' else '⏳ Onlayn do''kon muddati ' || to_char(e at time zone 'Asia/Tashkent', 'DD.MM.YYYY HH24:MI') || ' da tugaydi. Uzaytirish: Menyu › Onlayn do''kon' end); n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
create or replace function public.tg_tick() returns int language plpgsql security definer set search_path = public as $$
declare n int := tg_tick_1(); begin return n + web_tick(); end $$;

-- ============ 8. Zaxira nusxa ============
create or replace function public.backup_shop(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb := backup_shop_1(p_shop);
begin
  if not exists (select 1 from web_stores where shop_id = p_shop) then return r; end if;
  return r || jsonb_build_object('web_products', (select coalesce(jsonb_agg(to_jsonb(w)), '[]') from web_products w where shop_id = p_shop), 'web_store', (select to_jsonb(s) from web_stores s where shop_id = p_shop),
    'web_orders', (select coalesce(jsonb_agg(web_order_json(o, true)), '[]') from web_orders o where shop_id = p_shop));
end $$;
-- Obuna, buyurtmalar va mijozlar tiklashda o'zgarmaydi. Tovarlarning onlayn sozlamasi nusxadan, u bo'lmasa hozirgisidan qoladi
create or replace function public.restore_shop(p_shop uuid, p_data jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare keep jsonb; v jsonb;
begin
  if not is_owner(p_shop) then raise exception 'Nusxadan faqat do''kon egasi tiklaydi'; end if;
  perform 1 from web_orders where shop_id = p_shop and status not in ('done','canceled','rejected') order by id for update;
  select coalesce(jsonb_agg(to_jsonb(w)), '[]') into keep from web_products w where shop_id = p_shop;
  v := restore_shop_1(p_shop, p_data);
  if jsonb_typeof(p_data->'web_products') = 'array' then keep := (p_data->'web_products') || keep; end if;
  insert into web_products(product_id, shop_id, on_sale, price, off_price, off_until, about, photos, featured, max_qty, published_at)
    select (e->>'product_id')::uuid, p_shop, coalesce((e->>'on_sale')::boolean, false), wn(e, 'price'), wn(e, 'off_price'), (e->>'off_until')::date, left(e->>'about', 2000), coalesce(e->'photos', '[]'), coalesce((e->>'featured')::boolean, false), wn(e, 'max_qty'), (e->>'published_at')::timestamptz
    from jsonb_array_elements(keep) with ordinality t(e, i) join products p on p.id = (e->>'product_id')::uuid and p.shop_id = p_shop order by i on conflict (product_id) do nothing;
  update products p set reserved = coalesce((select sum(i.qty) from web_order_items i join web_orders o on o.id = i.order_id where i.product_id = p.id and o.shop_id = p_shop and o.status not in ('done','canceled','rejected')), 0) where p.shop_id = p_shop;
  return v;
end $$;

-- ============ 9. Mijoz rasmlari: yopiq papka <do'kon>/<mijoz>/... ============
insert into storage.buckets (id, name, public) values ('customer-photos', 'customer-photos', false) on conflict (id) do nothing;
do $b$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
    execute $q$ update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'] where id = 'customer-photos' $q$; end if;
end $b$;
create or replace function public.web_uuid(p text) returns uuid language plpgsql immutable set search_path = public as $$ begin return p::uuid; exception when others then return null; end $$;
create or replace function public.web_has_store(p_shop uuid) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from web_stores where shop_id = p_shop) $$;
drop policy if exists "customer photos write" on storage.objects;
create policy "customer photos write" on storage.objects for insert to authenticated with check (bucket_id = 'customer-photos' and (storage.foldername(name))[2] = auth.uid()::text and public.web_has_store(public.web_uuid((storage.foldername(name))[1])));
drop policy if exists "customer photos read" on storage.objects;
create policy "customer photos read" on storage.objects for select to authenticated using (bucket_id = 'customer-photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_member(public.web_uuid((storage.foldername(name))[1]))));
drop policy if exists "customer photos delete" on storage.objects;
create policy "customer photos delete" on storage.objects for delete to authenticated using (bucket_id = 'customer-photos' and (storage.foldername(name))[2] = auth.uid()::text);

-- Suhbat rasmlari: yopiq papka <do'kon>/<mijoz>/... Mijoz va shu do'kon xodimlari ko'radi. To'lov cheki o'chirilmaydi
insert into storage.buckets (id, name, public) values ('chat-photos', 'chat-photos', false) on conflict (id) do nothing;
do $b$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
    execute $q$ update storage.buckets set file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'] where id = 'chat-photos' $q$; end if;
end $b$;
create or replace function public.web_photo_free(p_name text) returns boolean language sql stable security definer set search_path = public as $$ select not exists (select 1 from web_messages where photo = p_name) $$;
drop policy if exists "chat photos write" on storage.objects;
create policy "chat photos write" on storage.objects for insert to authenticated with check (bucket_id = 'chat-photos' and (((storage.foldername(name))[2] = auth.uid()::text and public.web_has_store(public.web_uuid((storage.foldername(name))[1]))) or public.is_member(public.web_uuid((storage.foldername(name))[1]))));
drop policy if exists "chat photos read" on storage.objects;
create policy "chat photos read" on storage.objects for select to authenticated using (bucket_id = 'chat-photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_member(public.web_uuid((storage.foldername(name))[1]))));
drop policy if exists "chat photos delete" on storage.objects;
create policy "chat photos delete" on storage.objects for delete to authenticated using (bucket_id = 'chat-photos' and (storage.foldername(name))[2] = auth.uid()::text and public.web_photo_free(name));

-- ============ 10. Kim nimani chaqira oladi ============
do $grants$
declare f record; open_ text[] := array['web_open','web_store','web_catalog','web_visit','web_quote'];
  mine text[] := array['web_me','web_me_save','web_me_delete','web_place','web_my_orders','web_cancel','web_admin','web_start','web_save','web_items','web_publish','web_item_save','web_poll','web_orders_list','web_order_step','web_order_done','web_customers_list','web_customer_set','web_stats',
    'web_sub_request','web_sub_cancel','web_admin_price','web_admin_list','web_admin_act','admin_decide','admin_set_settings','backup_shop','restore_shop','web_uuid','web_has_store','web_photo_free','web_chat','web_chat_new','web_say','web_chat_list','web_chat_open','web_chat_send','web_pay_set'];
begin
  for f in select p.oid::regprocedure::text sig, proname from pg_proc p where pronamespace = 'public'::regnamespace and (proname like 'web\_%' or proname in ('wn','admin_decide','admin_set_settings','backup_shop','restore_shop','tg_tick','admin_decide_1','backup_shop_1','restore_shop_1','tg_tick_1')) loop
    execute 'revoke execute on function ' || f.sig || ' from public, anon, authenticated'; execute 'grant execute on function ' || f.sig || ' to service_role';
    if f.proname = any(open_) then execute 'grant execute on function ' || f.sig || ' to anon, authenticated'; elsif f.proname = any(mine) then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop;
end $grants$;

commit;

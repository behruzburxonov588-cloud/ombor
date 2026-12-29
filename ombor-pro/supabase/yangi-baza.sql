-- Ombor Pro: YANGI, BO'SH Supabase loyihasi uchun to'liq baza (v2.sql ham shu ichida).
-- Qayerga: yangi loyiha > SQL Editor > New query > shu faylni to'liq qo'ying > Run. Bir marta.
-- 1-qism: ishlab turgan bazadan olingan tuzilish. 2-qism: to'liq versiya (smena, bonus, filial, Telegram...).
-- Ichida hech qanday mijoz ma'lumoti yo'q.
-- schema.sql va v2.sql ni alohida qo'yish KERAK EMAS.
-- Xato chiqsa, hammasi bekor bo'ladi (yarim holatda qolmaydi).

begin;

-- Himoya: adashib eski (ishlab turgan) bazaga qo'yilsa, hech narsaga tegmay to'xtaydi
do $guard$
begin
  if to_regclass('public.shops') is not null then
    raise exception 'TOXTADI: bu bazada Ombor Pro allaqachon bor. Bu fayl faqat yangi, bosh loyiha uchun. Hech narsa ozgarmadi.';
  end if;
end $guard$;

create extension if not exists pgcrypto with schema extensions;

-- ============ Jadvallar (17 ta) ============

create table public.admins (
  user_id uuid not null,
  constraint admins_pkey PRIMARY KEY (user_id),
  constraint admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table public.shops (
  id uuid default gen_random_uuid() not null,
  name text not null,
  shop_type text default 'boshqa'::text not null,
  phone text,
  address text,
  owner_id uuid not null,
  device_limit integer default 3 not null,
  paid_until date default (CURRENT_DATE + 14) not null,
  blocked boolean default false not null,
  receipt_footer text default 'Xaridingiz uchun rahmat!'::text,
  next_sale_no integer default 1 not null,
  created_at timestamp with time zone default now() not null,
  plan integer default 1 not null,
  admin_note text,
  usd_rate numeric default 0 not null,
  ai_until date default (((now() AT TIME ZONE 'Asia/Tashkent'::text))::date + 7),
  constraint shops_pkey PRIMARY KEY (id),
  constraint shops_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id),
  constraint shops_plan_check CHECK (((plan >= 1) AND (plan <= 3)))
);

create table public.members (
  shop_id uuid not null,
  user_id uuid not null,
  role text not null,
  full_name text,
  phone text,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  constraint members_pkey PRIMARY KEY (shop_id, user_id),
  constraint members_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint members_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'seller'::text])))
);

create table public.activation_codes (
  code text not null,
  months integer default 1 not null,
  used_by uuid,
  used_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint activation_codes_pkey PRIMARY KEY (code),
  constraint activation_codes_used_by_fkey FOREIGN KEY (used_by) REFERENCES public.shops(id)
);

create table public.products (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  name text not null,
  barcode text,
  category text,
  unit text default 'dona'::text not null,
  is_weighed boolean default false not null,
  buy_price numeric(14,2) default 0 not null,
  sell_price numeric(14,2) default 0 not null,
  stock numeric(14,3) default 0 not null,
  min_stock numeric(14,3) default 0 not null,
  photo_url text,
  size text,
  color text,
  archived boolean default false not null,
  created_at timestamp with time zone default now() not null,
  attrs jsonb default '{}'::jsonb not null,
  expires_on date,
  constraint products_pkey PRIMARY KEY (id),
  constraint products_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE
);

create table public.contacts (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  kind text not null,
  name text not null,
  phone text,
  balance numeric(14,2) default 0 not null,
  created_at timestamp with time zone default now() not null,
  constraint contacts_pkey PRIMARY KEY (id),
  constraint contacts_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint contacts_kind_check CHECK ((kind = ANY (ARRAY['customer'::text, 'supplier'::text])))
);

create table public.sales (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  number integer not null,
  seller_id uuid,
  contact_id uuid,
  pay_method text not null,
  total numeric(14,2) not null,
  cost numeric(14,2) default 0 not null,
  given numeric(14,2),
  created_at timestamp with time zone default now() not null,
  returned_at timestamp with time zone,
  constraint sales_pkey PRIMARY KEY (id),
  constraint sales_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id),
  constraint sales_seller_id_fkey FOREIGN KEY (seller_id) REFERENCES auth.users(id),
  constraint sales_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint sales_pay_method_check CHECK ((pay_method = ANY (ARRAY['cash'::text, 'card'::text, 'debt'::text])))
);

create table public.sale_items (
  id uuid default gen_random_uuid() not null,
  sale_id uuid not null,
  product_id uuid,
  name text not null,
  unit text not null,
  qty numeric(14,3) not null,
  price numeric(14,2) not null,
  buy_price numeric(14,2) default 0 not null,
  total numeric(14,2) not null,
  constraint sale_items_pkey PRIMARY KEY (id),
  constraint sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  constraint sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE
);

create table public.receipts (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  supplier_id uuid,
  total numeric(14,2) default 0 not null,
  paid numeric(14,2) default 0 not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  canceled_at timestamp with time zone,
  constraint receipts_pkey PRIMARY KEY (id),
  constraint receipts_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id),
  constraint receipts_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint receipts_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.contacts(id)
);

create table public.receipt_items (
  id uuid default gen_random_uuid() not null,
  receipt_id uuid not null,
  product_id uuid not null,
  qty numeric(14,3) not null,
  buy_price numeric(14,2) not null,
  constraint receipt_items_pkey PRIMARY KEY (id),
  constraint receipt_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  constraint receipt_items_receipt_id_fkey FOREIGN KEY (receipt_id) REFERENCES public.receipts(id) ON DELETE CASCADE
);

create table public.debt_payments (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  contact_id uuid not null,
  amount numeric(14,2) not null,
  method text default 'cash'::text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint debt_payments_pkey PRIMARY KEY (id),
  constraint debt_payments_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id) ON DELETE CASCADE,
  constraint debt_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id),
  constraint debt_payments_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE
);

create table public.devices (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  device_key text not null,
  name text,
  user_id uuid,
  paid_extra boolean default false not null,
  last_seen timestamp with time zone default now() not null,
  created_at timestamp with time zone default now() not null,
  constraint devices_shop_id_device_key_key UNIQUE (shop_id, device_key),
  constraint devices_pkey PRIMARY KEY (id),
  constraint devices_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);

create table public.stock_logs (
  id bigint generated always as identity not null,
  shop_id uuid not null,
  product_id uuid not null,
  kind text not null,
  delta numeric(14,3) not null,
  stock_after numeric(14,3) not null,
  price numeric(14,2),
  note text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint stock_logs_pkey PRIMARY KEY (id),
  constraint stock_logs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint stock_logs_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE,
  constraint stock_logs_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE
);

create table public.expenses (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  amount numeric(14,2) not null,
  category text default 'Boshqa'::text not null,
  note text,
  spent_on date default CURRENT_DATE not null,
  created_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint expenses_pkey PRIMARY KEY (id),
  constraint expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint expenses_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint expenses_amount_check CHECK ((amount > (0)::numeric))
);

create table public.shop_requests (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  kind text not null,
  amount integer default 1 not null,
  note text,
  status text default 'pending'::text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone,
  constraint shop_requests_pkey PRIMARY KEY (id),
  constraint shop_requests_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint shop_requests_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint shop_requests_amount_check CHECK (((amount >= 1) AND (amount <= 24))),
  constraint shop_requests_kind_check CHECK ((kind = ANY (ARRAY['device'::text, 'extend'::text, 'plan'::text, 'ai'::text]))),
  constraint shop_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);

create table public.installments (
  id uuid default gen_random_uuid() not null,
  shop_id uuid not null,
  contact_id uuid not null,
  sale_id uuid,
  total numeric not null,
  down numeric default 0 not null,
  months integer not null,
  monthly numeric not null,
  start_date date not null,
  paid numeric default 0 not null,
  created_at timestamp with time zone default now() not null,
  closed_at timestamp with time zone,
  constraint installments_pkey PRIMARY KEY (id),
  constraint installments_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id) ON DELETE CASCADE,
  constraint installments_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL,
  constraint installments_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE,
  constraint installments_months_check CHECK (((months >= 1) AND (months <= 36)))
);

create table public.ai_usage (
  shop_id uuid not null,
  day date not null,
  used integer default 0 not null,
  constraint ai_usage_pkey PRIMARY KEY (shop_id, day),
  constraint ai_usage_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.shops(id) ON DELETE CASCADE
);

-- ============ Indekslar ============

CREATE INDEX activation_codes_used_by_idx ON public.activation_codes USING btree (used_by);
CREATE INDEX contacts_shop_idx ON public.contacts USING btree (shop_id, kind);
CREATE INDEX debt_payments_contact_idx ON public.debt_payments USING btree (contact_id);
CREATE INDEX debt_payments_created_by_idx ON public.debt_payments USING btree (created_by);
CREATE INDEX debt_payments_shop_idx ON public.debt_payments USING btree (shop_id, created_at DESC);
CREATE INDEX devices_user_idx ON public.devices USING btree (user_id);
CREATE INDEX expenses_shop_idx ON public.expenses USING btree (shop_id, spent_on DESC);
CREATE INDEX expenses_user_idx ON public.expenses USING btree (created_by);
CREATE INDEX installments_sale_idx ON public.installments USING btree (sale_id);
CREATE INDEX installments_shop_idx ON public.installments USING btree (shop_id, contact_id) WHERE (closed_at IS NULL);
CREATE INDEX members_user_idx ON public.members USING btree (user_id);
CREATE INDEX products_barcode_idx ON public.products USING btree (shop_id, barcode);
CREATE INDEX products_shop_expiry_idx ON public.products USING btree (shop_id, expires_on) WHERE ((expires_on IS NOT NULL) AND (NOT archived));
CREATE INDEX products_shop_idx ON public.products USING btree (shop_id);
CREATE INDEX receipt_items_product_idx ON public.receipt_items USING btree (product_id);
CREATE INDEX receipt_items_receipt_idx ON public.receipt_items USING btree (receipt_id);
CREATE INDEX receipts_created_by_idx ON public.receipts USING btree (created_by);
CREATE INDEX receipts_shop_idx ON public.receipts USING btree (shop_id, created_at DESC);
CREATE INDEX receipts_supplier_idx ON public.receipts USING btree (supplier_id);
CREATE INDEX sale_items_product_idx ON public.sale_items USING btree (product_id);
CREATE INDEX sale_items_sale_idx ON public.sale_items USING btree (sale_id);
CREATE INDEX sales_contact_idx ON public.sales USING btree (contact_id);
CREATE INDEX sales_seller_idx ON public.sales USING btree (seller_id);
CREATE INDEX sales_shop_time_idx ON public.sales USING btree (shop_id, created_at DESC);
CREATE INDEX shop_requests_shop_idx ON public.shop_requests USING btree (shop_id, created_at DESC);
CREATE INDEX shop_requests_status_idx ON public.shop_requests USING btree (status, created_at DESC);
CREATE INDEX shop_requests_user_idx ON public.shop_requests USING btree (created_by);
CREATE INDEX shops_owner_idx ON public.shops USING btree (owner_id);
CREATE INDEX stock_logs_product_idx ON public.stock_logs USING btree (product_id, created_at DESC);
CREATE INDEX stock_logs_shop_idx ON public.stock_logs USING btree (shop_id, created_at DESC);
CREATE INDEX stock_logs_user_idx ON public.stock_logs USING btree (created_by);

-- ============ Funksiyalar ============

CREATE OR REPLACE FUNCTION public.is_member(p_shop uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from members where shop_id = p_shop and user_id = auth.uid() and active);
$function$;

CREATE OR REPLACE FUNCTION public.is_owner(p_shop uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from members where shop_id = p_shop and user_id = auth.uid() and role = 'owner' and active);
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from admins where user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.add_seller(p_shop uuid, p_phone text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid; v_name text;
begin
  if not is_owner(p_shop) then raise exception 'Faqat do''kon egasi xodim qo''sha oladi'; end if;
  select id, raw_user_meta_data->>'full_name' into v_uid, v_name from auth.users
    where email = regexp_replace(p_phone, '\D', '', 'g') || '@ombor.pro';
  if v_uid is null then raise exception 'Bu raqam bilan ro''yxatdan o''tgan foydalanuvchi topilmadi'; end if;
  insert into members(shop_id, user_id, role, full_name, phone) values (p_shop, v_uid, 'seller', v_name, p_phone)
    on conflict (shop_id, user_id) do update set active = true;
  return coalesce(v_name, p_phone);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_add_device_slot(p_shop uuid, p_count integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v int;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  update shops set device_limit = greatest(1, device_limit + p_count) where id = p_shop returning device_limit into v;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_block(p_shop uuid, p_blocked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  update shops set blocked = p_blocked where id = p_shop;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_codes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'months', c.months, 'created_at', c.created_at, 'used_at', c.used_at, 'shop_name', s.name) order by c.created_at desc)
    from activation_codes c left join shops s on s.id = c.used_by), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_delete_code(p_code text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  delete from activation_codes where code = p_code and used_by is null;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_extend(p_shop uuid, p_months integer)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v date;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  update shops set paid_until = greatest(paid_until, current_date) + (p_months || ' months')::interval, blocked = false
    where id = p_shop returning paid_until into v;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_set_ai(p_shop uuid, p_until date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  update shops set ai_until = p_until where id = p_shop;
end $function$;

CREATE OR REPLACE FUNCTION public.ai_context(p_shop uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s shops; r text; owner boolean; lim int := 100; n int;
  tz text := 'Asia/Tashkent';
  d0 timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  m0 timestamptz := date_trunc('month', now() at time zone tz) at time zone tz;
  ctx jsonb;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into s from shops where id = p_shop;
  if s.blocked or s.paid_until < (now() at time zone tz)::date then raise exception 'Tarif muddati tugagan'; end if;
  if s.ai_until is null or s.ai_until < (now() at time zone tz)::date then raise exception 'AI_TUGADI'; end if;
  select role into r from members where shop_id = p_shop and user_id = auth.uid() and active;
  owner := r = 'owner';

  insert into ai_usage(shop_id, day, used) values (p_shop, (now() at time zone tz)::date, 1)
    on conflict (shop_id, day) do update set used = ai_usage.used + 1 returning used into n;
  if n > lim then raise exception 'Bugungi AI savollar chegarasi tugadi (% ta). Ertaga yana ishlaydi', lim; end if;

  ctx := jsonb_build_object(
    'dokon', s.name, 'turi', s.shop_type, 'rol', case when owner then 'ega' else 'sotuvchi' end,
    'bugun', to_char(now() at time zone tz, 'YYYY-MM-DD HH24:MI'),
    'dollar_kursi', nullif(s.usd_rate, 0),
    'ruxsatlar', coalesce(s.settings->'ai', '{}'::jsonb),
    'bugungi_savdo', (select jsonb_build_object('summa', coalesce(sum(total),0), 'chek', count(*),
        'naqd', coalesce(sum(pay_cash),0), 'karta', coalesce(sum(pay_card),0),
        'qarzga', coalesce(sum(pay_debt),0),
        'foyda', case when owner then coalesce(sum(total - coalesce(cost,0)),0) end)
      from sales where shop_id = p_shop and returned_at is null and created_at >= d0),
    'kechagi_savdo', (select jsonb_build_object('summa', coalesce(sum(total),0), 'chek', count(*),
        'shu_vaqtgacha', coalesce(sum(total) filter (where created_at < now() - interval '1 day'),0),
        'foyda', case when owner then coalesce(sum(total - coalesce(cost,0)),0) end)
      from sales where shop_id = p_shop and returned_at is null and created_at >= d0 - interval '1 day' and created_at < d0),
    'oxirgi_14_kun', (select coalesce(jsonb_agg(jsonb_build_object('kun', k, 'summa', t, 'chek', c) order by k), '[]')
      from (select to_char(created_at at time zone tz, 'YYYY-MM-DD') k, sum(total) t, count(*) c from sales
            where shop_id = p_shop and returned_at is null and created_at >= d0 - interval '13 days' group by 1) x),
    'shu_oy', (select jsonb_build_object('summa', coalesce(sum(total),0), 'chek', count(*), 'foyda', case when owner then coalesce(sum(total - coalesce(cost,0)),0) end)
      from sales where shop_id = p_shop and returned_at is null and created_at >= m0),
    'otgan_oy_shu_kungacha', (select jsonb_build_object('summa', coalesce(sum(total),0), 'chek', count(*), 'foyda', case when owner then coalesce(sum(total - coalesce(cost,0)),0) end)
      from sales where shop_id = p_shop and returned_at is null and created_at >= m0 - interval '1 month' and created_at < now() - interval '1 month'),
    'xarajat_shu_oy', case when owner then (select coalesce(jsonb_object_agg(category, t), '{}') from (select category, sum(amount) t from expenses where shop_id = p_shop and created_at >= m0 group by 1) x) end,
    'kop_sotilgan_14_kun', (select coalesce(jsonb_agg(x order by x.summa desc), '[]') from (
        select i.name nomi, i.unit birlik, sum(i.qty) soni, sum(i.total) summa,
          case when owner then sum(i.total - coalesce(i.buy_price,0) * i.qty) end foyda
        from sale_items i join sales sa on sa.id = i.sale_id
        where sa.shop_id = p_shop and sa.returned_at is null and sa.created_at >= d0 - interval '13 days'
        group by 1, 2 order by 4 desc limit 15) x),
    'kam_qolgan', (select coalesce(jsonb_agg(x), '[]') from (
        select p.name || coalesce(' ' || p.size, '') nomi, p.unit birlik, p.stock qoldiq, p.min_stock eng_kam,
          round(coalesce((select sum(i.qty) from sale_items i join sales sa on sa.id = i.sale_id
            where i.product_id = p.id and sa.returned_at is null and sa.created_at >= d0 - interval '13 days'), 0) / 14.0, 2) kunlik_sotuv
        from products p where p.shop_id = p_shop and not coalesce(p.archived,false) and p.stock <= p.min_stock
        order by p.stock limit 25) x),
    'turib_qolgan_30_kun', (select coalesce(jsonb_agg(x), '[]') from (
        select p.name || coalesce(' ' || p.size, '') nomi, p.unit birlik, p.stock qoldiq,
          case when owner then round(p.stock * p.buy_price) end kelish_narxida, round(p.stock * p.sell_price) sotuv_narxida
        from products p where p.shop_id = p_shop and not coalesce(p.archived,false) and p.stock > 0
          and not exists (select 1 from sale_items i join sales sa on sa.id = i.sale_id where i.product_id = p.id and sa.returned_at is null and sa.created_at >= now() - interval '30 days')
          and p.created_at < now() - interval '30 days'
        order by p.stock * p.sell_price desc limit 20) x),
    'yaroqlilik_yaqin', (select coalesce(jsonb_agg(x), '[]') from (
        select p.name nomi, p.expires_on muddat, p.stock qoldiq from products p
        where p.shop_id = p_shop and not coalesce(p.archived,false) and p.stock > 0 and p.expires_on is not null
          and p.expires_on <= (now() at time zone tz)::date + 14 order by p.expires_on limit 15) x),
    'tovarlar', (select jsonb_build_object('turlari', count(*),
        'ombor_sotuv_narxida', round(coalesce(sum(stock * sell_price) filter (where stock > 0),0)),
        'ombor_kelish_narxida', case when owner then round(coalesce(sum(stock * buy_price) filter (where stock > 0),0)) end)
      from products where shop_id = p_shop and not coalesce(archived,false)),
    'qarzdor_mijozlar', (select coalesce(jsonb_agg(x), '[]') from (select name ism, balance qarz from contacts where shop_id = p_shop and kind = 'customer' and balance > 0 order by balance desc limit 15) x),
    'mijozlar_jami_qarz', (select coalesce(sum(balance),0) from contacts where shop_id = p_shop and kind = 'customer' and balance > 0),
    'taminotchilarga_qarz', (select coalesce(jsonb_agg(x), '[]') from (select name nomi, balance qarz from contacts where shop_id = p_shop and kind = 'supplier' and balance > 0 order by balance desc limit 10) x)
  );
  return jsonb_build_object('ctx', ctx, 'qoldi', greatest(0, lim - n), 'egami', owner);
end $function$;

CREATE OR REPLACE FUNCTION public.log_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_kind text; v_delta numeric;
begin
  if tg_op = 'INSERT' then
    if new.stock = 0 then return new; end if;
    v_delta := new.stock;
  else
    if new.stock is not distinct from old.stock then return new; end if;
    v_delta := new.stock - old.stock;
  end if;
  v_kind := coalesce(nullif(current_setting('ombor.kind', true), ''), case when tg_op = 'INSERT' then 'yangi' else 'tuzatish' end);
  insert into stock_logs(shop_id, product_id, kind, delta, stock_after, price, note, created_by)
  values (new.shop_id, new.id, v_kind, v_delta, new.stock,
          nullif(current_setting('ombor.price', true), '')::numeric,
          nullif(current_setting('ombor.note', true), ''), auth.uid());
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.make_code(p_months integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_code text;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  v_code := 'OMB-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4)) || '-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4));
  insert into activation_codes(code, months) values (v_code, p_months);
  return v_code;
end $function$;

CREATE OR REPLACE FUNCTION public.pay_debt(p_shop uuid, p_contact uuid, p_amount numeric, p_method text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_bal numeric; v_left numeric := p_amount; i record; v_take numeric;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_amount <= 0 then raise exception 'Summa noto''g''ri'; end if;
  insert into debt_payments(shop_id, contact_id, amount, method, created_by) values (p_shop, p_contact, p_amount, p_method, auth.uid());
  update contacts set balance = balance - p_amount where id = p_contact and shop_id = p_shop returning balance into v_bal;
  for i in select * from installments where shop_id = p_shop and contact_id = p_contact and closed_at is null order by created_at for update loop
    exit when v_left <= 0;
    v_take := least(v_left, i.total - i.down - i.paid);
    update installments set paid = paid + v_take, closed_at = case when paid + v_take >= total - down then now() else null end where id = i.id;
    v_left := v_left - v_take;
  end loop;
  return v_bal;
end $function$;

CREATE OR REPLACE FUNCTION public.product_stats(p_shop uuid, p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_owner boolean; v_from timestamptz := now() - make_interval(days => greatest(1, least(p_days, 366)));
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  v_owner := is_owner(p_shop);
  return coalesce((select jsonb_agg(x) from (
    select p.id, p.name, p.unit, p.stock, p.min_stock, p.sell_price, p.photo_url,
      case when v_owner then p.buy_price end as buy_price,
      coalesce(sum(si.qty), 0) as sold,
      coalesce(sum(si.total), 0) as revenue,
      case when v_owner then coalesce(round(sum(si.total - si.qty * si.buy_price)), 0) end as profit,
      max(s.created_at) as last_sold,
      (select max(created_at) from sales s2 join sale_items i2 on i2.sale_id = s2.id where i2.product_id = p.id and s2.returned_at is null) as last_sold_ever
    from products p
    left join sale_items si on si.product_id = p.id
      and exists (select 1 from sales s0 where s0.id = si.sale_id and s0.shop_id = p_shop and s0.returned_at is null and s0.created_at >= v_from)
    left join sales s on s.id = si.sale_id
    where p.shop_id = p_shop and not p.archived
    group by p.id) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.profit_report(p_shop uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v jsonb; v_exp numeric;
begin
  if not is_owner(p_shop) then raise exception 'Foydani faqat do''kon egasi ko''radi'; end if;
  with ss as (select id, total from sales where shop_id = p_shop and returned_at is null and created_at >= p_from and created_at < p_to),
  it as (
    select si.product_id, si.name, si.unit, si.qty, si.total, si.qty * si.buy_price as cost
    from sale_items si join ss on ss.id = si.sale_id
  ), byp as (
    select name, unit, sum(qty) qty, sum(total) revenue, round(sum(cost)) cost, round(sum(total) - sum(cost)) profit
    from it group by coalesce(product_id::text, name), name, unit
  )
  select jsonb_build_object(
    'revenue', coalesce((select sum(total) from ss), 0),
    'cost', coalesce((select round(sum(cost)) from it), 0),
    'count', (select count(*) from ss),
    'items', coalesce((select jsonb_agg(to_jsonb(byp) order by profit desc) from byp), '[]'::jsonb)
  ) into v;
  select coalesce(sum(amount), 0) into v_exp from expenses where shop_id = p_shop and created_at >= p_from and created_at < p_to;
  return v || jsonb_build_object('profit', (v->>'revenue')::numeric - (v->>'cost')::numeric, 'expenses', v_exp,
    'net', (v->>'revenue')::numeric - (v->>'cost')::numeric - v_exp);
end $function$;

CREATE OR REPLACE FUNCTION public.receipt_cancel(p_receipt uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r receipts%rowtype; it record;
begin
  select * into r from receipts where id = p_receipt for update;
  if not found then raise exception 'Kirim topilmadi'; end if;
  if not is_owner(r.shop_id) then raise exception 'Kirimni faqat do''kon egasi bekor qiladi'; end if;
  if r.canceled_at is not null then raise exception 'Allaqachon bekor qilingan'; end if;
  perform set_config('ombor.kind', 'tuzatish', true);
  perform set_config('ombor.note', 'Kirim bekor qilindi', true);
  for it in select product_id, qty from receipt_items where receipt_id = r.id loop
    update products set stock = stock - it.qty where id = it.product_id;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true);
  if r.supplier_id is not null then update contacts set balance = balance - (r.total - r.paid) where id = r.supplier_id; end if;
  update receipts set canceled_at = now() where id = r.id;
end $function$;

CREATE OR REPLACE FUNCTION public.receipt_update_item(p_item uuid, p_qty numeric, p_buy numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare it receipt_items%rowtype; r receipts%rowtype; v_old numeric; v_new numeric;
begin
  select * into it from receipt_items where id = p_item for update;
  if not found then raise exception 'Qator topilmadi'; end if;
  select * into r from receipts where id = it.receipt_id for update;
  if not is_owner(r.shop_id) then raise exception 'Kirimni faqat do''kon egasi tahrirlaydi'; end if;
  if r.canceled_at is not null then raise exception 'Bu kirim bekor qilingan'; end if;
  if p_qty is null or p_qty < 0 or p_buy is null or p_buy < 0 then raise exception 'Son yoki narx noto''g''ri'; end if;
  v_old := it.qty * it.buy_price; v_new := p_qty * p_buy;
  perform set_config('ombor.kind', 'tuzatish', true);
  perform set_config('ombor.note', 'Kirim tahrirlandi', true);
  perform set_config('ombor.price', p_buy::text, true);
  update products set stock = stock + (p_qty - it.qty), buy_price = case when p_buy > 0 then p_buy else buy_price end where id = it.product_id;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  if p_qty = 0 then delete from receipt_items where id = p_item;
  else update receipt_items set qty = p_qty, buy_price = p_buy where id = p_item; end if;
  update receipts set total = total - v_old + v_new where id = r.id;
  if r.supplier_id is not null then update contacts set balance = balance - v_old + v_new where id = r.supplier_id; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.receive_goods(p_shop uuid, p_rows jsonb, p_supplier uuid, p_paid numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_rec uuid; v_total numeric := 0; r jsonb; v_pid uuid; v_sup text; v_exp date; v_attrs jsonb;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  insert into receipts(shop_id, supplier_id, paid, created_by) values (p_shop, p_supplier, coalesce(p_paid,0), auth.uid()) returning id into v_rec;
  select name into v_sup from contacts where id = p_supplier and shop_id = p_shop;
  perform set_config('ombor.kind', 'kirim', true);
  perform set_config('ombor.note', coalesce(v_sup, ''), true);
  for r in select * from jsonb_array_elements(p_rows) loop
    v_pid := nullif(r->>'product_id','')::uuid;
    v_exp := nullif(r->>'expires_on','')::date;
    v_attrs := case when jsonb_typeof(r->'attrs') = 'object' then r->'attrs' else '{}'::jsonb end;
    if v_pid is null then
      insert into products(shop_id, name, unit, is_weighed, buy_price, sell_price, stock, size, color, photo_url, barcode, category, attrs, expires_on)
        values (p_shop, r->>'name', coalesce(r->>'unit','dona'), coalesce(r->>'unit','dona') = 'kg',
                coalesce((r->>'buy')::numeric,0), coalesce((r->>'sell')::numeric,0), 0,
                nullif(r->>'size',''), nullif(r->>'color',''), nullif(r->>'photo_url',''), nullif(r->>'barcode',''),
                nullif(r->>'category',''), v_attrs, v_exp)
        returning id into v_pid;
    else
      update products set
        buy_price = coalesce(nullif(r->>'buy','')::numeric, buy_price),
        sell_price = coalesce(nullif(r->>'sell','')::numeric, sell_price),
        photo_url = coalesce(nullif(r->>'photo_url',''), photo_url),
        category = coalesce(category, nullif(r->>'category','')),
        attrs = attrs || v_attrs,
        -- eng yaqin muddat saqlanadi (eski partiya hali sotilmagan bo'lsa)
        expires_on = case when v_exp is null then expires_on
                          when expires_on is null or stock <= 0 then v_exp
                          else least(expires_on, v_exp) end
      where id = v_pid and shop_id = p_shop;
    end if;
    perform set_config('ombor.price', coalesce(nullif(r->>'buy',''), '0'), true);
    update products set stock = stock + (r->>'qty')::numeric where id = v_pid and shop_id = p_shop;
    insert into receipt_items(receipt_id, product_id, qty, buy_price) values (v_rec, v_pid, (r->>'qty')::numeric, coalesce((r->>'buy')::numeric,0));
    v_total := v_total + (r->>'qty')::numeric * coalesce((r->>'buy')::numeric,0);
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  update receipts set total = v_total where id = v_rec;
  if p_supplier is not null then
    update contacts set balance = balance + (v_total - coalesce(p_paid,0)) where id = p_supplier and shop_id = p_shop;
  end if;
  return v_rec;
end $function$;

CREATE OR REPLACE FUNCTION public.register_device(p_shop uuid, p_key text, p_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_limit int; v_count int; v_extra int;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if exists(select 1 from devices where shop_id = p_shop and device_key = p_key) then
    update devices set last_seen = now(), user_id = auth.uid() where shop_id = p_shop and device_key = p_key;
    return 'ok';
  end if;
  select device_limit into v_limit from shops where id = p_shop;
  select count(*), count(*) filter (where paid_extra) into v_count, v_extra from devices where shop_id = p_shop;
  if v_count >= v_limit + v_extra then return 'limit'; end if;
  insert into devices(shop_id, device_key, name, user_id) values (p_shop, p_key, p_name, auth.uid());
  return 'ok';
end $function$;

CREATE OR REPLACE FUNCTION public.request_more(p_shop uuid, p_kind text, p_amount integer, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v uuid;
begin
  if not is_owner(p_shop) then raise exception 'So''rovni faqat do''kon egasi yubora oladi'; end if;
  if p_kind not in ('device','extend','plan','ai') then raise exception 'Noto''g''ri so''rov'; end if;
  if p_kind = 'plan' and (p_amount not between 2 and 3 or p_amount <= (select plan from shops where id = p_shop)) then
    raise exception 'Bu versiya sizda allaqachon bor';
  end if;
  if exists(select 1 from shop_requests where shop_id = p_shop and kind = p_kind and status = 'pending') then
    raise exception 'So''rov allaqachon yuborilgan. Admin javobini kuting';
  end if;
  insert into shop_requests(shop_id, kind, amount, note, created_by)
    values (p_shop, p_kind, greatest(1, least(coalesce(p_amount,1), 24)), nullif(trim(p_note),''), auth.uid())
    returning id into v;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION public.sell_installment(p_shop uuid, p_items jsonb, p_contact uuid, p_down numeric, p_down_method text, p_months integer, p_first date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb; v_total numeric; v_down numeric := greatest(coalesce(p_down, 0), 0); v_rest numeric; v_monthly numeric; v_id uuid;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_contact is null then raise exception 'Muddatli sotuvda mijozni tanlang'; end if;
  if p_months is null or p_months < 1 or p_months > 36 then raise exception 'Muddat 1 oydan 36 oygacha bo''lishi kerak'; end if;
  r := create_sale(p_shop, p_items, 'debt', p_contact, null);
  v_total := (r->>'total')::numeric;
  if v_down >= v_total then raise exception 'Boshlang''ich to''lov jami summadan kam bo''lishi kerak'; end if;
  if v_down > 0 then
    insert into debt_payments(shop_id, contact_id, amount, method, created_by) values (p_shop, p_contact, v_down, coalesce(nullif(p_down_method, ''), 'cash'), auth.uid());
    update contacts set balance = balance - v_down where id = p_contact and shop_id = p_shop;
  end if;
  v_rest := v_total - v_down;
  v_monthly := ceil(v_rest / p_months / 1000.0) * 1000;
  insert into installments(shop_id, contact_id, sale_id, total, down, months, monthly, start_date)
    values (p_shop, p_contact, (r->>'id')::uuid, v_total, v_down, p_months, v_monthly, coalesce(p_first, (current_date + interval '1 month')::date))
    returning id into v_id;
  return r || jsonb_build_object('installment', v_id, 'monthly', v_monthly, 'rest', v_rest);
end $function$;

-- ============ Ombor tarixi (qoldiq o'zgarsa, o'zi yoziladi) ============

CREATE TRIGGER products_stock_log AFTER INSERT OR UPDATE OF stock ON public.products FOR EACH ROW EXECUTE FUNCTION public.log_stock();

-- ############################################################
-- 2-QISM: to'liq versiya (smena, bonus, aralash to'lov, sanash,
-- Excel, tarif to'lovi, Telegram, AI ruxsatlari, filiallar, dollar kursi)
-- ############################################################

-- ============ Qo'shimcha ustunlar ============

alter table public.shops
  drop column admin_note,
  add column settings jsonb not null default '{}'::jsonb,   -- bonus, ai, tg sozlamalari
  add column parent_id uuid references public.shops(id) on delete cascade, -- filial bo'lsa, bosh do'kon
  add column trial_from date,                               -- sinov boshlangan kun (21 kun)
  add column usd_auto boolean not null default true,
  add column usd_markup numeric not null default 0,
  add column usd_updated_at timestamptz;
create index shops_parent_idx on public.shops(parent_id);

alter table public.contacts add column bonus numeric(14,2) not null default 0;

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  opened_by uuid references auth.users(id) on delete set null,
  opened_name text,
  opened_at timestamptz not null default now(),
  start_cash numeric(14,2) not null default 0 check (start_cash >= 0),
  closed_by uuid references auth.users(id) on delete set null,
  closed_name text,
  closed_at timestamptz,
  counted numeric(14,2),
  expected numeric(14,2),
  note text,
  stats jsonb
);
create unique index shifts_one_open on public.shifts(shop_id) where closed_at is null;
create index shifts_shop_idx on public.shifts(shop_id, opened_at desc);

create table public.cash_moves (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shift_id uuid not null references public.shifts(id) on delete cascade,
  amount numeric(14,2) not null check (amount <> 0), -- >0 kassaga qo'yildi, <0 olindi
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index cash_moves_shift_idx on public.cash_moves(shift_id);

alter table public.sales
  drop constraint sales_pay_method_check,
  add constraint sales_pay_method_check check (pay_method in ('cash','card','debt','mix')),
  add column pay_cash numeric(14,2) not null default 0,
  add column pay_card numeric(14,2) not null default 0,
  add column pay_debt numeric(14,2) not null default 0,
  add column discount numeric(14,2) not null default 0,
  add column bonus_used numeric(14,2) not null default 0,
  add column bonus_earned numeric(14,2) not null default 0,
  add column shift_id uuid references public.shifts(id) on delete set null,
  add column return_shift_id uuid references public.shifts(id) on delete set null,
  add column returned_by uuid references auth.users(id) on delete set null;
create index sales_shift_idx on public.sales(shift_id);
create index sales_return_shift_idx on public.sales(return_shift_id);

alter table public.expenses
  add column from_cash boolean not null default true, -- kassadagi puldan olindimi
  add column shift_id uuid references public.shifts(id) on delete set null;
create index expenses_shift_idx on public.expenses(shift_id);
alter table public.debt_payments add column shift_id uuid references public.shifts(id) on delete set null;
create index debt_payments_shift_idx on public.debt_payments(shift_id);

create table public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  who text,
  items int not null,
  minus numeric(14,2) not null default 0,
  plus numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index stock_counts_shop_idx on public.stock_counts(shop_id, created_at desc);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  from_shop uuid not null references public.shops(id) on delete cascade,
  to_shop uuid not null references public.shops(id) on delete cascade,
  items jsonb not null,
  total numeric(14,2) not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_shop <> to_shop)
);
create index transfers_from_idx on public.transfers(from_shop, created_at desc);
create index transfers_to_idx on public.transfers(to_shop, created_at desc);

create table public.ai_logs (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  what text not null check (length(what) <= 300),
  who text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_logs_shop_idx on public.ai_logs(shop_id, created_at desc);

-- Admin izohi alohida jadvalda: do'kon egasi uni ko'rmaydi
create table public.shop_notes (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  note text not null
);

-- Admin sozlamalari: narxlar, karta, bot nomi (bitta qator)
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb
);
insert into public.app_settings(id, data) values (1, '{"p1":15,"p2":25,"p3":40}');

create table public.fx_rates (
  day date primary key,
  rate numeric not null check (rate > 0)
);

alter table public.shop_requests
  drop constraint shop_requests_kind_check,
  add constraint shop_requests_kind_check check (kind in ('device','extend','plan','ai','pay')),
  add column plan int check (plan between 1 and 3),
  add column sum numeric(14,2),
  add column photo text,
  add column reason text;

create table public.tg_chats (
  shop_id uuid not null references public.shops(id) on delete cascade,
  chat_id bigint not null,
  name text,
  created_at timestamptz not null default now(),
  primary key (shop_id, chat_id)
);
create table public.tg_codes (
  code text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  expires_at timestamptz not null
);
create index tg_codes_shop_idx on public.tg_codes(shop_id);
create table public.tg_outbox (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  chat_id bigint not null,
  body text not null,
  tries int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index tg_outbox_wait_idx on public.tg_outbox(id) where sent_at is null;
create index tg_outbox_shop_idx on public.tg_outbox(shop_id);
create table public.tg_marks (
  shop_id uuid not null references public.shops(id) on delete cascade,
  key text not null,
  day date not null,
  primary key (shop_id, key, day)
);

-- ============ Yordamchilar ============

create function public.tk_today() returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Tashkent')::date $$;

-- Hozir amalda qaysi versiya: sinovda har hafta keyingisi ochiladi
create function public.shop_plan(p_shop uuid) returns int
language sql stable security definer set search_path = public as $$
  select greatest(plan, case when trial_from is not null and tk_today() - trial_from between 0 and 20
                             then (tk_today() - trial_from) / 7 + 1 else 1 end)
  from shops where id = p_shop $$;

create function public.my_name(p_shop uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(full_name, ''), case role when 'owner' then 'Do''kon egasi' else 'Sotuvchi' end)
  from members where shop_id = p_shop and user_id = auth.uid() $$;

create function public.fmt(n numeric) returns text language sql immutable set search_path = public as $$
  select case when round(n) < 0 then '−' else '' end || replace(trim(to_char(abs(round(coalesce(n, 0))), 'FM999,999,999,999,990')), ',', ' ') $$;

-- Yozuv ochiq smenaga o'zi bog'lanadi
create function public.set_shift() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.shift_id := (select id from shifts where shop_id = new.shop_id and closed_at is null);
  return new;
end $$;
create trigger sales_shift before insert on public.sales for each row execute function public.set_shift();
create trigger expenses_shift before insert on public.expenses for each row execute function public.set_shift();
create trigger debt_payments_shift before insert on public.debt_payments for each row execute function public.set_shift();

-- Bosh do'konning tarifi filiallarga ham o'tadi
create function public.sync_branches() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is null then
    update shops set plan = new.plan, paid_until = new.paid_until, blocked = new.blocked, trial_from = new.trial_from, ai_until = new.ai_until
      where parent_id = new.id;
  end if;
  return new;
end $$;
create trigger shops_branches after update of plan, paid_until, blocked, trial_from, ai_until on public.shops
  for each row execute function public.sync_branches();

-- ============ Telegram navbati ============

create function public.tg_push(p_shop uuid, p_key text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- sozlamada o'chirilmagan bo'lsa (odatda yoqiq)
  if coalesce((select settings->'tg'->>p_key from shops where id = p_shop), 'true') = 'false' then return; end if;
  if shop_plan(p_shop) < 2 then return; end if;
  insert into tg_outbox(shop_id, chat_id, body) select p_shop, chat_id, left(p_body, 4000) from tg_chats where shop_id = p_shop;
end $$;

create function public.tg_low_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform tg_push(new.shop_id, 'low', '⚠️ Tugayapti: ' || new.name || coalesce(' ' || new.size, '') || E'\nQoldi: ' || trim_scale(new.stock) || ' ' || new.unit);
  return new;
end $$;
create trigger products_low after update of stock on public.products for each row
  when (old.stock > old.min_stock and new.stock <= new.min_stock and new.min_stock > 0 and not new.archived)
  execute function public.tg_low_stock();

create function public.tg_new_code(p_shop uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  if not is_owner(p_shop) then raise exception 'Telegramni faqat do''kon egasi ulaydi'; end if;
  if shop_plan(p_shop) < 2 then raise exception 'Telegram hisobot 2-versiyada ishlaydi'; end if;
  delete from tg_codes where shop_id = p_shop or expires_at < now();
  v := upper(encode(gen_random_bytes(5), 'hex'));
  insert into tg_codes values (v, p_shop, now() + interval '30 minutes');
  return v;
end $$;

create function public.tg_test(p_shop uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_owner(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if exists (select 1 from tg_outbox where shop_id = p_shop and body like '🧪%' and created_at > now() - interval '30 seconds') then raise exception 'Biroz kuting va qayta bosing'; end if;
  insert into tg_outbox(shop_id, chat_id, body) select p_shop, chat_id, E'🧪 Sinov xabari\n\n' || tg_report(p_shop, tk_today(), 1) from tg_chats where shop_id = p_shop;
  get diagnostics n = row_count; return n;
end $$;

-- Hisobot matni: p_days = 1 kunlik, 7 haftalik (p_day shu davrning oxirgi kuni)
create function public.tg_report(p_shop uuid, p_day date, p_days int) returns text
language plpgsql stable security definer set search_path = public as $$
declare a timestamptz := (p_day - p_days + 1)::timestamp at time zone 'Asia/Tashkent'; b timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Tashkent';
  s record; prev numeric; ex numeric; top text; low text; nm text;
begin
  select name into nm from shops where id = p_shop;
  select coalesce(sum(total),0) t, count(*) c, coalesce(sum(total - cost),0) f, coalesce(sum(pay_cash),0) n, coalesce(sum(pay_card),0) k, coalesce(sum(pay_debt),0) q
    into s from sales where shop_id = p_shop and returned_at is null and created_at >= a and created_at < b;
  select coalesce(sum(total),0) into prev from sales where shop_id = p_shop and returned_at is null and created_at >= a - make_interval(days => p_days) and created_at < a;
  select coalesce(sum(amount),0) into ex from expenses where shop_id = p_shop and created_at >= a and created_at < b;
  select string_agg(x.name || ' (' || trim_scale(x.q) || ' ' || x.unit || ')', ', ') into top from (
    select i.name, i.unit, sum(i.qty) q from sale_items i join sales sa on sa.id = i.sale_id
    where sa.shop_id = p_shop and sa.returned_at is null and sa.created_at >= a and sa.created_at < b group by 1, 2 order by sum(i.total) desc limit 3) x;
  select string_agg(x.name || ' (' || trim_scale(x.stock) || ' ' || x.unit || ')', ', ') into low from (
    select name, unit, stock from products where shop_id = p_shop and not archived and min_stock > 0 and stock <= min_stock order by stock limit 5) x;
  return '📊 ' || nm || ' · ' || case when p_days = 1 then to_char(p_day, 'DD.MM.YYYY') else to_char(p_day - p_days + 1, 'DD.MM') || '–' || to_char(p_day, 'DD.MM.YYYY') end
    || E'\n\n💰 Savdo: ' || fmt(s.t) || ' so''m (' || s.c || ' chek)' || E'\n📈 Foyda: ' || fmt(s.f) || ' so''m' || E'\n🧾 Xarajat: ' || fmt(ex) || ' so''m'
    || E'\n\n💵 Naqd: ' || fmt(s.n) || E'\n💳 Karta: ' || fmt(s.k) || E'\n📒 Qarzga: ' || fmt(s.q)
    || coalesce(E'\n\n🏆 Ko''p sotilgan: ' || top, '') || coalesce(E'\n\n⚠️ Tugayapti: ' || low, '')
    || case when prev > 0 then E'\n\n🔁 Oldingi ' || case when p_days = 1 then 'kundan ' else 'haftadan ' end || case when s.t >= prev then '+' else '−' end || abs(round((s.t - prev) / prev * 100)) || '%' else '' end;
end $$;

-- Faqat server (Telegram funksiyasi) chaqiradi: kodni ulash, navbat, vaqtli hisobotlar
create function public.tg_link(p_code text, p_chat bigint, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v uuid; nm text;
begin
  delete from tg_codes where code = upper(trim(p_code)) and expires_at > now() returning shop_id into v;
  if v is null then return null; end if;
  insert into tg_chats(shop_id, chat_id, name) values (v, p_chat, left(p_name, 80)) on conflict (shop_id, chat_id) do update set name = excluded.name;
  select name into nm from shops where id = v; return nm;
end $$;

create function public.tg_unlink(p_chat bigint) returns void language sql security definer set search_path = public as $$
  delete from tg_chats where chat_id = p_chat $$;

create function public.tg_tick() returns int
language plpgsql security definer set search_path = public as $$
declare s record; n int := 0; t time := (now() at time zone 'Asia/Tashkent')::time; d date := tk_today();
begin
  for s in select distinct sh.id, coalesce(nullif(sh.settings->'tg'->>'time',''), '21:00') tm
           from shops sh join tg_chats c on c.shop_id = sh.id where not sh.blocked and sh.paid_until >= tk_today() loop
    if s.tm ~ '^([01]\d|2[0-3]):[0-5]\d$' and t >= s.tm::time then
      insert into tg_marks values (s.id, 'daily', d) on conflict do nothing;
      if found then perform tg_push(s.id, 'daily', tg_report(s.id, d, 1)); n := n + 1; end if;
    end if;
    if extract(isodow from d) = 1 and t >= '09:00' then
      insert into tg_marks values (s.id, 'week', d) on conflict do nothing;
      if found then perform tg_push(s.id, 'week', tg_report(s.id, d - 1, 7)); n := n + 1; end if;
    end if;
  end loop;
  delete from tg_marks where day < d - 40;
  delete from tg_outbox where created_at < now() - interval '7 days';
  return n;
end $$;

-- ============ Savdo: aralash to'lov, chegirma, bonus ============

-- Mijoz darajasi foizi: Oddiy / Kumush (1,5 mln) / Oltin (5 mln)
create function public.bonus_pct(p_shop uuid, p_contact uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case when coalesce(b->>'on', 'false') <> 'true' then 0
    else least(20, greatest(0, coalesce((b->>case when sp >= 5000000 then 'gold' when sp >= 1500000 then 'silver' else 'base' end)::numeric,
                        case when sp >= 5000000 then 3 when sp >= 1500000 then 2 else 1 end))) end
  from (select (select settings->'bonus' from shops where id = p_shop) b,
               (select coalesce(sum(total),0) from sales where shop_id = p_shop and contact_id = p_contact and returned_at is null) sp) x $$;

-- p_items: [{"product_id","qty","price","sum"}]: price = asl narx, sum = chegirma va bonusdan keyingi qator summasi (bo'lmasa qty*price)
-- p_pay: {"cash","card","debt"} faqat p_method = 'mix' bo'lganda
create function public.create_sale(p_shop uuid, p_items jsonb, p_method text, p_contact uuid, p_given numeric,
  p_pay jsonb default null, p_bonus numeric default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sale uuid; v_no int; v_total numeric := 0; v_list numeric := 0; v_cost numeric := 0; it jsonb; p products%rowtype;
  q numeric; pr numeric; ls numeric; lt numeric; c1 numeric := 0; c2 numeric := 0; c3 numeric := 0; v_bonus numeric := greatest(0, coalesce(p_bonus, 0));
  v_have numeric; v_earn numeric := 0; v_off numeric; v_pct numeric := 0;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if (select blocked or paid_until < tk_today() from shops where id = p_shop) then
    raise exception 'Tarif muddati tugagan. Sotuv uchun muddatni uzaytiring';
  end if;
  if p_method not in ('cash','card','debt','mix') then raise exception 'To''lov turi noto''g''ri'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Savat bo''sh'; end if;
  if p_contact is not null and not exists (select 1 from contacts where id = p_contact and shop_id = p_shop and kind = 'customer') then raise exception 'Mijoz topilmadi'; end if;
  update shops set next_sale_no = next_sale_no + 1 where id = p_shop returning next_sale_no - 1 into v_no;
  insert into sales(shop_id, number, seller_id, contact_id, pay_method, total, given)
    values (p_shop, v_no, auth.uid(), p_contact, p_method, 0, p_given) returning id into v_sale;
  perform set_config('ombor.kind', 'sotuv', true);
  perform set_config('ombor.note', 'Chek #' || v_no, true);
  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from products where id = (it->>'product_id')::uuid and shop_id = p_shop for update;
    if not found then raise exception 'Mahsulot topilmadi'; end if;
    q := (it->>'qty')::numeric; pr := (it->>'price')::numeric;
    if q is null or q <= 0 or pr is null or pr < 0 then raise exception 'Son yoki narx noto''g''ri: %', p.name; end if;
    ls := round(q * pr); lt := coalesce(round((it->>'sum')::numeric), ls);
    if lt < 0 or lt > ls then raise exception 'Chegirma noto''g''ri: %', p.name; end if;
    insert into sale_items(sale_id, product_id, name, unit, qty, price, buy_price, total)
      values (v_sale, p.id, p.name, p.unit, q, pr, p.buy_price, lt);
    perform set_config('ombor.price', pr::text, true);
    update products set stock = stock - q where id = p.id;
    v_total := v_total + lt; v_list := v_list + ls; v_cost := v_cost + q * p.buy_price;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);

  if p_method = 'mix' then
    c1 := coalesce((p_pay->>'cash')::numeric, 0); c2 := coalesce((p_pay->>'card')::numeric, 0); c3 := coalesce((p_pay->>'debt')::numeric, 0);
    if least(c1, c2, c3) < 0 or c1 + c2 + c3 <> v_total then raise exception 'Aralash to''lov jami summaga teng emas'; end if;
  elsif p_method = 'cash' then c1 := v_total; elsif p_method = 'card' then c2 := v_total; else c3 := v_total; end if;
  if (p_method = 'debt' or c3 > 0) and p_contact is null then raise exception 'Qarzga sotishda mijozni tanlang'; end if;

  if v_bonus > 0 then
    if p_contact is null then raise exception 'Bonus uchun mijozni tanlang'; end if;
    select bonus into v_have from contacts where id = p_contact for update;
    if v_bonus > v_have then raise exception 'Mijozda buncha bonus yo''q. Bor: %', fmt(v_have); end if;
    if v_bonus > v_list - v_total then raise exception 'Bonus summasi noto''g''ri'; end if;
  end if;
  v_off := v_list - v_total - v_bonus;
  if p_contact is not null then
    v_pct := bonus_pct(p_shop, p_contact);
    v_earn := floor((v_total - c3) * v_pct / 100); -- qarzga olingan qismiga bonus berilmaydi
    update contacts set bonus = bonus - v_bonus + v_earn, balance = balance + c3 where id = p_contact;
  end if;
  update sales set total = v_total, cost = v_cost, pay_cash = c1, pay_card = c2, pay_debt = c3, discount = v_off, bonus_used = v_bonus, bonus_earned = v_earn where id = v_sale;
  if v_list > 0 and v_off > v_list * 0.1 then
    perform tg_push(p_shop, 'off', '🏷 Katta chegirma: ' || fmt(v_off) || ' so''m (' || round(v_off / v_list * 100) || E'%)\nChek #' || v_no || ', jami ' || fmt(v_total) || E' so''m\nSotuvchi: ' || coalesce(my_name(p_shop), ''));
  end if;
  return jsonb_build_object('id', v_sale, 'number', v_no, 'total', v_total, 'earned', v_earn);
end $$;

create function public.return_sale(p_sale uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; it record; v_inst installments%rowtype;
begin
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Chek topilmadi'; end if;
  if not is_member(s.shop_id) then raise exception 'Ruxsat yo''q'; end if;
  if s.returned_at is not null then raise exception 'Bu chek allaqachon qaytarilgan'; end if;
  perform set_config('ombor.kind', 'qaytdi', true);
  perform set_config('ombor.note', 'Chek #' || s.number || ' qaytarildi', true);
  for it in select product_id, qty, price from sale_items where sale_id = s.id and product_id is not null loop
    perform set_config('ombor.price', it.price::text, true);
    update products set stock = stock + it.qty where id = it.product_id;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  if s.contact_id is not null then
    select * into v_inst from installments where sale_id = s.id;
    if found then
      update contacts set balance = balance - (v_inst.total - v_inst.down - v_inst.paid) where id = s.contact_id;
      update installments set closed_at = now() where id = v_inst.id;
    else
      update contacts set balance = balance - s.pay_debt where id = s.contact_id;
    end if;
    update contacts set bonus = greatest(0, bonus + s.bonus_used - s.bonus_earned) where id = s.contact_id;
  end if;
  update sales set returned_at = now(), returned_by = auth.uid(),
    return_shift_id = (select id from shifts where shop_id = s.shop_id and closed_at is null) where id = s.id;
  perform tg_push(s.shop_id, 'back', '↩️ Chek #' || s.number || E' qaytarildi\nSumma: ' || fmt(s.total) || E' so''m\nKim: ' || coalesce(my_name(s.shop_id), ''));
end $$;

-- ============ Smena ============

create function public.shift_stats(p_shift uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with h as (select * from shifts where id = p_shift),
  s as (select count(*) c, coalesce(sum(pay_cash),0) cash, coalesce(sum(pay_card),0) card, coalesce(sum(pay_debt),0) debt, coalesce(sum(discount),0) off
        from sales where shift_id = p_shift),
  b as (select count(*) c, coalesce(sum(pay_cash),0) cash from sales where return_shift_id = p_shift),
  e as (select coalesce(sum(amount),0) v from expenses where shift_id = p_shift and from_cash),
  d as (select coalesce(sum(p.amount) filter (where c.kind = 'customer'),0) i, coalesce(sum(p.amount) filter (where c.kind = 'supplier'),0) o
        from debt_payments p join contacts c on c.id = p.contact_id where p.shift_id = p_shift and p.method = 'cash'),
  m as (select coalesce(sum(amount) filter (where amount > 0),0) i, coalesce(-sum(amount) filter (where amount < 0),0) o from cash_moves where shift_id = p_shift)
  select jsonb_build_object('checks', s.c, 'cash', s.cash, 'card', s.card, 'debt', s.debt, 'off', s.off, 'back', b.cash, 'back_n', b.c, 'out', e.v,
    'debt_in', d.i, 'debt_out', d.o, 'put', m.i, 'took', m.o,
    'expected', h.start_cash + s.cash - b.cash - e.v + d.i - d.o + m.i - m.o)
  from h, s, b, e, d, m $$;

create function public.shift_current(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return (select to_jsonb(x) || jsonb_build_object('stats', shift_stats(x.id)) from shifts x where shop_id = p_shop and closed_at is null);
end $$;

create function public.shift_open(p_shop uuid, p_start numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if coalesce(p_start, 0) < 0 then raise exception 'Summa noto''g''ri'; end if;
  insert into shifts(shop_id, opened_by, opened_name, start_cash) values (p_shop, auth.uid(), my_name(p_shop), coalesce(p_start, 0))
    on conflict (shop_id) where closed_at is null do nothing returning id into v;
  if v is null then raise exception 'Smena allaqachon ochiq'; end if;
  return v;
end $$;

create function public.shift_move(p_shop uuid, p_amount numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select id into v from shifts where shop_id = p_shop and closed_at is null for share;
  if v is null then raise exception 'Avval smenani oching'; end if;
  if coalesce(p_amount, 0) = 0 then raise exception 'Summani kiriting'; end if;
  insert into cash_moves(shop_id, shift_id, amount, note, created_by) values (p_shop, v, p_amount, nullif(trim(p_note), ''), auth.uid());
end $$;

create function public.shift_close(p_shop uuid, p_counted numeric, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h shifts%rowtype; st jsonb; ex numeric; df numeric;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_counted is null or p_counted < 0 then raise exception 'Kassadagi pulni kiriting'; end if;
  select * into h from shifts where shop_id = p_shop and closed_at is null for update;
  if not found then raise exception 'Ochiq smena yo''q'; end if;
  st := shift_stats(h.id); ex := (st->>'expected')::numeric; df := p_counted - ex;
  update shifts set closed_at = now(), closed_by = auth.uid(), closed_name = my_name(p_shop), counted = p_counted, expected = ex,
    note = nullif(trim(p_note), ''), stats = st where id = h.id;
  perform tg_push(p_shop, 'shift', E'🔒 Smena yopildi\nKassir: ' || coalesce(my_name(p_shop), '') || E'\nSavdo: ' || fmt((st->>'cash')::numeric + (st->>'card')::numeric + (st->>'debt')::numeric)
    || ' so''m (' || (st->>'checks') || E' chek)\nKassada: ' || fmt(p_counted) || E' so''m\n'
    || case when df = 0 then 'Farq yo''q ✅' when df < 0 then 'Kamomad: ' || fmt(df) || ' so''m' else 'Ortiqcha: +' || fmt(df) || ' so''m' end
    || coalesce(E'\nIzoh: ' || nullif(trim(p_note), ''), ''));
  return h.id;
end $$;

-- ============ Sanash va Excel ============

-- p_rows: [{"product_id","counted","seen"}]: seen = sanalgan paytdagi qoldiq; orada sotilgani hisobda qoladi
create function public.apply_count(p_shop uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; d numeric; p products%rowtype; mn numeric := 0; pl numeric := 0; n int := 0;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  perform set_config('ombor.kind', 'tuzatish', true); perform set_config('ombor.note', 'Sanash', true);
  for r in select * from jsonb_array_elements(p_rows) loop
    select * into p from products where id = (r->>'product_id')::uuid and shop_id = p_shop for update;
    if not found then continue; end if;
    if (r->>'counted')::numeric < 0 then raise exception 'Son noto''g''ri: %', p.name; end if;
    d := (r->>'counted')::numeric - (r->>'seen')::numeric; n := n + 1;
    if d is null then raise exception 'Son noto''g''ri: %', p.name; end if;
    if d <> 0 then update products set stock = stock + d where id = p.id; end if;
    if d < 0 then mn := mn - d * p.buy_price; else pl := pl + d * p.buy_price; end if;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true);
  if n = 0 then raise exception 'Hech narsa sanalmagan'; end if;
  insert into stock_counts(shop_id, created_by, who, items, minus, plus) values (p_shop, auth.uid(), my_name(p_shop), n, round(mn), round(pl));
  return jsonb_build_object('items', n, 'minus', round(mn), 'plus', round(pl));
end $$;

-- p_rows: [{"product_id"|null,"name","barcode","category","unit","buy","sell","stock","min"}]; p_mode: 'add' qoldiqqa qo'shadi, 'set' almashtiradi
create function public.import_products(p_shop uuid, p_rows jsonb, p_mode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; a int := 0; u int := 0; v uuid;
begin
  if not is_owner(p_shop) then raise exception 'Excel''dan faqat do''kon egasi kiritadi'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Bir martada 1000 tadan ko''p emas'; end if;
  if p_mode not in ('add','set') then raise exception 'Noto''g''ri rejim'; end if;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', 'Excel''dan', true);
  for r in select * from jsonb_array_elements(p_rows) loop
    if coalesce(trim(r->>'name'), '') = '' or coalesce((r->>'sell')::numeric, 0) <= 0 then raise exception 'Nomi yoki narxi yo''q qator bor'; end if;
    v := nullif(r->>'product_id', '')::uuid;
    if v is null then
      insert into products(shop_id, name, barcode, category, unit, is_weighed, buy_price, sell_price, stock, min_stock)
        values (p_shop, trim(r->>'name'), nullif(r->>'barcode',''), nullif(r->>'category',''), coalesce(nullif(r->>'unit',''),'dona'), r->>'unit' = 'kg',
          coalesce((r->>'buy')::numeric,0), (r->>'sell')::numeric, coalesce((r->>'stock')::numeric,0), coalesce((r->>'min')::numeric,0));
      a := a + 1;
    else
      update products set sell_price = (r->>'sell')::numeric, buy_price = coalesce(nullif((r->>'buy')::numeric, 0), buy_price),
        category = coalesce(nullif(r->>'category',''), category), barcode = coalesce(barcode, nullif(r->>'barcode','')), min_stock = coalesce((r->>'min')::numeric, min_stock),
        stock = case when r->>'stock' is null then stock when p_mode = 'set' then (r->>'stock')::numeric else stock + (r->>'stock')::numeric end
      where id = v and shop_id = p_shop;
      if found then u := u + 1; end if;
    end if;
  end loop;
  perform set_config('ombor.note', '', true);
  return jsonb_build_object('added', a, 'updated', u);
end $$;

-- ============ Tarif to'lovi ============

create function public.pay_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select data || jsonb_build_object('rate', coalesce(nullif((data->>'rate')::numeric, 0), (select round(rate) from fx_rates order by day desc limit 1), 0)) from app_settings where id = 1 $$;

create function public.admin_set_settings(p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  if least((p_data->>'p1')::numeric, (p_data->>'p2')::numeric, (p_data->>'p3')::numeric) <= 0 then raise exception 'Narxlarni kiriting'; end if;
  update app_settings set data = p_data where id = 1;
end $$;

create function public.pay_sum(p_plan int, p_months int) returns numeric
language sql stable security definer set search_path = public as $$
  select round((i->>('p' || p_plan))::numeric * p_months * (100 - case p_months when 3 then 5 when 6 then 10 when 12 then 15 else 0 end) / 100 * (i->>'rate')::numeric / 100) * 100
  from (select pay_info() i) x $$;

create function public.request_pay(p_shop uuid, p_plan int, p_months int, p_photo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; s numeric;
begin
  if not is_owner(p_shop) then raise exception 'To''lovni faqat do''kon egasi yuboradi'; end if;
  if (select parent_id from shops where id = p_shop) is not null then raise exception 'To''lov bosh do''kondan qilinadi'; end if;
  if p_plan not between 1 and 3 or p_months not in (1,3,6,12) then raise exception 'Noto''g''ri tanlov'; end if;
  if p_photo is null or split_part(p_photo, '/', 1) <> p_shop::text then raise exception 'Chek rasmini yuklang'; end if;
  if exists (select 1 from shop_requests where shop_id = p_shop and kind = 'pay' and status = 'pending') then raise exception 'Chek allaqachon yuborilgan. Admin javobini kuting'; end if;
  s := pay_sum(p_plan, p_months);
  if coalesce(s, 0) <= 0 then raise exception 'Narx hali belgilanmagan. Admin bilan bog''laning'; end if;
  insert into shop_requests(shop_id, kind, amount, plan, sum, photo, created_by) values (p_shop, 'pay', p_months, p_plan, s, p_photo, auth.uid()) returning id into v;
  return v;
end $$;

create function public.admin_decide(p_req uuid, p_ok boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r shop_requests%rowtype;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  select * into r from shop_requests where id = p_req and status = 'pending' for update;
  if not found then raise exception 'So''rov topilmadi yoki allaqachon ko''rib chiqilgan'; end if;
  if p_ok then
    if r.kind = 'device' then
      update shops set device_limit = device_limit + r.amount where id = r.shop_id;
    elsif r.kind = 'plan' then
      update shops set plan = least(3, greatest(plan, r.amount)) where id = r.shop_id;
    elsif r.kind = 'ai' then
      update shops set ai_until = greatest(coalesce(ai_until, tk_today()), tk_today()) + (r.amount || ' months')::interval where id = r.shop_id;
    elsif r.kind = 'pay' then
      update shops set plan = r.plan, trial_from = null, blocked = false,
        paid_until = greatest(paid_until, tk_today()) + (r.amount || ' months')::interval where id = r.shop_id;
    else
      update shops set paid_until = greatest(paid_until, tk_today()) + (r.amount || ' months')::interval, blocked = false where id = r.shop_id;
    end if;
  end if;
  update shop_requests set status = case when p_ok then 'approved' else 'rejected' end, reason = nullif(trim(p_reason), ''), decided_at = now() where id = p_req;
end $$;

-- Kod: months = 0 bo'lsa, 21 kunlik sinov (har hafta keyingi versiya ochiladi)
create function public.create_shop(p_name text, p_type text, p_code text, p_owner_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_shop uuid; v_months int;
begin
  if auth.uid() is null then raise exception 'Avval tizimga kiring'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Do''kon nomini yozing'; end if;
  select months into v_months from activation_codes where code = upper(trim(p_code)) and used_by is null for update;
  if v_months is null then raise exception 'Aktivatsiya kodi noto''g''ri yoki ishlatilgan'; end if;
  insert into shops(name, shop_type, owner_id, paid_until, trial_from)
    values (trim(p_name), coalesce(p_type,'boshqa'), auth.uid(), case when v_months = 0 then tk_today() + 20 else tk_today() + (v_months || ' months')::interval end,
            case when v_months = 0 then tk_today() end)
    returning id into v_shop;
  insert into members(shop_id, user_id, role, full_name, phone) values (v_shop, auth.uid(), 'owner', p_owner_name, p_phone);
  update activation_codes set used_by = v_shop, used_at = now() where code = upper(trim(p_code));
  return v_shop;
end $$;

create function public.admin_update_shop(p_shop uuid, p_plan integer, p_device_limit integer, p_paid_until date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  update shops set
    trial_from = case when p_plan is not null and p_plan <> plan then null else trial_from end,
    plan = coalesce(least(greatest(p_plan, 1), 3), plan),
    device_limit = coalesce(greatest(1, p_device_limit), device_limit),
    paid_until = coalesce(p_paid_until, paid_until)
  where id = p_shop;
  if p_note is not null then
    if trim(p_note) = '' then delete from shop_notes where shop_id = p_shop;
    else insert into shop_notes values (p_shop, trim(p_note)) on conflict (shop_id) do update set note = excluded.note; end if;
  end if;
end $$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := date_trunc('day', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent';
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select s.id, s.name, s.shop_type, s.plan, s.device_limit, s.paid_until, s.blocked, s.created_at, s.phone, s.address, s.ai_until, s.trial_from, s.parent_id,
      (select n.note from shop_notes n where n.shop_id = s.id) admin_note,
      (select b.name from shops b where b.id = s.parent_id) parent_name,
      (select m.phone from members m where m.shop_id = s.id and m.role = 'owner' limit 1) owner_phone,
      (select m.full_name from members m where m.shop_id = s.id and m.role = 'owner' limit 1) owner_name,
      (select count(*) from members m where m.shop_id = s.id and m.active) members,
      (select count(*) from devices d where d.shop_id = s.id) device_count,
      (select max(d.last_seen) from devices d where d.shop_id = s.id) last_seen,
      (select count(*) from products p where p.shop_id = s.id and not p.archived) products,
      (select coalesce(sum(total),0) from sales x where x.shop_id = s.id and x.returned_at is null and x.created_at >= d0) today_total,
      (select count(*) from sales x where x.shop_id = s.id and x.returned_at is null and x.created_at >= d0) today_count,
      (select coalesce(sum(total),0) from sales x where x.shop_id = s.id and x.returned_at is null and x.created_at >= d0 - interval '29 days') month_total
    from shops s) x), '[]'::jsonb);
end $$;

-- ============ Filiallar (3-versiya) ============

create function public.create_branch(p_shop uuid, p_name text, p_address text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s shops%rowtype; v uuid;
begin
  if not is_owner(p_shop) then raise exception 'Filialni faqat do''kon egasi ochadi'; end if;
  select * into s from shops where id = p_shop;
  if s.parent_id is not null then raise exception 'Filial bosh do''kondan ochiladi'; end if;
  if shop_plan(p_shop) < 3 then raise exception 'Filiallar 3-versiyada ishlaydi'; end if;
  if s.blocked or s.paid_until < tk_today() then raise exception 'Tarif muddati tugagan'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Filial nomini yozing'; end if;
  if (select count(*) from shops where parent_id = p_shop) >= 20 then raise exception '20 tadan ko''p filial ochib bo''lmaydi'; end if;
  insert into shops(name, shop_type, phone, address, owner_id, device_limit, paid_until, receipt_footer, plan, trial_from, ai_until, usd_rate, usd_auto, usd_markup, settings, parent_id)
    values (trim(p_name), s.shop_type, s.phone, nullif(trim(p_address), ''), s.owner_id, 3, s.paid_until, s.receipt_footer, s.plan, s.trial_from, s.ai_until, s.usd_rate, s.usd_auto, s.usd_markup, s.settings, s.id)
    returning id into v;
  insert into members(shop_id, user_id, role, full_name, phone) select v, user_id, 'owner', full_name, phone from members where shop_id = p_shop and user_id = auth.uid();
  return v;
end $$;

-- Tovar ko'chirish. p_items: [{"product_id","qty"}]
create function public.transfer_goods(p_from uuid, p_to uuid, p_items jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare r jsonb; p products%rowtype; t uuid; q numeric; v uuid; tot numeric := 0; js jsonb := '[]'; nf text; nt text;
begin
  if not (is_owner(p_from) and is_owner(p_to)) then raise exception 'Ko''chirishni faqat do''kon egasi qiladi'; end if;
  if p_from = p_to or (select coalesce(parent_id, id) from shops where id = p_from) <> (select coalesce(parent_id, id) from shops where id = p_to) then raise exception 'Faqat o''z filiallaringiz orasida ko''chiriladi'; end if;
  if shop_plan(p_from) < 3 then raise exception 'Filiallar 3-versiyada ishlaydi'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Tovar tanlanmagan'; end if;
  select name into nf from shops where id = p_from; select name into nt from shops where id = p_to;
  perform set_config('ombor.kind', 'kochdi', true);
  for r in select * from jsonb_array_elements(p_items) loop
    q := (r->>'qty')::numeric;
    select * into p from products where id = (r->>'product_id')::uuid and shop_id = p_from and not archived for update;
    if not found then raise exception 'Mahsulot topilmadi'; end if;
    if q is null or q <= 0 or q > p.stock then raise exception '% yetarli emas. Omborda: %', p.name, trim_scale(p.stock); end if;
    perform set_config('ombor.note', nt || ' ga', true);
    update products set stock = stock - q where id = p.id;
    select id into t from products x where x.shop_id = p_to and not x.archived and x.unit = p.unit
      and ((p.barcode is not null and x.barcode = p.barcode) or (lower(x.name) = lower(p.name) and x.size is not distinct from p.size and x.color is not distinct from p.color))
      order by (x.barcode is not distinct from p.barcode) desc, x.created_at limit 1 for update;
    perform set_config('ombor.note', nf || ' dan', true);
    if t is null then
      insert into products(shop_id, name, barcode, category, unit, is_weighed, buy_price, sell_price, stock, min_stock, photo_url, size, color, attrs, expires_on)
        values (p_to, p.name, p.barcode, p.category, p.unit, p.is_weighed, p.buy_price, p.sell_price, q, p.min_stock, p.photo_url, p.size, p.color, p.attrs, p.expires_on);
    else
      update products set stock = stock + q where id = t;
    end if;
    tot := tot + q * p.buy_price;
    js := js || jsonb_build_object('name', p.name || coalesce(' ' || p.size, ''), 'unit', p.unit, 'qty', q);
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true);
  insert into transfers(from_shop, to_shop, items, total, created_by) values (p_from, p_to, js, round(tot), auth.uid()) returning id into v;
  return v;
end $$;

-- Hamma filial bo'yicha umumiy hisobot
create function public.network_report(p_shop uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare root uuid;
begin
  if not is_owner(p_shop) then raise exception 'Faqat do''kon egasi ko''radi'; end if;
  if shop_plan(p_shop) < 3 then raise exception 'Umumiy hisobot 3-versiyada ishlaydi'; end if;
  select coalesce(parent_id, id) into root from shops where id = p_shop;
  return jsonb_build_object(
    'shops', (select coalesce(jsonb_agg(x order by x.main desc, x.revenue desc), '[]') from (
      select h.id, h.name, h.address, h.parent_id is null main, s.revenue, s.cost, s.checks, s.cash, s.card, s.debt, s.off,
        (select coalesce(sum(amount),0) from expenses e where e.shop_id = h.id and e.created_at >= p_from and e.created_at < p_to) expenses,
        (select coalesce(round(sum(stock * buy_price) filter (where stock > 0)),0) from products p where p.shop_id = h.id and not archived) stock_value,
        (select count(*) from products p where p.shop_id = h.id and not archived and stock <= min_stock) low,
        (select coalesce(sum(balance),0) from contacts c where c.shop_id = h.id and kind = 'customer' and balance > 0) debts
      from shops h cross join lateral (select coalesce(sum(total),0) revenue, coalesce(round(sum(cost)),0) cost, count(*) checks, coalesce(sum(pay_cash),0) cash, coalesce(sum(pay_card),0) card, coalesce(sum(pay_debt),0) debt, coalesce(sum(discount),0) off
        from sales where shop_id = h.id and returned_at is null and created_at >= p_from and created_at < p_to) s
      where h.id = root or (h.parent_id = root and is_owner(h.id))) x),
    'days', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
      select to_char(s.created_at at time zone 'Asia/Tashkent', 'YYYY-MM-DD') as day, sum(total) revenue, round(sum(total - cost)) profit, count(*) checks
      from sales s join shops h on h.id = s.shop_id where (h.id = root or h.parent_id = root) and is_owner(h.id) and returned_at is null and s.created_at >= p_from and s.created_at < p_to group by 1) x),
    'top', (select coalesce(jsonb_agg(x order by x.revenue desc), '[]') from (
      select i.name, i.unit, sum(i.qty) qty, sum(i.total) revenue, round(sum(i.total - i.qty * i.buy_price)) profit
      from sale_items i join sales s on s.id = i.sale_id join shops h on h.id = s.shop_id
      where (h.id = root or h.parent_id = root) and is_owner(h.id) and returned_at is null and s.created_at >= p_from and s.created_at < p_to group by 1, 2 order by 4 desc limit 20) x));
end $$;

-- ============ Dollar kursi (Markaziy bank) ============
-- fx_rates ni faqat usd-rate funksiyasi to'ldiradi

create function public.sync_usd_rate(p_shop uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s shops%rowtype; f fx_rates%rowtype; nr numeric; n int := 0;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into f from fx_rates order by day desc limit 1;
  select * into s from shops where id = p_shop for update;
  if f.day is not null and s.usd_auto then
    nr := round(f.rate + s.usd_markup);
    if s.usd_rate <> nr then n := apply_usd(p_shop, nr); end if;
    update shops set usd_updated_at = now() where id = p_shop;
    s.usd_rate := nr;
  end if;
  return jsonb_build_object('cbu', f.rate, 'date', f.day, 'rate', s.usd_rate, 'auto', s.usd_auto, 'markup', s.usd_markup, 'changed', n,
    'fresh', coalesce(f.day >= tk_today(), false),
    'hist', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'v', rate) order by day), '[]') from (select * from fx_rates order by day desc limit 7) h));
end $$;

create function public.apply_usd(p_shop uuid, p_rate numeric) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update shops set usd_rate = p_rate, usd_updated_at = now() where id = p_shop;
  if p_rate = 0 then return 0; end if;
  update products set
    sell_price = case when coalesce(nullif(attrs->>'usd_sell',''),'0')::numeric > 0 then ceil((attrs->>'usd_sell')::numeric * p_rate / 1000.0) * 1000 else sell_price end,
    buy_price  = case when coalesce(nullif(attrs->>'usd_buy',''),'0')::numeric > 0 then round((attrs->>'usd_buy')::numeric * p_rate) else buy_price end
  where shop_id = p_shop and (attrs ? 'usd_sell' or attrs ? 'usd_buy');
  get diagnostics n = row_count; return n;
end $$;

-- Qo'lda kurs yozilsa, avtomatik kurs o'chadi
create function public.set_usd_rate(p_shop uuid, p_rate numeric) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_shop) then raise exception 'Kursni faqat do''kon egasi o''zgartiradi'; end if;
  if p_rate is null or p_rate < 0 or p_rate > 1000000 then raise exception 'Kurs noto''g''ri'; end if;
  update shops set usd_auto = false where id = p_shop;
  return apply_usd(p_shop, p_rate);
end $$;

create function public.set_usd_mode(p_shop uuid, p_auto boolean, p_markup numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_shop) then raise exception 'Kursni faqat do''kon egasi o''zgartiradi'; end if;
  if p_markup is null or p_markup < 0 or p_markup > 5000 then raise exception 'Ustama noto''g''ri'; end if;
  update shops set usd_auto = p_auto, usd_markup = p_markup where id = p_shop;
  return sync_usd_rate(p_shop);
end $$;

-- ============ 2-versiya hisobotlari ============

create function public.v2_customers(p_shop uuid)
returns table(id uuid, name text, phone text, visits bigint, spent numeric, last_days int, since date, debt numeric, bonus numeric)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.phone, count(s.id), coalesce(sum(s.total), 0),
         coalesce((tk_today() - (max(s.created_at) at time zone 'Asia/Tashkent')::date)::int, 999),
         (c.created_at at time zone 'Asia/Tashkent')::date, c.balance, c.bonus
  from contacts c
  left join sales s on s.contact_id = c.id and s.shop_id = c.shop_id and s.returned_at is null
  where c.shop_id = p_shop and c.kind = 'customer' and is_member(p_shop)
  group by c.id order by 5 desc;
$$;

create function public.v2_staff(p_shop uuid, p_from timestamptz, p_to timestamptz)
returns table(name text, role text, sales_total numeric, checks_count bigint, items_count numeric, off_total numeric, back_count bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(m.full_name, case when m.role = 'owner' then 'Do''kon egasi' else 'Xodim' end),
         case when m.role = 'owner' then 'Do''kon egasi' else 'Sotuvchi' end,
         coalesce(sum(s.total) filter (where s.returned_at is null), 0), count(s.id) filter (where s.returned_at is null),
         coalesce(sum((select sum(si.qty) from sale_items si where si.sale_id = s.id)) filter (where s.returned_at is null), 0),
         coalesce(sum(s.discount) filter (where s.returned_at is null), 0), count(s.id) filter (where s.returned_at is not null)
  from members m
  left join sales s on s.shop_id = p_shop and s.seller_id = m.user_id and s.created_at >= p_from and s.created_at < p_to
  where m.shop_id = p_shop and is_owner(p_shop) and (m.active or s.id is not null)
  group by m.user_id, m.full_name, m.role order by 3 desc;
$$;


create or replace function public.v2_heat(p_shop uuid, p_from timestamptz, p_to timestamptz)
returns table(dow int, hr int, cnt bigint)
language sql stable security definer set search_path = public as $$
  select (extract(isodow from s.created_at at time zone 'Asia/Tashkent')::int - 1) as dow,
         extract(hour from s.created_at at time zone 'Asia/Tashkent')::int as hr,
         count(*) as cnt
  from sales s
  where s.shop_id = p_shop and s.returned_at is null and s.created_at >= p_from and s.created_at < p_to and is_owner(p_shop)
  group by 1, 2;
$$;

-- ============ Xavfsizlik (RLS) ============

alter table public.admins enable row level security;
alter table public.shops enable row level security;
alter table public.members enable row level security;
alter table public.activation_codes enable row level security;
alter table public.products enable row level security;
alter table public.contacts enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.debt_payments enable row level security;
alter table public.devices enable row level security;
alter table public.stock_logs enable row level security;
alter table public.expenses enable row level security;
alter table public.shop_requests enable row level security;
alter table public.installments enable row level security;
alter table public.ai_usage enable row level security;
alter table public.shifts enable row level security;
alter table public.cash_moves enable row level security;
alter table public.stock_counts enable row level security;
alter table public.transfers enable row level security;
alter table public.ai_logs enable row level security;
alter table public.shop_notes enable row level security;
alter table public.app_settings enable row level security;
alter table public.fx_rates enable row level security;
alter table public.tg_chats enable row level security;
alter table public.tg_codes enable row level security;
alter table public.tg_outbox enable row level security;
alter table public.tg_marks enable row level security;

create policy "admins_self" on public.admins for select to public
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "members_owner" on public.members for update to public
  using (is_owner(shop_id));
create policy "members_read" on public.members for select to public
  using ((is_member(shop_id) OR is_admin()));
create policy "codes_admin" on public.activation_codes for all to public
  using (is_admin())
  with check (is_admin());
create policy "contacts_rw" on public.contacts for all to public
  using (is_member(shop_id))
  with check (is_member(shop_id));
create policy "sale_items_read" on public.sale_items for select to public
  using ((EXISTS ( SELECT 1
   FROM sales s
  WHERE ((s.id = sale_items.sale_id) AND is_member(s.shop_id)))));
create policy "receipt_items_read" on public.receipt_items for select to public
  using ((EXISTS ( SELECT 1
   FROM receipts r
  WHERE ((r.id = receipt_items.receipt_id) AND is_member(r.shop_id)))));
create policy "debt_payments_read" on public.debt_payments for select to public
  using (is_member(shop_id));
create policy "devices_owner_delete" on public.devices for delete to public
  using ((is_owner(shop_id) OR is_admin()));
create policy "devices_read" on public.devices for select to public
  using ((is_member(shop_id) OR is_admin()));
create policy "products_rw" on public.products for all to public
  using (is_member(shop_id))
  with check (is_member(shop_id));
create policy "stock_logs_read" on public.stock_logs for select to public
  using (is_member(shop_id));
create policy "expenses_insert" on public.expenses for insert to public
  with check (is_member(shop_id));
create policy "expenses_read" on public.expenses for select to public
  using (is_member(shop_id));
create policy "expenses_delete" on public.expenses for delete to public
  using (is_owner(shop_id));
create policy "ai_usage_read" on public.ai_usage for select to authenticated
  using (is_member(shop_id));
create policy "sales_read" on public.sales for select to public
  using ((is_member(shop_id) OR is_admin()));
create policy "receipts_read" on public.receipts for select to public
  using ((is_member(shop_id) OR is_admin()));
create policy "shops_update" on public.shops for update to public
  using ((is_owner(id) OR is_admin()));
create policy "shops_read" on public.shops for select to public
  using ((is_member(id) OR is_admin()));
create policy "installments_read" on public.installments for select to public
  using (is_member(shop_id));
create policy "shop_requests_read" on public.shop_requests for select to public
  using ((is_owner(shop_id) OR is_admin()));
create policy "shifts_read" on public.shifts for select to authenticated using (is_member(shop_id));
create policy "cash_moves_read" on public.cash_moves for select to authenticated using (is_member(shop_id));
create policy "stock_counts_read" on public.stock_counts for select to authenticated using (is_member(shop_id));
create policy "transfers_read" on public.transfers for select to authenticated using (is_owner(from_shop) or is_owner(to_shop));
create policy "ai_logs_read" on public.ai_logs for select to authenticated using (is_owner(shop_id));
create policy "ai_logs_add" on public.ai_logs for insert to authenticated with check (is_member(shop_id));
create policy "tg_chats_read" on public.tg_chats for select to authenticated using (is_owner(shop_id));
create policy "tg_chats_del" on public.tg_chats for delete to authenticated using (is_owner(shop_id));
-- shop_notes, app_settings, fx_rates, tg_codes, tg_outbox, tg_marks: qoidasi yo'q, ularga faqat funksiyalar tegadi

-- ============ Ruxsatlar ============
-- Tizimga kirmaganlar (anon) jadvallarga umuman tegolmaydi; kirganlar RLS qoidalari ichida ishlaydi.

grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ESKI BAZADAN FARQI: eski bazada do'kon egasi o'z tarif muddati, versiyasi va AI muddatini
-- o'zi uzaytirib olishi mumkin edi. Bu yerda u faqat do'kon ma'lumotlarini o'zgartira oladi.
revoke insert, update, delete on public.shops from authenticated;
grant update (name, shop_type, phone, address, receipt_footer, settings) on public.shops to authenticated;
revoke insert, update, delete on public.members from authenticated;
grant update (active) on public.members to authenticated;
-- Qarz va bonusni qo'lda o'zgartirib bo'lmaydi, faqat funksiyalar orqali
revoke insert, update on public.contacts from authenticated;
grant insert (shop_id, kind, name, phone), update (shop_id, kind, name, phone) on public.contacts to authenticated;
revoke insert, update on public.expenses from authenticated;
grant insert (shop_id, amount, category, note, from_cash) on public.expenses to authenticated;
revoke insert, update, delete on public.ai_logs from authenticated;
grant insert (shop_id, what, who) on public.ai_logs to authenticated;
revoke all on public.shop_notes, public.app_settings, public.fx_rates, public.tg_codes, public.tg_outbox, public.tg_marks from authenticated;

-- Funksiyalarni faqat tizimga kirganlar chaqiradi; ichki yordamchilarni hech kim
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.log_stock(),
  public.set_shift(),
  public.sync_branches(),
  public.tg_low_stock(),
  public.shop_plan(uuid),
  public.my_name(uuid),
  public.tg_push(uuid, text, text),
  public.tg_report(uuid, date, int),
  public.tg_link(text, bigint, text),
  public.tg_unlink(bigint),
  public.tg_tick(),
  public.bonus_pct(uuid, uuid),
  public.shift_stats(uuid),
  public.pay_sum(int, int),
  public.apply_usd(uuid, numeric) from authenticated;

-- ============ Tovar rasmlari ============

insert into storage.buckets (id, name, public) values ('product-photos', 'product-photos', true)
  on conflict (id) do nothing;
create policy "photos write" on storage.objects for insert to authenticated
  with check (((bucket_id = 'product-photos'::text) AND public.is_member(((storage.foldername(name))[1])::uuid)));
create policy "photos read" on storage.objects for select to public
  using ((bucket_id = 'product-photos'::text));

-- To'lov cheklari: yopiq papka. Faqat ega yuklaydi, ega va admin ko'radi.
insert into storage.buckets (id, name, public) values ('pay-checks', 'pay-checks', false) on conflict (id) do nothing;
create policy "checks write" on storage.objects for insert to authenticated
  with check (bucket_id = 'pay-checks' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "checks read" on storage.objects for select to authenticated
  using (bucket_id = 'pay-checks' and (public.is_admin() or public.is_owner(((storage.foldername(name))[1])::uuid)));

-- ############################################################
-- 3-QISM: v3.sql (qarz daftari, chiqim, faoliyat tarixi, hisobot, zaxira)
-- ############################################################

-- ============ Ustun va jadvallar ============
alter table public.contacts add column if not exists address text, add column if not exists note text, add column if not exists photo_url text;
alter table public.products add column if not exists wholesale_price numeric(14,2) not null default 0,
  add column if not exists supplier_id uuid references public.contacts(id) on delete set null;
alter table public.sales add column if not exists due_on date, add column if not exists note text;
-- kind: pay = to'lov, refund = mijozga qaytarilgan pul, cancel = bekor qilingan to'lovning teskarisi
alter table public.debt_payments add column if not exists note text, add column if not exists kind text not null default 'pay',
  add column if not exists ref_id uuid references public.debt_payments(id) on delete set null,
  add column if not exists canceled_at timestamptz, add column if not exists canceled_by uuid references auth.users(id) on delete set null;

-- Qisman qaytarish: qty va total hozir mijozda qolgani, returned keyin qaytgani. Har bir qaytarish alohida yozuv
alter table public.sale_items add column if not exists returned numeric(14,3) not null default 0, add column if not exists returned_sum numeric(14,2) not null default 0;
create table if not exists public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  amount numeric(14,2) not null, cash numeric(14,2) not null default 0, card numeric(14,2) not null default 0, debt numeric(14,2) not null default 0, refund numeric(14,2) not null default 0,
  items jsonb not null default '[]',
  shift_id uuid references public.shifts(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists sale_returns_sale_idx on public.sale_returns(sale_id);
create index if not exists sale_returns_shift_idx on public.sale_returns(shift_id);
create index if not exists sales_number_idx on public.sales(shop_id, number);

-- Chekdan tashqari qarz yozuvlari: eski qarz (+) yoki tuzatish (−)
create table if not exists public.debt_adds (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  amount numeric(14,2) not null check (amount <> 0),
  due_on date, note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists debt_adds_contact_idx on public.debt_adds(shop_id, contact_id, created_at);
create index if not exists debt_payments_contact_idx on public.debt_payments(shop_id, contact_id, created_at);
create index if not exists sales_debt_idx on public.sales(shop_id, contact_id, created_at) where pay_debt > 0;

-- Kim, qachon, nima qildi. Faqat yoziladi: hech kim o'zgartira yoki o'chira olmaydi
create table if not exists public.activity (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  who text, kind text not null, text text not null, amount numeric(14,2),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists activity_shop_idx on public.activity(shop_id, created_at desc);

create or replace function public.act(p_shop uuid, p_kind text, p_text text, p_amount numeric default null) returns void
language sql security definer set search_path = public as $$
  insert into activity(shop_id, who, kind, text, amount, created_by) values (p_shop, my_name(p_shop), p_kind, left(p_text, 300), p_amount, auth.uid()) $$;

create or replace function public.dmy(d date) returns text language sql immutable set search_path = public as $$ select to_char(d, 'DD.MM.YYYY') $$;

-- ============ Shtrix-kod takrorlanmasin ============
create or replace function public.barcode_once() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  new.barcode := nullif(trim(new.barcode), '');
  if new.barcode is null or new.archived then return new; end if;
  if tg_op = 'UPDATE' and new.barcode is not distinct from old.barcode and new.archived = old.archived then return new; end if;
  perform pg_advisory_xact_lock(hashtext(new.shop_id::text || new.barcode));
  select name into v from products where shop_id = new.shop_id and barcode = new.barcode and not archived and id <> new.id limit 1;
  if v is not null then raise exception 'Bu shtrix-kod boshqa tovarda bor: %', v; end if;
  return new;
end $$;
drop trigger if exists products_barcode on public.products;
create trigger products_barcode before insert or update of barcode, archived on public.products for each row execute function public.barcode_once();

-- ============ Faoliyat tarixi triggerlari ============
create or replace function public.act_products() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; r record; v_shop uuid;
begin
  if tg_op = 'INSERT' then
    if coalesce(current_setting('ombor.kind', true), '') <> '' or coalesce(current_setting('ombor.note', true), '') <> '' then return null; end if;
    for r in select * from new_rows limit 5 loop perform act(r.shop_id, 'tovar', 'Yangi tovar: ' || r.name, r.sell_price); end loop;
    return null;
  end if;
  select count(*), min(n1.shop_id::text)::uuid into n, v_shop from new_rows n1 join old_rows o on o.id = n1.id where n1.sell_price <> o.sell_price or n1.buy_price <> o.buy_price;
  if n > 5 then perform act(v_shop, 'narx', n || ' ta tovar narxi o''zgardi');
  elsif n > 0 then
    for r in select n1.shop_id, n1.name, o.sell_price s0, n1.sell_price s1, o.buy_price b0, n1.buy_price b1 from new_rows n1 join old_rows o on o.id = n1.id
      where n1.sell_price <> o.sell_price or n1.buy_price <> o.buy_price loop
      if r.s0 <> r.s1 then perform act(r.shop_id, 'narx', r.name || ': sotuv narxi ' || fmt(r.s0) || ' → ' || fmt(r.s1), r.s1);
      else perform act(r.shop_id, 'narx', r.name || ': kelish narxi ' || fmt(r.b0) || ' → ' || fmt(r.b1), r.b1); end if;
    end loop;
  end if;
  for r in select n1.shop_id, n1.name from new_rows n1 join old_rows o on o.id = n1.id where n1.archived and not o.archived limit 20 loop
    perform act(r.shop_id, 'tovar', 'Tovar o''chirildi: ' || r.name);
  end loop;
  return null;
end $$;
drop trigger if exists products_act_ins on public.products;
create trigger products_act_ins after insert on public.products referencing new table as new_rows for each statement execute function public.act_products();
drop trigger if exists products_act_upd on public.products;
create trigger products_act_upd after update on public.products referencing old table as old_rows new table as new_rows for each statement execute function public.act_products();

create or replace function public.act_rows() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if coalesce(current_setting('ombor.restore', true), '') = '1' then return null; end if;
  if tg_table_name = 'expenses' then
    if tg_op = 'DELETE' then
      if exists (select 1 from shops where id = old.shop_id) then perform act(old.shop_id, 'xarajat', 'Xarajat o''chirildi: ' || old.category, old.amount); end if;
    else perform act(new.shop_id, 'xarajat', 'Xarajat: ' || new.category || coalesce(', ' || nullif(new.note, ''), ''), new.amount); end if;
  elsif tg_table_name = 'receipts' then
    if new.canceled_at is not null and old.canceled_at is null then perform act(new.shop_id, 'kirim', 'Kirim bekor qilindi', new.total);
    elsif old.total = 0 and new.total > 0 then
      select name into v from contacts where id = new.supplier_id;
      perform act(new.shop_id, 'kirim', 'Tovar qabul qilindi' || coalesce(': ' || v, ''), new.total);
      if new.supplier_id is not null then
        update products set supplier_id = new.supplier_id where supplier_id is null and id in (select product_id from receipt_items where receipt_id = new.id);
      end if;
    end if;
  elsif tg_table_name = 'shifts' then
    if tg_op = 'INSERT' then perform act(new.shop_id, 'smena', 'Smena ochildi', new.start_cash);
    elsif new.closed_at is not null and old.closed_at is null then perform act(new.shop_id, 'smena', 'Smena yopildi', new.counted); end if;
  elsif tg_table_name = 'stock_counts' then perform act(new.shop_id, 'ombor', 'Sanash: ' || new.items || ' ta tovar', new.plus - new.minus);
  end if;
  return null;
end $$;
drop trigger if exists expenses_act on public.expenses;
create trigger expenses_act after insert or delete on public.expenses for each row execute function public.act_rows();
drop trigger if exists receipts_act on public.receipts;
create trigger receipts_act after update of total, canceled_at on public.receipts for each row execute function public.act_rows();
drop trigger if exists shifts_act on public.shifts;
create trigger shifts_act after insert or update of closed_at on public.shifts for each row execute function public.act_rows();
drop trigger if exists stock_counts_act on public.stock_counts;
create trigger stock_counts_act after insert on public.stock_counts for each row execute function public.act_rows();

-- ============ Sotuv: qaytarish kuni, izoh, takrordan himoya ============
drop function if exists public.create_sale(uuid, jsonb, text, uuid, numeric, jsonb, numeric);
-- p_id: sayt bergan raqam. Aloqa uzilib qayta yuborilsa, ikkinchi chek ochilmaydi, birinchisi qaytadi
create or replace function public.create_sale(p_shop uuid, p_items jsonb, p_method text, p_contact uuid, p_given numeric,
  p_pay jsonb default null, p_bonus numeric default 0, p_due date default null, p_note text default null, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sale uuid := coalesce(p_id, gen_random_uuid()); v_no int; v_total numeric := 0; v_list numeric := 0; v_cost numeric := 0; it jsonb; p products%rowtype;
  q numeric; pr numeric; ls numeric; lt numeric; c1 numeric := 0; c2 numeric := 0; c3 numeric := 0; v_bonus numeric := greatest(0, coalesce(p_bonus, 0));
  v_have numeric; v_earn numeric := 0; v_off numeric; v_pct numeric := 0; v_bal numeric; o sales%rowtype;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_id is not null then
    perform pg_advisory_xact_lock(hashtext(p_id::text));
    select * into o from sales where id = p_id;
    if found then
      if o.shop_id <> p_shop then raise exception 'Ruxsat yo''q'; end if;
      return jsonb_build_object('id', o.id, 'number', o.number, 'total', o.total, 'earned', o.bonus_earned, 'balance', (select balance from contacts where id = o.contact_id), 'again', true);
    end if;
  end if;
  if (select blocked or paid_until < tk_today() from shops where id = p_shop) then
    raise exception 'Tarif muddati tugagan. Sotuv uchun muddatni uzaytiring';
  end if;
  if p_method not in ('cash','card','debt','mix') then raise exception 'To''lov turi noto''g''ri'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Savat bo''sh'; end if;
  if p_contact is not null and not exists (select 1 from contacts where id = p_contact and shop_id = p_shop and kind = 'customer') then raise exception 'Mijoz topilmadi'; end if;
  perform lock_products(p_shop, p_items);
  update shops set next_sale_no = next_sale_no + 1 where id = p_shop returning next_sale_no - 1 into v_no;
  insert into sales(id, shop_id, number, seller_id, contact_id, pay_method, total, given, note)
    values (v_sale, p_shop, v_no, auth.uid(), p_contact, p_method, 0, p_given, nullif(trim(p_note), ''));
  perform set_config('ombor.kind', 'sotuv', true);
  perform set_config('ombor.note', 'Chek #' || v_no, true);
  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from products where id = (it->>'product_id')::uuid and shop_id = p_shop for update;
    if not found then raise exception 'Mahsulot topilmadi'; end if;
    q := (it->>'qty')::numeric; pr := (it->>'price')::numeric;
    if q is null or q <= 0 or pr is null or pr < 0 then raise exception 'Son yoki narx noto''g''ri: %', p.name; end if;
    if q > p.stock then raise exception '%', p.name || case when p.stock > 0 then ' yetarli emas. Omborda: ' || p.stock::float8 else ' qolmagan' end; end if;
    ls := round(q * pr); lt := coalesce(round((it->>'sum')::numeric), ls);
    if lt < 0 or lt > ls then raise exception 'Chegirma noto''g''ri: %', p.name; end if;
    insert into sale_items(sale_id, product_id, name, unit, qty, price, buy_price, total)
      values (v_sale, p.id, p.name, p.unit, q, pr, p.buy_price, lt);
    perform set_config('ombor.price', pr::text, true);
    update products set stock = stock - q where id = p.id;
    v_total := v_total + lt; v_list := v_list + ls; v_cost := v_cost + q * p.buy_price;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);

  if p_method = 'mix' then
    c1 := coalesce((p_pay->>'cash')::numeric, 0); c2 := coalesce((p_pay->>'card')::numeric, 0); c3 := coalesce((p_pay->>'debt')::numeric, 0);
    if least(c1, c2, c3) < 0 or c1 + c2 + c3 <> v_total then raise exception 'Aralash to''lov jami summaga teng emas'; end if;
  elsif p_method = 'cash' then c1 := v_total; elsif p_method = 'card' then c2 := v_total; else c3 := v_total; end if;
  if (p_method = 'debt' or c3 > 0) and p_contact is null then raise exception 'Qarzga sotishda mijozni tanlang'; end if;

  if v_bonus > 0 then
    if p_contact is null then raise exception 'Bonus uchun mijozni tanlang'; end if;
    select bonus into v_have from contacts where id = p_contact for update;
    if v_bonus > v_have then raise exception 'Mijozda buncha bonus yo''q. Bor: %', fmt(v_have); end if;
    if v_bonus > v_list - v_total then raise exception 'Bonus summasi noto''g''ri'; end if;
  end if;
  v_off := v_list - v_total - v_bonus;
  if p_contact is not null then
    v_pct := bonus_pct(p_shop, p_contact);
    v_earn := floor((v_total - c3) * v_pct / 100); -- qarzga olingan qismiga bonus berilmaydi
    update contacts set bonus = bonus - v_bonus + v_earn, balance = balance + c3 where id = p_contact returning balance into v_bal;
  end if;
  update sales set total = v_total, cost = v_cost, pay_cash = c1, pay_card = c2, pay_debt = c3, discount = v_off, bonus_used = v_bonus, bonus_earned = v_earn,
    due_on = case when c3 > 0 then p_due end where id = v_sale;
  perform act(p_shop, 'sotuv', 'Chek #' || v_no || case when c3 > 0 then ', qarzga ' || fmt(c3) || ': ' || coalesce((select name from contacts where id = p_contact), '') else '' end, v_total);
  if v_list > 0 and v_off > v_list * 0.1 then
    perform tg_push(p_shop, 'off', '🏷 Katta chegirma: ' || fmt(v_off) || ' so''m (' || round(v_off / v_list * 100) || E'%)\nChek #' || v_no || ', jami ' || fmt(v_total) || E' so''m\nSotuvchi: ' || coalesce(my_name(p_shop), ''));
  end if;
  return jsonb_build_object('id', v_sale, 'number', v_no, 'total', v_total, 'earned', v_earn, 'balance', v_bal);
end $$;

drop function if exists public.sell_installment(uuid, jsonb, uuid, numeric, text, integer, date);
create or replace function public.sell_installment(p_shop uuid, p_items jsonb, p_contact uuid, p_down numeric, p_down_method text, p_months integer, p_first date, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; v_total numeric; v_down numeric := greatest(coalesce(p_down, 0), 0); v_rest numeric; v_monthly numeric; v_id uuid; i installments%rowtype;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_contact is null then raise exception 'Muddatli sotuvda mijozni tanlang'; end if;
  if p_months is null or p_months < 1 or p_months > 36 then raise exception 'Muddat 1 oydan 36 oygacha bo''lishi kerak'; end if;
  r := create_sale(p_shop, p_items, 'debt', p_contact, null, p_id => p_id);
  if r ? 'again' then
    select * into i from installments where sale_id = p_id;
    return r || jsonb_build_object('installment', i.id, 'monthly', i.monthly, 'rest', i.total - i.down);
  end if;
  v_total := (r->>'total')::numeric;
  if v_down >= v_total then raise exception 'Boshlang''ich to''lov jami summadan kam bo''lishi kerak'; end if;
  if v_down > 0 then
    insert into debt_payments(shop_id, contact_id, amount, method, created_by, note) values (p_shop, p_contact, v_down, coalesce(nullif(p_down_method, ''), 'cash'), auth.uid(), 'Boshlang''ich to''lov, chek #' || (r->>'number'));
    update contacts set balance = balance - v_down where id = p_contact and shop_id = p_shop;
  end if;
  v_rest := v_total - v_down;
  v_monthly := ceil(v_rest / p_months / 1000.0) * 1000;
  insert into installments(shop_id, contact_id, sale_id, total, down, months, monthly, start_date)
    values (p_shop, p_contact, (r->>'id')::uuid, v_total, v_down, p_months, v_monthly, coalesce(p_first, (tk_today() + interval '1 month')::date))
    returning id into v_id;
  return r || jsonb_build_object('installment', v_id, 'monthly', v_monthly, 'rest', v_rest);
end $$;

-- Chek qaytarilsa: mijoz qarzini to'lab bo'lgan bo'lsa, ortig'i pul bo'lib qaytadi (qarz manfiy bo'lmaydi)
drop function if exists public.return_sale(uuid);
create or replace function public.return_sale(p_sale uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; it record; v_inst installments%rowtype; v_bal numeric; v_ref numeric := 0;
begin
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Chek topilmadi'; end if;
  if not is_member(s.shop_id) then raise exception 'Ruxsat yo''q'; end if;
  if s.returned_at is not null then raise exception 'Bu chek allaqachon qaytarilgan'; end if;
  perform set_config('ombor.kind', 'qaytdi', true);
  perform set_config('ombor.note', 'Chek #' || s.number || ' qaytarildi', true);
  for it in select product_id, qty, price from sale_items where sale_id = s.id and product_id is not null and qty > 0 order by product_id loop
    perform set_config('ombor.price', it.price::text, true);
    update products set stock = stock + it.qty where id = it.product_id;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  if s.contact_id is not null then
    select balance into v_bal from contacts where id = s.contact_id for update;
    select * into v_inst from installments where sale_id = s.id;
    if found then
      v_bal := v_bal - (v_inst.total - v_inst.down - v_inst.paid); v_ref := v_inst.down + v_inst.paid;
      update installments set closed_at = now() where id = v_inst.id;
    else v_bal := v_bal - s.pay_debt; end if;
    if v_bal < 0 then v_ref := v_ref - v_bal; v_bal := 0; end if;
    update contacts set balance = v_bal, bonus = greatest(0, bonus + s.bonus_used - s.bonus_earned) where id = s.contact_id;
    if v_ref > 0 then
      insert into debt_payments(shop_id, contact_id, amount, method, created_by, kind, note) values (s.shop_id, s.contact_id, -v_ref, 'cash', auth.uid(), 'refund', 'Chek #' || s.number || ' qaytarildi');
    end if;
  end if;
  update sales set returned_at = now(), returned_by = auth.uid(),
    return_shift_id = (select id from shifts where shop_id = s.shop_id and closed_at is null) where id = s.id;
  perform act(s.shop_id, 'qaytarish', 'Chek #' || s.number || ' qaytarildi', s.total);
  perform tg_push(s.shop_id, 'back', '↩️ Chek #' || s.number || E' qaytarildi\nSumma: ' || fmt(s.total) || E' so''m\nKim: ' || coalesce(my_name(s.shop_id), ''));
  return jsonb_build_object('refund', v_ref);
end $$;

-- ============ Qarz ============
drop function if exists public.pay_debt(uuid, uuid, numeric, text);
create or replace function public.pay_debt(p_shop uuid, p_contact uuid, p_amount numeric, p_method text, p_note text default null, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c contacts%rowtype; v_left numeric := p_amount; i record; v_take numeric; v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from contacts where id = p_contact and shop_id = p_shop for update;
  if not found then raise exception 'Mijoz topilmadi'; end if;
  if exists (select 1 from debt_payments where id = v_id and shop_id = p_shop) then return jsonb_build_object('id', v_id, 'after', c.balance, 'again', true); end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then raise exception 'Summa noto''g''ri'; end if;
  if p_method not in ('cash', 'card') then raise exception 'To''lov turi noto''g''ri'; end if;
  if p_amount > c.balance then raise exception 'To''lov qarzdan ko''p. Qarz: % so''m', fmt(greatest(c.balance, 0)); end if;
  insert into debt_payments(id, shop_id, contact_id, amount, method, created_by, note) values (v_id, p_shop, p_contact, p_amount, p_method, auth.uid(), nullif(trim(p_note), ''));
  update contacts set balance = balance - p_amount where id = p_contact;
  for i in select * from installments where shop_id = p_shop and contact_id = p_contact and closed_at is null order by created_at for update loop
    exit when v_left <= 0;
    v_take := least(v_left, i.total - i.down - i.paid);
    update installments set paid = paid + v_take, closed_at = case when paid + v_take >= total - down then now() else null end where id = i.id;
    v_left := v_left - v_take;
  end loop;
  perform act(p_shop, 'qarz', case when c.kind = 'customer' then 'Qarz to''lovi: ' else 'Yetkazib beruvchiga to''lov: ' end || c.name, p_amount);
  return jsonb_build_object('id', v_id, 'before', c.balance, 'after', c.balance - p_amount);
end $$;

-- Xato kiritilgan to'lov o'chirilmaydi: bekor qilingani yozilib qoladi
create or replace function public.payment_cancel(p_payment uuid, p_note text) returns numeric
language plpgsql security definer set search_path = public as $$
declare d debt_payments%rowtype; c contacts%rowtype; v_left numeric; i record; v_take numeric;
begin
  select * into d from debt_payments where id = p_payment for update;
  if not found then raise exception 'To''lov topilmadi'; end if;
  if not is_owner(d.shop_id) then raise exception 'To''lovni faqat do''kon egasi bekor qiladi'; end if;
  if d.kind <> 'pay' or d.canceled_at is not null then raise exception 'Bu to''lov allaqachon bekor qilingan'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Sababini yozing'; end if;
  if exists (select 1 from installments where shop_id = d.shop_id and contact_id = d.contact_id and down = d.amount and d.note like 'Boshlang%') then
    raise exception 'Muddatli sotuvning boshlang''ich to''lovi chekni qaytarish orqali bekor qilinadi'; end if;
  select * into c from contacts where id = d.contact_id for update;
  update debt_payments set canceled_at = now(), canceled_by = auth.uid() where id = d.id;
  insert into debt_payments(shop_id, contact_id, amount, method, created_by, kind, ref_id, note) values (d.shop_id, d.contact_id, -d.amount, d.method, auth.uid(), 'cancel', d.id, trim(p_note));
  update contacts set balance = balance + d.amount where id = d.contact_id;
  v_left := d.amount;
  for i in select x.* from installments x left join sales s on s.id = x.sale_id where x.shop_id = d.shop_id and x.contact_id = d.contact_id and x.paid > 0 and s.returned_at is null order by x.created_at desc for update of x loop
    exit when v_left <= 0;
    v_take := least(v_left, i.paid);
    update installments set paid = paid - v_take, closed_at = null where id = i.id;
    v_left := v_left - v_take;
  end loop;
  perform act(d.shop_id, 'qarz', 'To''lov bekor qilindi: ' || c.name || ' (' || trim(p_note) || ')', d.amount);
  return c.balance + d.amount;
end $$;

-- Cheksiz qarz qo'shish (+) yoki tuzatish (−, faqat ega, sababi bilan)
create or replace function public.add_debt(p_shop uuid, p_contact uuid, p_amount numeric, p_due date default null, p_note text default null, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c contacts%rowtype; v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from contacts where id = p_contact and shop_id = p_shop for update;
  if not found then raise exception 'Mijoz topilmadi'; end if;
  if exists (select 1 from debt_adds where id = v_id and shop_id = p_shop) then return jsonb_build_object('id', v_id, 'after', c.balance, 'again', true); end if;
  if coalesce(p_amount, 0) = 0 or abs(p_amount) > 1e11 then raise exception 'Summa noto''g''ri'; end if;
  if p_amount < 0 then
    if not is_owner(p_shop) then raise exception 'Qarzni faqat do''kon egasi kamaytiradi'; end if;
    if coalesce(trim(p_note), '') = '' then raise exception 'Tuzatish sababini yozing'; end if;
    if c.balance + p_amount < 0 then raise exception 'Qarz manfiy bo''lmaydi. Hozirgi qarz: % so''m', fmt(greatest(c.balance, 0)); end if;
  end if;
  insert into debt_adds(id, shop_id, contact_id, amount, due_on, note, created_by) values (v_id, p_shop, p_contact, p_amount, case when p_amount > 0 then p_due end, nullif(trim(p_note), ''), auth.uid());
  update contacts set balance = balance + p_amount where id = p_contact;
  perform act(p_shop, 'qarz', case when p_amount > 0 then 'Qarz qo''shildi: ' else 'Qarz tuzatildi: ' end || c.name || coalesce(' (' || nullif(trim(p_note), '') || ')', ''), p_amount);
  return jsonb_build_object('id', v_id, 'before', c.balance, 'after', c.balance + p_amount);
end $$;

-- Qaytarish kunini o'zgartirish (chek yoki qo'shilgan qarz)
create or replace function public.set_due(p_shop uuid, p_id uuid, p_due date) returns void
language plpgsql security definer set search_path = public as $$
declare v_old date; v_name text;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select s.due_on, c.name into v_old, v_name from sales s join contacts c on c.id = s.contact_id where s.id = p_id and s.shop_id = p_shop and s.pay_debt > 0 and s.returned_at is null;
  if found then update sales set due_on = p_due where id = p_id;
  else
    select d.due_on, c.name into v_old, v_name from debt_adds d join contacts c on c.id = d.contact_id where d.id = p_id and d.shop_id = p_shop and d.amount > 0;
    if not found then raise exception 'Qarz topilmadi'; end if;
    update debt_adds set due_on = p_due where id = p_id;
  end if;
  perform act(p_shop, 'qarz', v_name || ': qaytarish kuni ' || coalesce(dmy(v_old), 'yo''q') || ' → ' || coalesce(dmy(p_due), 'yo''q'));
end $$;

-- Ochiq qarzlar qatorma-qator (muddatni hisoblash uchun), oxirgi to'lovlar va bugun qaytarilgani
create or replace function public.debt_book(p_shop uuid, p_kind text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := tk_today()::timestamp at time zone 'Asia/Tashkent';
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return jsonb_build_object(
    'credits', coalesce((select jsonb_agg(x order by x.at) from (
      select s.id, s.contact_id, s.created_at at, s.pay_debt amount, s.due_on, s.number, s.note, exists (select 1 from installments i where i.sale_id = s.id) inst
        from sales s join contacts c on c.id = s.contact_id where s.shop_id = p_shop and p_kind = 'customer' and s.pay_debt > 0 and s.returned_at is null and c.balance > 0
      union all select r.id, r.supplier_id, r.created_at, r.total - r.paid, null, null, null, false
        from receipts r join contacts c on c.id = r.supplier_id where r.shop_id = p_shop and p_kind = 'supplier' and r.canceled_at is null and r.total > r.paid and c.balance > 0
      union all select a.id, a.contact_id, a.created_at, a.amount, a.due_on, null, a.note, false
        from debt_adds a join contacts c on c.id = a.contact_id where a.shop_id = p_shop and c.kind = p_kind and a.amount > 0 and c.balance > 0) x), '[]'),
    'last', coalesce((select jsonb_agg(x) from (select distinct on (d.contact_id) d.contact_id, d.created_at at, d.amount from debt_payments d join contacts c on c.id = d.contact_id
      where d.shop_id = p_shop and c.kind = p_kind and d.kind = 'pay' and d.canceled_at is null order by d.contact_id, d.created_at desc) x), '[]'),
    'paid_today', coalesce((select sum(d.amount) from debt_payments d join contacts c on c.id = d.contact_id where d.shop_id = p_shop and c.kind = p_kind and d.kind <> 'refund' and d.created_at >= d0), 0));
end $$;

-- Bitta mijozning to'liq qarz daftari (eng yangi 400 ta yozuv)
create or replace function public.debt_ledger(p_shop uuid, p_contact uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(x order by x.at desc) from (select * from (
    select s.id, 'sale' kind, s.created_at at, s.pay_debt + rr.debt delta, s.pay_debt + rr.debt amount, s.total + rr.amount total, s.total + rr.amount - s.pay_debt - rr.debt paid, s.pay_method method, s.number, s.due_on, s.note,
      s.returned_at is not null canceled, (select full_name from members where shop_id = p_shop and user_id = s.seller_id) who,
      (select jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'qty', i.qty + i.returned, 'price', i.price, 'total', i.total + i.returned_sum)) from sale_items i where i.sale_id = s.id) items
      from sales s cross join lateral (select coalesce(sum(x.debt), 0) debt, coalesce(sum(x.amount), 0) amount from sale_returns x where x.sale_id = s.id) rr
      where s.shop_id = p_shop and s.contact_id = p_contact and s.pay_debt + rr.debt > 0
    union all select x.id, 'return', x.created_at, -x.debt, x.debt, x.amount, null, null, s.number, null, (select string_agg(e->>'name', ', ') from jsonb_array_elements(x.items) e), false,
      (select full_name from members where shop_id = p_shop and user_id = x.created_by), null
      from sale_returns x join sales s on s.id = x.sale_id where s.shop_id = p_shop and s.contact_id = p_contact and x.debt > 0
    union all select s.id, 'return', s.returned_at, -s.pay_debt, s.pay_debt, s.total, null, null, s.number, null, null, false,
      (select full_name from members where shop_id = p_shop and user_id = s.returned_by), null
      from sales s where s.shop_id = p_shop and s.contact_id = p_contact and s.pay_debt > 0 and s.returned_at is not null
    union all select r.id, 'receipt_cancel', r.canceled_at, r.paid - r.total, r.total - r.paid, r.total, null, null, null, null, null, false, null, null
      from receipts r where r.shop_id = p_shop and r.supplier_id = p_contact and r.total > r.paid and r.canceled_at is not null
    union all select r.id, 'receipt', r.created_at, r.total - r.paid, r.total - r.paid, r.total, r.paid, null, null, null, null, r.canceled_at is not null,
      (select full_name from members where shop_id = p_shop and user_id = r.created_by),
      (select jsonb_agg(jsonb_build_object('name', p.name, 'unit', p.unit, 'qty', i.qty, 'price', i.buy_price, 'total', round(i.qty * i.buy_price))) from receipt_items i join products p on p.id = i.product_id where i.receipt_id = r.id)
      from receipts r where r.shop_id = p_shop and r.supplier_id = p_contact and r.total > r.paid
    union all select d.id, d.kind, d.created_at, -d.amount, d.amount, null, null, d.method, null, null, d.note, d.canceled_at is not null,
      (select full_name from members where shop_id = p_shop and user_id = d.created_by), null
      from debt_payments d where d.shop_id = p_shop and d.contact_id = p_contact
    union all select a.id, 'add', a.created_at, a.amount, a.amount, null, null, null, null, a.due_on, a.note, false,
      (select full_name from members where shop_id = p_shop and user_id = a.created_by), null
      from debt_adds a where a.shop_id = p_shop and a.contact_id = p_contact) y order by at desc limit 400) x), '[]');
end $$;

-- ============ Chiqim: buzilgan, yo'qolgan, o'ziga olingan tovar ============
drop function if exists public.stock_out(uuid, jsonb, text, text);
create or replace function public.stock_out(p_shop uuid, p_rows jsonb, p_reason text, p_note text default null, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare done jsonb; r jsonb; p products%rowtype; q numeric; n int := 0; v numeric := 0; v_name text;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Sababini tanlang'; end if;
  if coalesce(jsonb_array_length(p_rows), 0) = 0 then raise exception 'Tovar tanlanmagan'; end if;
  done := op_begin(p_shop, p_id); if done is not null then return done; end if;
  perform lock_products(p_shop, p_rows);
  perform set_config('ombor.kind', 'chiqim', true); perform set_config('ombor.note', trim(p_reason) || coalesce(': ' || nullif(trim(p_note), ''), ''), true);
  for r in select * from jsonb_array_elements(p_rows) loop
    select * into p from products where id = (r->>'product_id')::uuid and shop_id = p_shop for update;
    if not found then raise exception 'Mahsulot topilmadi'; end if;
    q := (r->>'qty')::numeric;
    if q is null or q <= 0 or q > p.stock then raise exception '% yetarli emas. Omborda: %', p.name, p.stock::float8; end if;
    perform set_config('ombor.price', p.buy_price::text, true);
    update products set stock = stock - q where id = p.id;
    n := n + 1; v := v + q * p.buy_price; v_name := p.name;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  perform act(p_shop, 'ombor', 'Chiqim (' || trim(p_reason) || '): ' || case when n = 1 then v_name else n || ' ta tovar' end, round(v));
  return op_end(p_id, jsonb_build_object('items', n, 'total', round(v)));
end $$;

-- ============ Hisobot: kunma-kun ============
create or replace function public.day_report(p_shop uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o boolean := is_owner(p_shop);
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((with
    s as (select (created_at at time zone 'Asia/Tashkent')::date d, sum(total) revenue, sum(cost) cost, count(*) checks, sum(pay_cash) cash, sum(pay_card) card, sum(pay_debt) debt, sum(discount) off
      from sales where shop_id = p_shop and returned_at is null and created_at >= p_from and created_at < p_to group by 1),
    p as (select (d.created_at at time zone 'Asia/Tashkent')::date d, sum(d.amount) filter (where c.kind = 'customer') debt_in, sum(d.amount) filter (where c.kind = 'supplier') debt_out
      from debt_payments d join contacts c on c.id = d.contact_id where d.shop_id = p_shop and d.created_at >= p_from and d.created_at < p_to group by 1),
    e as (select (created_at at time zone 'Asia/Tashkent')::date d, sum(amount) v from expenses where shop_id = p_shop and created_at >= p_from and created_at < p_to group by 1),
    k as (select (created_at at time zone 'Asia/Tashkent')::date d, sum(-delta * coalesce(price, 0)) v from stock_logs where shop_id = p_shop and kind = 'chiqim' and created_at >= p_from and created_at < p_to group by 1),
    a as (select d from s union select d from p union select d from e union select d from k)
    select jsonb_agg(jsonb_build_object('day', a.d, 'revenue', coalesce(s.revenue,0), 'profit', case when o then coalesce(round(s.revenue - s.cost),0) end, 'checks', coalesce(s.checks,0), 'cash', coalesce(s.cash,0),
      'card', coalesce(s.card,0), 'debt', coalesce(s.debt,0), 'off', coalesce(s.off,0), 'debt_in', coalesce(p.debt_in,0), 'debt_out', coalesce(p.debt_out,0), 'expenses', case when o then coalesce(e.v,0) end, 'loss', case when o then coalesce(round(k.v),0) end) order by a.d)
    from a left join s using (d) left join p using (d) left join e using (d) left join k using (d)), '[]');
end $$;

-- ============ Zaxira nusxa (faqat ega) ============
create or replace function public.backup_shop(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t text; v jsonb; r jsonb := '{}';
begin
  if not is_owner(p_shop) then raise exception 'Zaxira nusxani faqat do''kon egasi oladi'; end if;
  foreach t in array array['products','contacts','sales','sale_returns','receipts','debt_payments','debt_adds','installments','expenses','shifts','cash_moves','stock_counts','stock_logs','activity'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where shop_id = $1', t) into v using p_shop;
    r := r || jsonb_build_object(t, v);
  end loop;
  return r || jsonb_build_object(
    'shop', (select jsonb_build_object('name', name, 'shop_type', shop_type, 'phone', phone, 'address', address, 'receipt_footer', receipt_footer, 'settings', settings) from shops where id = p_shop),
    'sale_items', (select coalesce(jsonb_agg(to_jsonb(i)), '[]') from sale_items i join sales s on s.id = i.sale_id where s.shop_id = p_shop),
    'receipt_items', (select coalesce(jsonb_agg(to_jsonb(i)), '[]') from receipt_items i join receipts x on x.id = i.receipt_id where x.shop_id = p_shop));
end $$;

-- ============ Profil: ismni o'zi o'zgartiradi ============
create or replace function public.set_my_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Avval kiring'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Ismingizni yozing'; end if;
  update members set full_name = left(trim(p_name), 80) where user_id = auth.uid();
end $$;

-- ============ Takrorlanmaslik ============
-- Internet uzilib, ish qayta yuborilsa, baza uni ikkinchi marta bajarmaydi: birinchi natijani qaytaradi
create table if not exists public.ops (
  id uuid primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  result jsonb,
  created_at timestamptz not null default now()
);
alter table public.ops enable row level security;
revoke all on public.ops from public, anon, authenticated;
grant all on public.ops to service_role;

-- null = yangi ish; aks holda oldingi natija
create or replace function public.op_begin(p_shop uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_id is null then return null; end if;
  insert into ops(id, shop_id) values (p_id, p_shop) on conflict (id) do nothing;
  if found then return null; end if;
  select coalesce(result, '{}') into v from ops where id = p_id and shop_id = p_shop;
  if v is null then raise exception 'Ruxsat yo''q'; end if;
  return v;
end $$;
create or replace function public.op_end(p_id uuid, p_result jsonb) returns jsonb
language sql security definer set search_path = public as $$ update ops set result = p_result where id = p_id; select p_result $$;

-- Tovarlar doim bir xil tartibda band qilinadi: ikki kassir bir-birini kutib qolmaydi
create or replace function public.lock_products(p_shop uuid, p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from products where shop_id = p_shop and id in (select nullif(x->>'product_id', '')::uuid from jsonb_array_elements(p_rows) x) order by id for update;
end $$;

-- Eski funksiyalar ichkarida qoladi, tashqaridan raqamli yangisi chaqiriladi
do $wrap$ begin
  if to_regprocedure('public.apply_count_0(uuid,jsonb)') is null then alter function public.apply_count(uuid, jsonb) rename to apply_count_0; end if;
  if to_regprocedure('public.import_products_0(uuid,jsonb,text)') is null then alter function public.import_products(uuid, jsonb, text) rename to import_products_0; end if;
  if to_regprocedure('public.transfer_goods_0(uuid,uuid,jsonb)') is null then alter function public.transfer_goods(uuid, uuid, jsonb) rename to transfer_goods_0; end if;
  if to_regprocedure('public.shift_move_0(uuid,numeric,text)') is null then alter function public.shift_move(uuid, numeric, text) rename to shift_move_0; end if;
end $wrap$;

create or replace function public.apply_count(p_shop uuid, p_rows jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; rows jsonb;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  v := op_begin(p_shop, p_id); if v is not null then return v; end if;
  perform lock_products(p_shop, p_rows);
  -- Sanash paytida sotilgani hisobga olinadi: qoldiq 0 dan past tushmaydi
  select jsonb_agg(case when p.id is null or (r->>'counted')::numeric < 0 then r
      else r || jsonb_build_object('counted', greatest((r->>'counted')::numeric, (r->>'seen')::numeric - p.stock)) end)
    into rows from jsonb_array_elements(p_rows) r left join products p on p.id = (r->>'product_id')::uuid and p.shop_id = p_shop and p.stock >= 0;
  return op_end(p_id, apply_count_0(p_shop, coalesce(rows, '[]')));
end $$;

create or replace function public.import_products(p_shop uuid, p_rows jsonb, p_mode text, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not is_owner(p_shop) then raise exception 'Excel''dan faqat do''kon egasi kiritadi'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where least((r->>'buy')::numeric, (r->>'stock')::numeric, (r->>'min')::numeric) < 0) then raise exception 'Manfiy son yozilgan qator bor'; end if;
  v := op_begin(p_shop, p_id); if v is not null then return v; end if;
  return op_end(p_id, import_products_0(p_shop, p_rows, p_mode));
end $$;

create or replace function public.transfer_goods(p_from uuid, p_to uuid, p_items jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v jsonb; t uuid;
begin
  if not is_owner(p_from) then raise exception 'Ko''chirishni faqat do''kon egasi qiladi'; end if;
  v := op_begin(p_from, p_id); if v is not null then return (v->>'id')::uuid; end if;
  t := transfer_goods_0(p_from, p_to, p_items);
  perform op_end(p_id, jsonb_build_object('id', t));
  return t;
end $$;

create or replace function public.shift_move(p_shop uuid, p_amount numeric, p_note text, p_id uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if op_begin(p_shop, p_id) is not null then return; end if;
  perform shift_move_0(p_shop, p_amount, p_note);
end $$;

create or replace function public.add_expense(p_shop uuid, p_amount numeric, p_category text, p_note text, p_cash boolean, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(p_id, gen_random_uuid());
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Summani yozing'; end if;
  if op_begin(p_shop, p_id) is not null then return v; end if;
  insert into expenses(id, shop_id, amount, category, note, from_cash) values (v, p_shop, p_amount, coalesce(nullif(trim(p_category), ''), 'Boshqa'), nullif(trim(p_note), ''), coalesce(p_cash, true));
  return v;
end $$;

-- ============ Kirim: tekshiruv va takrorlanmaslik ============
drop function if exists public.receive_goods(uuid, jsonb, uuid, numeric);
create or replace function public.receive_goods(p_shop uuid, p_rows jsonb, p_supplier uuid, p_paid numeric, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_rec uuid := coalesce(p_id, gen_random_uuid()); v_total numeric := 0; r jsonb; v_pid uuid; v_sup text; v_exp date; v_attrs jsonb; q numeric; b numeric; v_paid numeric := coalesce(p_paid, 0);
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if op_begin(p_shop, p_id) is not null then return v_rec; end if;
  if coalesce(jsonb_array_length(p_rows), 0) = 0 then raise exception 'Tovar tanlanmagan'; end if;
  if p_supplier is not null then
    select name into v_sup from contacts where id = p_supplier and shop_id = p_shop and kind = 'supplier';
    if v_sup is null then raise exception 'Yetkazib beruvchi topilmadi'; end if;
  end if;
  perform lock_products(p_shop, p_rows);
  insert into receipts(id, shop_id, supplier_id, paid, created_by) values (v_rec, p_shop, p_supplier, v_paid, auth.uid());
  perform set_config('ombor.kind', 'kirim', true);
  perform set_config('ombor.note', coalesce(v_sup, ''), true);
  for r in select * from jsonb_array_elements(p_rows) loop
    v_pid := nullif(r->>'product_id', '')::uuid; q := (r->>'qty')::numeric; b := coalesce((r->>'buy')::numeric, 0);
    if q is null or q <= 0 then raise exception 'Soni noto''g''ri: %', coalesce(r->>'name', ''); end if;
    if b < 0 or coalesce((r->>'sell')::numeric, 0) < 0 then raise exception 'Narxi noto''g''ri: %', coalesce(r->>'name', ''); end if;
    v_exp := nullif(r->>'expires_on', '')::date;
    v_attrs := case when jsonb_typeof(r->'attrs') = 'object' then r->'attrs' else '{}'::jsonb end;
    if v_pid is null then
      if coalesce(trim(r->>'name'), '') = '' then raise exception 'Tovar nomi yozilmagan'; end if;
      insert into products(shop_id, name, unit, is_weighed, buy_price, sell_price, stock, size, color, photo_url, barcode, category, attrs, expires_on)
        values (p_shop, trim(r->>'name'), coalesce(r->>'unit', 'dona'), coalesce(r->>'unit', 'dona') = 'kg', b, coalesce((r->>'sell')::numeric, 0), 0,
          nullif(r->>'size', ''), nullif(r->>'color', ''), nullif(r->>'photo_url', ''), nullif(r->>'barcode', ''), nullif(r->>'category', ''), v_attrs, v_exp)
        returning id into v_pid;
    else
      update products set archived = false,
        buy_price = coalesce(nullif(b, 0), buy_price), sell_price = coalesce(nullif((r->>'sell')::numeric, 0), sell_price),
        photo_url = coalesce(nullif(r->>'photo_url', ''), photo_url), category = coalesce(category, nullif(r->>'category', '')), attrs = attrs || v_attrs,
        -- eng yaqin muddat saqlanadi (eski partiya hali sotilmagan bo'lsa)
        expires_on = case when v_exp is null then expires_on when expires_on is null or stock <= 0 then v_exp else least(expires_on, v_exp) end
      where id = v_pid and shop_id = p_shop;
      if not found then raise exception 'Mahsulot topilmadi: %', coalesce(r->>'name', ''); end if;
    end if;
    perform set_config('ombor.price', b::text, true);
    update products set stock = stock + q where id = v_pid;
    insert into receipt_items(receipt_id, product_id, qty, buy_price) values (v_rec, v_pid, q, b);
    v_total := v_total + q * b;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  v_total := round(v_total);
  if v_paid < 0 then raise exception 'To''langan summa noto''g''ri'; end if;
  if p_supplier is not null and v_paid > v_total then raise exception 'To''langan pul kirim summasidan ko''p (% so''m). Eski qarzni Qarzlar bo''limidan to''lang', fmt(v_total); end if;
  update receipts set total = v_total where id = v_rec;
  if p_supplier is not null then update contacts set balance = balance + (v_total - v_paid) where id = p_supplier; end if;
  return v_rec;
end $$;

-- Kirimdan sotib bo'lingan tovarni ayirib bo'lmaydi: qoldiq manfiy bo'lib qolmaydi
create or replace function public.receipt_cancel(p_receipt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r receipts%rowtype; it record;
begin
  select * into r from receipts where id = p_receipt for update;
  if not found then raise exception 'Kirim topilmadi'; end if;
  if not is_owner(r.shop_id) then raise exception 'Kirimni faqat do''kon egasi bekor qiladi'; end if;
  if r.canceled_at is not null then raise exception 'Allaqachon bekor qilingan'; end if;
  perform set_config('ombor.kind', 'tuzatish', true); perform set_config('ombor.note', 'Kirim bekor qilindi', true);
  for it in select product_id, sum(qty) qty from receipt_items where receipt_id = r.id group by product_id order by product_id loop
    update products set stock = stock - it.qty where id = it.product_id and stock >= it.qty;
    if not found then raise exception '%', (select name || ': bu kirimdan sotib bo''lingan. Omborda faqat ' || greatest(stock, 0)::float8 || ' qoldi' from products where id = it.product_id); end if;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true);
  if r.supplier_id is not null then update contacts set balance = balance - (r.total - r.paid) where id = r.supplier_id; end if;
  update receipts set canceled_at = now() where id = r.id;
end $$;

create or replace function public.receipt_update_item(p_item uuid, p_qty numeric, p_buy numeric) returns void
language plpgsql security definer set search_path = public as $$
declare it receipt_items%rowtype; r receipts%rowtype; v_new numeric;
begin
  select x.* into r from receipts x join receipt_items i on i.receipt_id = x.id where i.id = p_item for update of x;
  if not found then raise exception 'Qator topilmadi'; end if;
  if not is_owner(r.shop_id) then raise exception 'Kirimni faqat do''kon egasi tahrirlaydi'; end if;
  if r.canceled_at is not null then raise exception 'Bu kirim bekor qilingan'; end if;
  if p_qty is null or p_qty < 0 or p_buy is null or p_buy < 0 then raise exception 'Son yoki narx noto''g''ri'; end if;
  select * into it from receipt_items where id = p_item for update;
  if not found then raise exception 'Qator topilmadi'; end if;
  perform set_config('ombor.kind', 'tuzatish', true); perform set_config('ombor.note', 'Kirim tahrirlandi', true); perform set_config('ombor.price', p_buy::text, true);
  update products set stock = stock + (p_qty - it.qty), buy_price = case when p_buy > 0 then p_buy else buy_price end
    where id = it.product_id and (p_qty >= it.qty or stock >= it.qty - p_qty);
  if not found then raise exception '%', (select name || ': bu kirimdan sotib bo''lingan. Omborda faqat ' || greatest(stock, 0)::float8 || ' qoldi' from products where id = it.product_id); end if;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  if p_qty = 0 then delete from receipt_items where id = p_item; else update receipt_items set qty = p_qty, buy_price = p_buy where id = p_item; end if;
  select round(coalesce(sum(qty * buy_price), 0)) into v_new from receipt_items where receipt_id = r.id;
  update receipts set total = v_new where id = r.id;
  if r.supplier_id is not null then update contacts set balance = balance - r.total + v_new where id = r.supplier_id; end if;
end $$;

-- ============ Chekdan ayrim tovarlarni qaytarish ============
create or replace function public.return_items(p_sale uuid, p_items jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; it record; v jsonb; n int := 0; q numeric; t numeric; v_sum numeric := 0; v_cost numeric := 0; js jsonb := '[]'; nm text := '';
  c1 numeric; c2 numeric; c3 numeric; bu numeric := 0; be numeric := 0; ofx numeric := 0; v_bal numeric; v_ref numeric := 0;
begin
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Chek topilmadi'; end if;
  if not is_member(s.shop_id) then raise exception 'Ruxsat yo''q'; end if;
  v := op_begin(s.shop_id, p_id); if v is not null then return v; end if;
  if s.returned_at is not null then raise exception 'Bu chek allaqachon qaytarilgan'; end if;
  if exists (select 1 from installments where sale_id = s.id) then raise exception 'Bo''lib to''lashga sotilgan chek faqat to''liq qaytariladi'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Tovar tanlanmagan'; end if;
  create temp table if not exists want_items(id uuid, q numeric) on commit drop;
  truncate want_items;
  insert into want_items select (x->>'id')::uuid, sum((x->>'qty')::numeric) from jsonb_array_elements(p_items) x group by 1;
  for it in select w.q, i.name, i.qty, i.id from want_items w left join sale_items i on i.id = w.id and i.sale_id = s.id loop
    if it.id is null then raise exception 'Qator topilmadi'; end if;
    if it.q is null or it.q <= 0 or it.q > it.qty then raise exception 'Qaytariladigan son noto''g''ri: %. Chekda %', it.name, it.qty::float8; end if;
  end loop;
  if not exists (select 1 from sale_items i left join want_items w on w.id = i.id where i.sale_id = s.id and i.qty > coalesce(w.q, 0)) then
    v := return_sale(s.id);
    return op_end(p_id, jsonb_build_object('amount', s.total, 'cash', s.pay_cash, 'card', s.pay_card, 'debt', s.pay_debt, 'refund', v->'refund', 'full', true));
  end if;

  perform set_config('ombor.kind', 'qaytdi', true); perform set_config('ombor.note', 'Chek #' || s.number || ' dan qaytdi', true);
  for it in select i.*, w.q from sale_items i join want_items w on w.id = i.id order by i.product_id loop
    q := it.q; t := case when q = it.qty then it.total else round(it.total * q / it.qty) end;
    perform set_config('ombor.price', it.price::text, true);
    if it.product_id is not null then update products set stock = stock + q where id = it.product_id; end if;
    update sale_items set qty = qty - q, total = total - t, returned = returned + q, returned_sum = returned_sum + t where id = it.id;
    v_sum := v_sum + t; v_cost := v_cost + q * it.buy_price; n := n + 1;
    js := js || jsonb_build_object('name', it.name, 'unit', it.unit, 'qty', q, 'total', t);
    nm := nm || case when n > 1 then ', ' else '' end || it.name || ' ' || q::float8 || ' ' || it.unit;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);

  -- Avval qarzidan ayiriladi, keyin naqd, oxirida karta
  c3 := least(v_sum, s.pay_debt); c1 := least(v_sum - c3, s.pay_cash); c2 := v_sum - c3 - c1;
  if s.total > 0 then bu := round(s.bonus_used * v_sum / s.total); be := round(s.bonus_earned * v_sum / s.total); ofx := round(s.discount * v_sum / s.total); end if;
  if s.contact_id is not null then
    select balance - c3 into v_bal from contacts where id = s.contact_id for update;
    if v_bal < 0 then v_ref := -v_bal; v_bal := 0; end if;
    update contacts set balance = v_bal, bonus = greatest(0, bonus + bu - be) where id = s.contact_id;
    if v_ref > 0 then insert into debt_payments(shop_id, contact_id, amount, method, created_by, kind, note) values (s.shop_id, s.contact_id, -v_ref, 'cash', auth.uid(), 'refund', 'Chek #' || s.number || ' dan qaytdi'); end if;
  end if;
  update sales set total = total - v_sum, cost = greatest(0, cost - v_cost), pay_cash = pay_cash - c1, pay_card = pay_card - c2, pay_debt = pay_debt - c3,
    discount = discount - ofx, bonus_used = bonus_used - bu, bonus_earned = bonus_earned - be, given = null where id = s.id;
  insert into sale_returns(shop_id, sale_id, amount, cash, card, debt, refund, items, created_by) values (s.shop_id, s.id, v_sum, c1, c2, c3, v_ref, js, auth.uid());
  perform act(s.shop_id, 'qaytarish', 'Chek #' || s.number || ' dan qaytdi: ' || nm, v_sum);
  perform tg_push(s.shop_id, 'back', '↩️ Chek #' || s.number || ' dan qaytdi: ' || nm || E'\nSumma: ' || fmt(v_sum) || E' so''m\nKim: ' || coalesce(my_name(s.shop_id), ''));
  return op_end(p_id, jsonb_build_object('amount', v_sum, 'cash', c1, 'card', c2, 'debt', c3, 'refund', v_ref, 'full', false));
end $$;

-- ============ Almashtirish: mijoz tovarni qaytarib, o'rniga boshqasini oladi ============
-- Bitta amal: eski chekdan qaytadi, yangi chek yoziladi. Qaytgan pul yangi chekka o'sha turida o'tadi, faqat farqi olinadi yoki beriladi
create or replace function public.exchange_items(p_sale uuid, p_back jsonb, p_items jsonb, p_method text default 'cash', p_due date default null, p_bad boolean default false, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; v jsonb; b jsonb; r jsonb; n numeric := 0; k1 numeric; k2 numeric; k3 numeric; x numeric; g1 numeric := 0; g2 numeric := 0; g3 numeric := 0; w jsonb;
begin
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Chek topilmadi'; end if;
  if not is_member(s.shop_id) then raise exception 'Ruxsat yo''q'; end if;
  v := op_begin(s.shop_id, p_id); if v is not null then return v; end if;
  if exists (select 1 from installments where sale_id = s.id) then raise exception 'Bo''lib to''lashga sotilgan chekda almashtirish yo''q. Avval chekni qaytaring, keyin yangidan soting'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'O''rniga beriladigan tovarni tanlang'; end if;
  if p_method not in ('cash','card','debt') then raise exception 'To''lov turi noto''g''ri'; end if;
  -- Yaroqsiz qaytgan tovar qaysi ekani qaytarishdan oldin yozib olinadi
  select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'qty', y.q)) into w from (select nullif(e->>'id', '')::uuid id, sum((e->>'qty')::numeric) q from jsonb_array_elements(p_back) e group by 1) y join sale_items i on i.id = y.id and i.sale_id = s.id where i.product_id is not null;
  b := return_items(s.id, p_back);
  if p_bad and w is not null then perform stock_out(s.shop_id, w, 'Buzilgan', 'Chek #' || s.number || ' dan almashtirildi'); end if;
  select coalesce(sum(coalesce(round((e->>'sum')::numeric), round((e->>'qty')::numeric * (e->>'price')::numeric))), 0) into n from jsonb_array_elements(p_items) e;
  -- refund: mijoz qarzidan to'lab bo'lgan qismi, u naqd pul hisoblanadi
  k1 := (b->>'cash')::numeric + coalesce((b->>'refund')::numeric, 0); k2 := (b->>'card')::numeric; k3 := (b->>'debt')::numeric - coalesce((b->>'refund')::numeric, 0);
  x := n - (k1 + k2 + k3);
  if x < 0 then -- yangi tovar arzon: avval qarzi kamayadi, keyin naqd, oxirida karta
    g3 := least(-x, k3); g1 := least(-x - g3, k1); g2 := -x - g3 - g1; k3 := k3 - g3; k1 := k1 - g1; k2 := k2 - g2; x := 0;
  elsif p_method = 'cash' then k1 := k1 + x; elsif p_method = 'card' then k2 := k2 + x; else k3 := k3 + x; end if;
  r := create_sale(s.shop_id, p_items, case when (k1 > 0)::int + (k2 > 0)::int + (k3 > 0)::int > 1 then 'mix' when k2 > 0 then 'card' when k3 > 0 then 'debt' else 'cash' end, s.contact_id, null,
    jsonb_build_object('cash', k1, 'card', k2, 'debt', k3), 0, case when k3 > 0 then coalesce(p_due, s.due_on) end, 'Chek #' || s.number || ' dan almashtirildi');
  return op_end(p_id, jsonb_build_object('sale', r->>'id', 'number', r->'number', 'total', n, 'back', b->'amount', 'pay', x, 'cash', g1, 'card', g2, 'debt', g3));
end $$;

-- Smena: chek qisman qaytarilganda kamayadi, shuning uchun sotilgan paytdagi pul qaytgani bilan qo'shib olinadi
create or replace function public.shift_stats(p_shift uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with h as (select * from shifts where id = p_shift),
  s0 as (select count(*) c, coalesce(sum(pay_cash),0) cash, coalesce(sum(pay_card),0) card, coalesce(sum(pay_debt),0) debt, coalesce(sum(discount),0) off from sales where shift_id = p_shift),
  sr as (select coalesce(sum(r.cash),0) cash, coalesce(sum(r.card),0) card, coalesce(sum(r.debt),0) debt from sale_returns r join sales x on x.id = r.sale_id where x.shift_id = p_shift),
  b0 as (select count(*) c, coalesce(sum(pay_cash),0) cash from sales where return_shift_id = p_shift),
  br as (select count(*) c, coalesce(sum(cash),0) cash from sale_returns where shift_id = p_shift),
  e as (select coalesce(sum(amount),0) v from expenses where shift_id = p_shift and from_cash),
  d as (select coalesce(sum(p.amount) filter (where c.kind = 'customer'),0) i, coalesce(sum(p.amount) filter (where c.kind = 'supplier'),0) o
        from debt_payments p join contacts c on c.id = p.contact_id where p.shift_id = p_shift and p.method = 'cash'),
  m as (select coalesce(sum(amount) filter (where amount > 0),0) i, coalesce(-sum(amount) filter (where amount < 0),0) o from cash_moves where shift_id = p_shift)
  select jsonb_build_object('checks', s0.c, 'cash', s0.cash + sr.cash, 'card', s0.card + sr.card, 'debt', s0.debt + sr.debt, 'off', s0.off, 'back', b0.cash + br.cash, 'back_n', b0.c + br.c, 'out', e.v,
    'debt_in', d.i, 'debt_out', d.o, 'put', m.i, 'took', m.o,
    'expected', h.start_cash + s0.cash + sr.cash - b0.cash - br.cash - e.v + d.i - d.o + m.i - m.o)
  from h, s0, sr, b0, br, e, d, m $$;

-- Sof foyda hamma joyda bir xil: foyda − xarajat − chiqim
create or replace function public.profit_report(p_shop uuid, p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_exp numeric; v_loss numeric;
begin
  if not is_owner(p_shop) then raise exception 'Foydani faqat do''kon egasi ko''radi'; end if;
  with ss as (select id, total, pay_debt from sales where shop_id = p_shop and returned_at is null and created_at >= p_from and created_at < p_to),
  it as (select si.product_id, si.name, si.unit, si.qty, si.total, si.qty * si.buy_price as cost from sale_items si join ss on ss.id = si.sale_id where si.qty > 0),
  byp as (select name, unit, sum(qty) qty, sum(total) revenue, round(sum(cost)) cost, round(sum(total) - sum(cost)) profit from it group by coalesce(product_id::text, name), name, unit)
  select jsonb_build_object('revenue', coalesce((select sum(total) from ss), 0), 'debt', coalesce((select sum(pay_debt) from ss), 0),
    'cost', coalesce((select round(sum(cost)) from it), 0), 'count', (select count(*) from ss),
    'items', coalesce((select jsonb_agg(to_jsonb(byp) order by profit desc) from byp), '[]'::jsonb)) into v;
  select coalesce(sum(amount), 0) into v_exp from expenses where shop_id = p_shop and created_at >= p_from and created_at < p_to;
  select round(coalesce(sum(-delta * coalesce(price, 0)), 0)) into v_loss from stock_logs where shop_id = p_shop and kind = 'chiqim' and created_at >= p_from and created_at < p_to;
  return v || jsonb_build_object('profit', (v->>'revenue')::numeric - (v->>'cost')::numeric, 'expenses', v_exp, 'loss', v_loss,
    'net', (v->>'revenue')::numeric - (v->>'cost')::numeric - v_exp - v_loss);
end $$;

-- ============ Zaxira nusxadan tiklash (faqat ega) ============
-- Tiklash paytida smena, qoldiq va faoliyat triggerlari yozuv qo'shmaydi: hammasi nusxadagidek qoladi
create or replace function public.set_shift() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ombor.restore', true), '') = '1' then return new; end if;
  new.shift_id := (select id from shifts where shop_id = new.shop_id and closed_at is null);
  return new;
end $$;
drop trigger if exists sale_returns_shift on public.sale_returns;
create trigger sale_returns_shift before insert on public.sale_returns for each row execute function public.set_shift();

create or replace function public.restore_shop(p_shop uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; cols text; u text; bad boolean; n int; m int; d jsonb := p_data->'shop'; keep bigint;
begin
  if not is_owner(p_shop) then raise exception 'Nusxadan faqat do''kon egasi tiklaydi'; end if;
  if p_data->>'dastur' is distinct from 'Ombor Pro' or jsonb_typeof(p_data->'products') is distinct from 'array' or jsonb_typeof(p_data->'sales') is distinct from 'array' then raise exception 'Bu fayl Ombor Pro zaxira nusxasi emas'; end if;
  perform 1 from shops where id = p_shop for update;
  foreach t in array array['products','contacts','sales','receipts'] loop
    execute format('select exists (select 1 from public.%I x join jsonb_array_elements(coalesce($1->%L, ''[]'')) e on x.id = (e->>''id'')::uuid where x.shop_id <> $2)', t, t) into bad using p_data, p_shop;
    if bad then raise exception 'Bu nusxa boshqa do''konga tegishli'; end if;
  end loop;
  perform set_config('ombor.restore', '1', true); perform set_config('ombor.kind', 'tiklash', true);

  foreach t in array array['sale_returns','installments','debt_payments','debt_adds','expenses','cash_moves','sales','receipts','shifts','stock_counts','stock_logs','products','contacts'] loop
    execute format('delete from public.%I where shop_id = $1', t) using p_shop;
  end loop;

  foreach t in array array['contacts','products','shifts','cash_moves','sales','sale_items','sale_returns','receipts','receipt_items','installments','debt_payments','debt_adds','expenses','stock_counts','stock_logs'] loop
    n := coalesce(jsonb_array_length(p_data->t), 0); if n = 0 then continue; end if;
    -- products qo'shilganda trigger yozgan ortiqcha tarix nusxadagisi bilan almashadi
    if t = 'stock_logs' then delete from stock_logs where shop_id = p_shop; end if;
    select string_agg(quote_ident(column_name), ',') into cols from information_schema.columns c
      where table_schema = 'public' and table_name = t and is_identity = 'NO' and is_generated = 'NEVER' and (p_data->t->0) ? column_name;
    -- Bu bazada yo'q foydalanuvchilar bo'sh qoldiriladi
    select coalesce(string_agg(format('|| case when exists (select 1 from auth.users where id = nullif(e->>%L, '''')::uuid) then ''{}''::jsonb else jsonb_build_object(%L, null) end', column_name, column_name), ' '), '') into u
      from information_schema.columns where table_schema = 'public' and table_name = t and column_name in ('created_by','seller_id','returned_by','canceled_by','opened_by','closed_by') and (p_data->t->0) ? column_name;
    execute format('insert into public.%I(%s) select %s from jsonb_populate_recordset(null::public.%I, (select jsonb_agg(e || $2 %s) from jsonb_array_elements($1) e))', t, cols, cols, t, u)
      using p_data->t, case when t in ('sale_items','receipt_items') then '{}'::jsonb else jsonb_build_object('shop_id', p_shop) end;
  end loop;

  -- Yozuvlar faqat shu do'konning o'z yozuvlariga bog'langan bo'lishi kerak
  for t, u, cols in select * from (values ('sales','contact_id','contacts'),('sales','shift_id','shifts'),('sales','return_shift_id','shifts'),('sale_returns','sale_id','sales'),('sale_returns','shift_id','shifts'),
      ('receipts','supplier_id','contacts'),('products','supplier_id','contacts'),('installments','contact_id','contacts'),('installments','sale_id','sales'),('debt_payments','contact_id','contacts'),('debt_payments','shift_id','shifts'),
      ('debt_adds','contact_id','contacts'),('expenses','shift_id','shifts'),('cash_moves','shift_id','shifts'),('stock_logs','product_id','products')) v loop
    execute format('select exists (select 1 from public.%I a join public.%I b on b.id = a.%I where a.shop_id = $1 and b.shop_id <> $1)', t, cols, u) into bad using p_shop;
    if bad then raise exception 'Nusxa fayli buzilgan: %', t; end if;
  end loop;
  select count(*) into n from jsonb_array_elements(coalesce(p_data->'sale_items', '[]')) e join sale_items i on i.id = (e->>'id')::uuid join sales s on s.id = i.sale_id left join products p on p.id = i.product_id where s.shop_id = p_shop and coalesce(p.shop_id, p_shop) = p_shop;
  select count(*) into m from jsonb_array_elements(coalesce(p_data->'receipt_items', '[]')) e join receipt_items i on i.id = (e->>'id')::uuid join receipts s on s.id = i.receipt_id join products p on p.id = i.product_id where s.shop_id = p_shop and p.shop_id = p_shop;
  if n <> coalesce(jsonb_array_length(p_data->'sale_items'), 0) or m <> coalesce(jsonb_array_length(p_data->'receipt_items'), 0) then raise exception 'Nusxa fayli buzilgan: qatorlar'; end if;

  -- Faoliyat tarixi hech qachon o'chirilmaydi: hozirgisi qoladi, nusxadagi yo'qlari qo'shiladi
  insert into activity(shop_id, who, kind, text, amount, created_at)
    select p_shop, e->>'who', e->>'kind', e->>'text', (e->>'amount')::numeric, (e->>'created_at')::timestamptz from jsonb_array_elements(coalesce(p_data->'activity', '[]')) e
    where not exists (select 1 from activity a where a.shop_id = p_shop and a.created_at = (e->>'created_at')::timestamptz and a.text = e->>'text');
  update shops set name = coalesce(nullif(d->>'name', ''), name), phone = coalesce(d->>'phone', phone), address = coalesce(d->>'address', address), receipt_footer = coalesce(d->>'receipt_footer', receipt_footer),
    settings = coalesce(nullif(d->'settings', 'null'), settings), next_sale_no = greatest(next_sale_no, coalesce((select max(number) + 1 from sales where shop_id = p_shop), 1)) where id = p_shop;
  perform set_config('ombor.restore', '', true); perform set_config('ombor.kind', '', true);
  perform act(p_shop, 'zaxira', 'Zaxira nusxadan tiklandi' || coalesce(': ' || to_char((p_data->>'sana')::timestamptz at time zone 'Asia/Tashkent', 'DD.MM.YYYY'), ''));
  return jsonb_build_object('products', jsonb_array_length(p_data->'products'), 'contacts', coalesce(jsonb_array_length(p_data->'contacts'), 0), 'sales', jsonb_array_length(p_data->'sales'));
end $$;

-- ============ Narx va qoldiq himoyasi ============
-- Sotuvchi jadvalga to'g'ridan-to'g'ri yozib narx, qoldiq yoki arxivni o'zgartira olmaydi. Savdo, kirim va boshqa ishlar o'z funksiyasi orqali o'tadi.
-- SECURITY DEFINER emas: current_user shu yozuvni kim yozayotganini ko'rsatishi kerak
create or replace function public.guard_product() returns trigger language plpgsql set search_path = public as $$
begin
  if least(new.sell_price, new.buy_price, new.wholesale_price, new.min_stock) < 0 then raise exception 'Narx yoki son manfiy bo''lmaydi: %', new.name; end if;
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then if new.stock < 0 then raise exception 'Qoldiq manfiy bo''lmaydi'; end if; return new; end if;
  if new.shop_id <> old.shop_id then raise exception 'Ruxsat yo''q'; end if;
  if new.stock <> old.stock and new.stock < 0 then raise exception 'Qoldiq manfiy bo''lmaydi'; end if;
  if (new.stock <> old.stock or new.archived <> old.archived or new.buy_price <> old.buy_price or new.sell_price <> old.sell_price or new.wholesale_price <> old.wholesale_price)
    and not is_owner(new.shop_id)
    and not (new.stock = old.stock and new.archived = old.archived and coalesce((select settings #>> '{ai,seller,price}' from shops where id = new.shop_id), '') = 'true') then
    raise exception 'Narx va qoldiqni faqat do''kon egasi o''zgartiradi';
  end if;
  return new;
end $$;
drop trigger if exists products_guard on public.products;
create trigger products_guard before insert or update on public.products for each row execute function public.guard_product();
-- Tovar o'chirilmaydi, faqat arxivga olinadi: tarix va hisobotlar saqlanadi
revoke delete on public.products from authenticated;
revoke delete on public.contacts from authenticated;

-- ============ Telegram tugmalari: bugungi savdo, kam qolganlar, qarzdorlar ============
-- Faqat bot (service_role) chaqiradi. Ulanmagan suhbatga null qaytadi: begona odam hech narsa ko'rmaydi. Har do'konga alohida xabar
create or replace function public.tg_ask(p_chat bigint, p_what text) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare s record; r text[] := '{}'; t text; n int; v numeric; many boolean;
begin
  if not exists (select 1 from tg_chats where chat_id = p_chat) then return null; end if;
  if p_what not in ('savdo','kam','qarz') then return r; end if;
  many := (select count(*) > 1 from tg_chats where chat_id = p_chat);
  for s in select h.id, h.name, h.blocked, h.paid_until from tg_chats c join shops h on h.id = c.shop_id where c.chat_id = p_chat order by h.name limit 20 loop
    if s.blocked or s.paid_until < tk_today() then t := s.name || E'\nTarif muddati tugagan. Uzaytirilsa, bu yerda yana ko''rinadi.';
    elsif shop_plan(s.id) < 2 then t := s.name || E'\nTelegram hisobot 2-versiyada ishlaydi.';
    elsif p_what = 'savdo' then t := tg_report(s.id, tk_today(), 1);
    elsif p_what = 'kam' then
      select count(*), string_agg(case when x.i <= 40 then x.l end, E'\n' order by x.i) into n, t from (
        select row_number() over (order by stock > 0, stock / min_stock, name) i,
          case when stock <= 0 then '🔴 ' || name || coalesce(' ' || size, '') || ': qolmagan' else '🟡 ' || name || coalesce(' ' || size, '') || ': ' || trim_scale(stock) || ' ' || unit || ' (kamida ' || trim_scale(min_stock) || ')' end l
        from products where shop_id = s.id and not archived and min_stock > 0 and stock <= min_stock) x;
      t := '📦 ' || case when many then s.name || E'\n' else '' end || case when n = 0 then 'Hamma tovar yetarli' else 'Kam qolgan: ' || n || E' ta\n\n' || t || case when n > 40 then E'\n\nyana ' || (n - 40) || ' ta. Hammasi saytda, Ombor bo''limida' else '' end end;
    else
      select count(*), coalesce(sum(x.balance), 0), string_agg(case when x.i <= 40 then x.i || '. ' || x.name || ': ' || fmt(x.balance) || coalesce(E'\n    ' || nullif(trim(x.phone), ''), '') end, E'\n' order by x.i) into n, v, t from (
        select row_number() over (order by balance desc, name) i, name, phone, balance from contacts where shop_id = s.id and kind = 'customer' and balance > 0) x;
      t := '📒 ' || case when many then s.name || E'\n' else '' end || case when n = 0 then 'Qarzdor yo''q' else 'Qarzdorlar: ' || n || ' ta, jami ' || fmt(v) || E' so''m\n\n' || t || case when n > 40 then E'\n\nyana ' || (n - 40) || ' ta. Hammasi saytda, Qarzlar bo''limida' else '' end end;
    end if;
    r := r || left(t, 4000);
  end loop;
  return r;
end $$;

-- ============ Ruxsatlar ============
alter table public.sale_returns enable row level security;
drop policy if exists "sale_returns_read" on public.sale_returns;
create policy "sale_returns_read" on public.sale_returns for select to authenticated using (is_member(shop_id));
revoke all on public.sale_returns from public, anon, authenticated;
grant select on public.sale_returns to authenticated;
grant all on public.sale_returns to service_role;
alter table public.debt_adds enable row level security;
alter table public.activity enable row level security;
drop policy if exists "debt_adds_read" on public.debt_adds;
create policy "debt_adds_read" on public.debt_adds for select to authenticated using (is_member(shop_id));
drop policy if exists "activity_read" on public.activity;
create policy "activity_read" on public.activity for select to authenticated using (is_owner(shop_id));
revoke all on public.debt_adds, public.activity from public, anon, authenticated;
grant select on public.debt_adds, public.activity to authenticated;
grant all on public.debt_adds, public.activity to service_role;
grant insert (address, note, photo_url), update (address, note, photo_url) on public.contacts to authenticated;

do $grants$
declare f text;
begin
  foreach f in array array['create_sale(uuid,jsonb,text,uuid,numeric,jsonb,numeric,date,text,uuid)','sell_installment(uuid,jsonb,uuid,numeric,text,integer,date,uuid)','return_sale(uuid)',
    'pay_debt(uuid,uuid,numeric,text,text,uuid)','payment_cancel(uuid,text)','add_debt(uuid,uuid,numeric,date,text,uuid)','set_due(uuid,uuid,date)','debt_book(uuid,text)','debt_ledger(uuid,uuid)',
    'stock_out(uuid,jsonb,text,text,uuid)','apply_count(uuid,jsonb,uuid)','import_products(uuid,jsonb,text,uuid)','transfer_goods(uuid,uuid,jsonb,uuid)','shift_move(uuid,numeric,text,uuid)','add_expense(uuid,numeric,text,text,boolean,uuid)',
    'receive_goods(uuid,jsonb,uuid,numeric,uuid)','receipt_cancel(uuid)','receipt_update_item(uuid,numeric,numeric)','return_items(uuid,jsonb,uuid)','exchange_items(uuid,jsonb,jsonb,text,date,boolean,uuid)','profit_report(uuid,timestamptz,timestamptz)','restore_shop(uuid,jsonb)','day_report(uuid,timestamptz,timestamptz)','backup_shop(uuid)','set_my_name(text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  foreach f in array array['op_begin(uuid,uuid)','op_end(uuid,jsonb)','lock_products(uuid,jsonb)','apply_count_0(uuid,jsonb)','import_products_0(uuid,jsonb,text)','transfer_goods_0(uuid,uuid,jsonb)','shift_move_0(uuid,numeric,text)','shift_stats(uuid)','set_shift()','act(uuid,text,text,numeric)','dmy(date)','barcode_once()','act_products()','act_rows()','tg_ask(bigint,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
  execute 'grant execute on function public.tg_ask(bigint,text) to service_role';
end $grants$;

-- ############################################################
-- 4-QISM: onlayn.sql (onlayn do'kon moduli)
-- ############################################################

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

-- ############################################################
-- 5-QISM: v4.sql (filiallar, ruxsatlar, o'tkazma, ogohlantirish)
-- ############################################################

-- ============ 1. Ustun va jadvallar ============
alter table public.shops
  add column if not exists kind text not null default 'dokon', add column if not exists photo_url text,
  add column if not exists lat double precision, add column if not exists lng double precision,
  add column if not exists manager_id uuid references auth.users(id) on delete set null,
  add column if not exists hours text, add column if not exists opened_on date,
  add column if not exists closed boolean not null default false, add column if not exists close_note text,
  add column if not exists archived_at timestamptz, add column if not exists limits jsonb not null default '{}',
  add column if not exists next_transfer_no int not null default 1;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'shops_kind_check') then alter table public.shops add constraint shops_kind_check check (kind in ('dokon','ombor','nuqta','markaz')); end if;
  if not exists (select 1 from pg_constraint where conname = 'members_job_check') then
    alter table public.members add column if not exists job text, add column if not exists perms jsonb not null default '{}';
    alter table public.members add constraint members_job_check check (job in ('boshqaruvchi','kassir','omborchi','hisobchi','kuryer'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transfers_status_check') then
    -- Eski ko'chirishlar birdan bajarilgan: ular "qabul qilindi" holatida qoladi
    alter table public.transfers add column if not exists number int, add column if not exists status text not null default 'done', add column if not exists closed boolean not null default true,
      add column if not exists note text, add column if not exists created_name text, add column if not exists sent_at timestamptz, add column if not exists sent_name text, add column if not exists road_at timestamptz,
      add column if not exists received_at timestamptz, add column if not exists received_name text, add column if not exists canceled_at timestamptz, add column if not exists canceled_name text, add column if not exists cancel_note text;
    alter table public.transfers add constraint transfers_status_check check (status in ('draft','sent','road','done','part','canceled'));
  end if;
end $c$;
alter table public.contacts add column if not exists archived boolean not null default false;

create table if not exists public.transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfers(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null, unit text not null, barcode text,
  qty numeric(14,3) not null check (qty > 0), buy_price numeric(14,2) not null default 0, expires_on date,
  got numeric(14,3) not null default 0, damaged numeric(14,3) not null default 0, missing numeric(14,3) not null default 0, back numeric(14,3) not null default 0,
  check (least(got, damaged, missing, back) >= 0 and got + damaged + missing + back <= qty)
);
create index if not exists transfer_items_idx on public.transfer_items(transfer_id);
create index if not exists transfer_items_product_idx on public.transfer_items(product_id);

-- Muddatli tovar partiyalari: avval muddati yaqini sotiladi
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  expires_on date not null, qty numeric(14,3) not null check (qty >= 0), created_at timestamptz not null default now()
);
create index if not exists batches_product_idx on public.batches(product_id, expires_on) where qty > 0;
create index if not exists batches_shop_idx on public.batches(shop_id, expires_on) where qty > 0;

create table if not exists public.backups (
  shop_id uuid not null references public.shops(id) on delete cascade, day date not null, size int not null, info jsonb not null default '{}', data jsonb not null,
  created_at timestamptz not null default now(), primary key (shop_id, day)
);
create table if not exists public.support (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade, user_id uuid references auth.users(id) on delete set null,
  who text, phone text, body text not null check (length(body) between 3 and 2000), answer text, answered_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists support_shop_idx on public.support(shop_id, created_at desc);
create index if not exists support_user_idx on public.support(user_id);
create index if not exists shops_manager_idx on public.shops(manager_id);
alter table public.transfer_items enable row level security;
alter table public.batches enable row level security;
alter table public.backups enable row level security;
alter table public.support enable row level security;
-- Bu jadvallarga faqat funksiyalar tegadi
revoke all on public.transfer_items, public.batches, public.backups, public.support from public, anon, authenticated;
grant all on public.transfer_items, public.batches, public.backups, public.support to service_role;

-- ============ 2. Ruxsatlar: hammasi serverda tekshiriladi ============
-- job bo'sh bo'lsa, eski sotuvchi: oldin nima qila olsa, shuni qiladi
create or replace function public.job_can(p_job text, p_key text) returns boolean language sql immutable set search_path = public as $$
  select p_key = any (case p_job
    when 'boshqaruvchi' then array['buy','profit','sell','discount','return','debt','stock','price','transfer','report']
    when 'kassir' then array['sell','discount','return','debt']
    when 'omborchi' then array['buy','stock','transfer']
    when 'hisobchi' then array['buy','profit','debt','report']
    when 'kuryer' then array[]::text[]
    else array['buy','sell','discount','return','debt','stock','report'] end) $$;
create or replace function public.job_name(p_role text, p_job text) returns text language sql immutable set search_path = public as $$
  select case when p_role = 'owner' then 'Biznes egasi' else case p_job when 'boshqaruvchi' then 'Filial boshqaruvchisi' when 'kassir' then 'Kassir' when 'omborchi' then 'Omborchi' when 'hisobchi' then 'Hisobchi' when 'kuryer' then 'Kuryer' else 'Sotuvchi' end end $$;
create or replace function public.can(p_shop uuid, p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'owner' or coalesce((perms->>p_key)::boolean, job_can(job, p_key)) from members where shop_id = p_shop and user_id = auth.uid() and active), false) $$;
create or replace function public.need(p_shop uuid, p_key text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('ombor.restore', true), '') = '1' or can(p_shop, p_key) then return; end if;
  raise exception '%', case p_key when 'sell' then 'Sizga sotish ruxsati berilmagan' when 'discount' then 'Sizga chegirma berish ruxsati berilmagan' when 'return' then 'Sizga tovar qaytarish ruxsati berilmagan'
    when 'debt' then 'Sizga qarz bilan ishlash ruxsati berilmagan' when 'stock' then 'Sizga ombor bilan ishlash ruxsati berilmagan' when 'transfer' then 'Sizga filiallararo o''tkazma ruxsati berilmagan'
    when 'report' then 'Sizga hisobot ko''rish ruxsati berilmagan' when 'profit' then 'Sizga foydani ko''rish ruxsati berilmagan' when 'price' then 'Narx va qoldiqni o''zgartirish ruxsati berilmagan'
    when 'staff' then 'Sizga xodimlarni boshqarish ruxsati berilmagan' else 'Sizga bu ish uchun ruxsat berilmagan' end;
end $$;

-- Savdo, qaytarish, qarz, kirim va chiqim qaysi yo'l bilan yozilmasin, shu triggerlardan o'tadi
create or replace function public.perm_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare v uuid; h shops%rowtype; p record;
begin
  if coalesce(current_setting('ombor.restore', true), '') = '1' then return new; end if;
  if tg_table_name = 'sales' then
    if tg_op = 'INSERT' then
      select * into h from shops where id = new.shop_id;
      if h.archived_at is not null then raise exception 'Filial arxivda. Savdo qilib bo''lmaydi'; end if;
      if h.closed then raise exception 'Filial vaqtincha yopilgan. Savdo uchun uni oching'; end if;
      if not exists (select 1 from web_orders where id = new.id) then perform need(new.shop_id, 'sell'); end if;
    else
      if new.returned_at is not null and old.returned_at is null then perform need(new.shop_id, 'return'); end if;
      if new.discount > old.discount and not exists (select 1 from web_orders where id = new.id) then perform need(new.shop_id, 'discount'); end if;
    end if;
  elsif tg_table_name = 'sale_items' then
    select shop_id into v from sales where id = new.sale_id;
    select sell_price, wholesale_price, expires_on, name into p from products where id = new.product_id;
    if found then
      if p.expires_on < tk_today() and coalesce((select settings #>> '{alerts,block}' from shops where id = v), '') = 'true' then raise exception '%: muddati o''tgan (%). Sotib bo''lmaydi', p.name, dmy(p.expires_on); end if;
      if new.price < least(p.sell_price, coalesce(nullif(p.wholesale_price, 0), p.sell_price)) and not exists (select 1 from web_orders where id = new.sale_id) then perform need(v, 'discount'); end if;
    end if;
  elsif tg_table_name = 'sale_returns' then perform need(new.shop_id, 'return');
  elsif tg_table_name = 'debt_payments' then
    if new.kind = 'pay' and not (coalesce(new.note, '') like 'Boshlang''ich to''lov%' and can(new.shop_id, 'sell')) then perform need(new.shop_id, 'debt'); end if;
  elsif tg_table_name = 'stock_logs' then
    if new.kind = 'chiqim' and coalesce(current_setting('ombor.transfer', true), '') <> '1' then perform need(new.shop_id, case when new.note like 'Buzilgan%Chek%' then 'return' else 'stock' end); end if;
  elsif tg_table_name = 'debt_adds' then perform need(new.shop_id, 'debt');
  else perform need(new.shop_id, 'stock'); -- receipts, stock_counts
  end if;
  return new;
end $$;
do $t$ declare t text;
begin
  foreach t in array array['sale_returns','debt_payments','debt_adds','receipts','stock_counts','stock_logs','sale_items'] loop
    execute format('drop trigger if exists aa_perm on public.%I', t); execute format('create trigger aa_perm before insert on public.%I for each row execute function public.perm_guard()', t);
  end loop;
  drop trigger if exists aa_perm on public.sales; create trigger aa_perm before insert or update of returned_at, discount on public.sales for each row execute function public.perm_guard();
end $t$;

-- Tayyor funksiyalardagi bitta joyni almashtiradi; matn topilmasa to'xtaydi. Oxirida o'chiriladi
create or replace function public.tuzat(p_fn text, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regprocedure);
begin
  if position(p_new in d) > 0 then return; end if;
  if position(p_old in d) = 0 then raise exception 'tuzat: % ichida topilmadi: %', p_fn, p_old; end if;
  execute replace(d, p_old, p_new);
end $$;
select public.tuzat('public.profit_report(uuid,timestamptz,timestamptz)', 'if not is_owner(p_shop) then raise exception ''Foydani faqat do''''kon egasi ko''''radi''; end if;', 'if not can(p_shop, ''profit'') then raise exception ''Sizga foydani ko''''rish ruxsati berilmagan''; end if;');
select public.tuzat('public.product_stats(uuid,integer)', 'v_owner := is_owner(p_shop);', 'v_owner := can(p_shop, ''profit'');');
select public.tuzat('public.day_report(uuid,timestamptz,timestamptz)', 'boolean := is_owner(p_shop);', 'boolean := can(p_shop, ''profit'');');
select public.tuzat('public.day_report(uuid,timestamptz,timestamptz)', 'if not is_member(p_shop) then raise exception ''Ruxsat yo''''q''; end if;', 'if not is_member(p_shop) then raise exception ''Ruxsat yo''''q''; end if; perform need(p_shop, ''report'');');
select public.tuzat('public.import_products(uuid,jsonb,text,uuid)', 'if not is_owner(p_shop) then raise exception ''Excel''''dan faqat do''''kon egasi kiritadi''; end if;', 'if not can(p_shop, ''price'') then raise exception ''Excel''''dan kiritish uchun ruxsat yo''''q''; end if;');
select public.tuzat('public.guard_product()', 'and not is_owner(new.shop_id)', 'and not can(new.shop_id, ''price'')');
select public.tuzat('public.guard_product()', 'if tg_op = ''INSERT'' then if new.stock < 0', 'if tg_op = ''INSERT'' then perform need(new.shop_id, ''stock''); if new.stock < 0');
select public.tuzat('public.guard_product()', 'if new.shop_id <> old.shop_id then raise exception ''Ruxsat yo''''q''; end if;', 'if new.shop_id <> old.shop_id then raise exception ''Ruxsat yo''''q''; end if; perform need(new.shop_id, ''stock'');');
do $o$ begin -- ichkarida o'z tekshiruvi bor nusxalar
  if position('is_owner' in pg_get_functiondef('public.import_products_0(uuid,jsonb,text)'::regprocedure)) > 0 then
    execute regexp_replace(pg_get_functiondef('public.import_products_0(uuid,jsonb,text)'::regprocedure), 'is_owner\(p_shop\)', 'can(p_shop, ''price'')', 'g'); end if;
end $o$;
create or replace function public.v2_staff(p_shop uuid, p_from timestamptz, p_to timestamptz)
returns table(name text, role text, sales_total numeric, checks_count bigint, items_count numeric, off_total numeric, back_count bigint) language sql stable security definer set search_path = public as $$
  select coalesce(m.full_name, case when m.role = 'owner' then 'Biznes egasi' else 'Xodim' end), job_name(m.role, m.job),
         coalesce(sum(s.total) filter (where s.returned_at is null), 0), count(s.id) filter (where s.returned_at is null),
         coalesce(sum((select sum(si.qty) from sale_items si where si.sale_id = s.id)) filter (where s.returned_at is null), 0),
         coalesce(sum(s.discount) filter (where s.returned_at is null), 0), count(s.id) filter (where s.returned_at is not null)
  from members m left join sales s on s.shop_id = p_shop and s.seller_id = m.user_id and s.created_at >= p_from and s.created_at < p_to
  where m.shop_id = p_shop and can(p_shop, 'report') and (m.active or s.id is not null) group by m.user_id, m.full_name, m.role, m.job order by 3 desc $$;

-- ============ 3. Filiallar ============
create or replace function public.root_of(p_shop uuid) returns uuid language sql stable security definer set search_path = public as $$ select coalesce(parent_id, id) from shops where id = p_shop $$;
-- Nechta filial ochish mumkin: do'konga alohida belgilangani, bo'lmasa versiya bo'yicha (admin o'zgartiradi)
create or replace function public.branch_limit(p_shop uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((s.limits->>'branches')::int, (select (data #>> array['limits', 'b' || shop_plan(s.id)])::int from app_settings where id = 1), case when shop_plan(s.id) >= 3 then 20 else 0 end)
  from shops s where s.id = root_of(p_shop) $$;
create or replace function public.staff_limit(p_shop uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((s.limits->>'staff')::int, (select (data #>> array['limits', 's' || shop_plan(s.id)])::int from app_settings where id = 1)) from shops s where s.id = root_of(p_shop) $$;
create or replace function public.net_need(p_shop uuid) returns void language plpgsql stable security definer set search_path = public as $$
begin if branch_limit(p_shop) <= 0 and shop_plan(p_shop) < 3 then raise exception 'Filiallar 3-versiyada ishlaydi'; end if; end $$;
select public.tuzat('public.create_branch(uuid,text,text)', 'if shop_plan(p_shop) < 3 then raise exception ''Filiallar 3-versiyada ishlaydi''; end if;', 'perform net_need(p_shop); perform 1 from shops where id = p_shop for update;');
select public.tuzat('public.create_branch(uuid,text,text)', 'if (select count(*) from shops where parent_id = p_shop) >= 20 then raise exception ''20 tadan ko''''p filial ochib bo''''lmaydi''; end if;', 'if (select count(*) from shops where parent_id = p_shop and archived_at is null) >= branch_limit(p_shop) then raise exception ''Filial chegarasi: % ta. Ko''''paytirish uchun admin bilan bog''''laning'', branch_limit(p_shop); end if;');
select public.tuzat('public.network_report(uuid,timestamptz,timestamptz)', 'if shop_plan(p_shop) < 3 then raise exception ''Umumiy hisobot 3-versiyada ishlaydi''; end if;', 'perform net_need(p_shop);');
select public.tuzat('public.transfer_goods_0(uuid,uuid,jsonb)', 'if shop_plan(p_from) < 3 then raise exception ''Filiallar 3-versiyada ishlaydi''; end if;', 'perform net_need(p_from);');

create or replace function public.branch_save(p_shop uuid, p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
declare d jsonb := p_data; la double precision; lo double precision;
begin
  if not can(p_shop, 'settings') then raise exception 'Filial ma''lumotini faqat ega o''zgartiradi'; end if;
  if d ? 'name' and coalesce(trim(d->>'name'), '') = '' then raise exception 'Filial nomini yozing'; end if;
  if d ? 'kind' and d->>'kind' not in ('dokon','ombor','nuqta','markaz') then raise exception 'Filial turi noto''g''ri'; end if;
  if nullif(d->>'manager_id', '') is not null and not exists (select 1 from members where shop_id = p_shop and user_id = (d->>'manager_id')::uuid and active) then raise exception 'Mas''ul xodim shu filialda ishlashi kerak'; end if;
  if d ? 'lat' then la := (d->>'lat')::double precision; lo := (d->>'lng')::double precision; if la not between -90 and 90 or lo not between -180 and 180 or (la is null) <> (lo is null) then raise exception 'Joylashuv noto''g''ri'; end if; end if;
  if coalesce(d->>'photo_url', '') <> '' and d->>'photo_url' !~ '^https?://' then raise exception 'Rasm manzili noto''g''ri'; end if;
  update shops set name = case when d ? 'name' then left(trim(d->>'name'), 80) else name end, kind = coalesce(d->>'kind', kind),
    phone = case when d ? 'phone' then nullif(left(trim(d->>'phone'), 30), '') else phone end, address = case when d ? 'address' then nullif(left(trim(d->>'address'), 200), '') else address end,
    photo_url = case when d ? 'photo_url' then nullif(d->>'photo_url', '') else photo_url end, hours = case when d ? 'hours' then nullif(left(trim(d->>'hours'), 60), '') else hours end,
    opened_on = case when d ? 'opened_on' then nullif(d->>'opened_on', '')::date else opened_on end, manager_id = case when d ? 'manager_id' then nullif(d->>'manager_id', '')::uuid else manager_id end,
    lat = case when d ? 'lat' then la else lat end, lng = case when d ? 'lat' then lo else lng end,
    settings = case when d ? 'logo' then settings || jsonb_build_object('logo', nullif(d->>'logo', '')) else settings end where id = p_shop;
  perform act(p_shop, 'filial', 'Filial ma''lumoti o''zgardi');
end $$;
create or replace function public.branch_add(p_shop uuid, p_data jsonb, p_id uuid default null) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; o jsonb; n int;
begin
  if not is_owner(p_shop) then raise exception 'Filialni faqat do''kon egasi ochadi'; end if;
  o := op_begin(p_shop, p_id); if o is not null then return (o->>'id')::uuid; end if;
  v := create_branch(p_shop, p_data->>'name', p_data->>'address');
  perform branch_save(v, p_data - 'manager_id');
  if coalesce((p_data->>'copy')::boolean, false) then n := catalog_copy(p_shop, v, null); end if;
  perform op_end(p_id, jsonb_build_object('id', v));
  perform act(p_shop, 'filial', 'Yangi filial: ' || trim(p_data->>'name'));
  return v;
end $$;
create or replace function public.branch_state(p_shop uuid, p_to text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare h shops%rowtype;
begin
  if not is_owner(p_shop) then raise exception 'Buni faqat do''kon egasi qiladi'; end if;
  select * into h from shops where id = p_shop for update;
  if p_to = 'archive' and h.parent_id is null then raise exception 'Asosiy filialni arxivlab bo''lmaydi'; end if;
  if p_to in ('close','archive') and exists (select 1 from shifts where shop_id = p_shop and closed_at is null) then raise exception 'Avval ochiq smenani yoping'; end if;
  if p_to = 'close' then update shops set closed = true, close_note = nullif(left(trim(p_note), 200), '') where id = p_shop;
  elsif p_to = 'open' then update shops set closed = false, close_note = null where id = p_shop;
  elsif p_to = 'archive' then
    if exists (select 1 from transfers where not closed and status <> 'draft' and p_shop in (from_shop, to_shop)) then raise exception 'Yo''ldagi o''tkazma bor. Avval uni qabul qiling yoki bekor qiling'; end if;
    if exists (select 1 from web_orders where shop_id = p_shop and status not in ('done','canceled','rejected')) then raise exception 'Ochiq onlayn buyurtma bor. Avval uni yakunlang'; end if;
    update shops set archived_at = now() where id = p_shop; update web_stores set closed = true where shop_id = p_shop;
  elsif p_to = 'restore' then
    if h.archived_at is null then return; end if;
    if (select count(*) from shops where parent_id = h.parent_id and archived_at is null) >= branch_limit(h.parent_id) then raise exception 'Filial chegarasi to''lgan'; end if;
    update shops set archived_at = null where id = p_shop;
  else raise exception 'Noma''lum amal'; end if;
  perform act(p_shop, 'filial', case p_to when 'close' then 'Filial vaqtincha yopildi' when 'open' then 'Filial ochildi' when 'archive' then 'Filial arxivlandi' else 'Filial arxivdan qaytdi' end || coalesce(': ' || nullif(trim(p_note), ''), ''));
end $$;
-- Tarmoqdagi filiallar: xodim faqat o'ziga ochilganini ko'radi, o'tkazma qiladigan odam qolganining nomini ham
create or replace function public.branch_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare root uuid := root_of(p_shop); wide boolean := can(p_shop, 'transfer');
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return jsonb_build_object('limit', branch_limit(p_shop), 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'main', h.parent_id is null, 'name', h.name, 'kind', h.kind, 'photo_url', h.photo_url, 'logo', h.settings->>'logo', 'phone', h.phone, 'address', h.address,
      'lat', h.lat, 'lng', h.lng, 'hours', h.hours, 'opened_on', h.opened_on, 'closed', h.closed, 'close_note', h.close_note, 'archived_at', h.archived_at, 'manager_id', h.manager_id,
      'manager', (select full_name from members m where m.shop_id = h.id and m.user_id = h.manager_id), 'mine', is_member(h.id), 'owner', is_owner(h.id)) order by h.parent_id is not null, h.created_at)
    from shops h where (h.id = root or h.parent_id = root) and (is_member(h.id) or wide)), '[]'));
end $$;

-- Hamma filial bitta ekranda. Foyda faqat uni ko'rish ruxsati bor filialda chiqadi
create or replace function public.net_board(p_shop uuid, p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare root uuid := root_of(p_shop); d0 timestamptz := tk_today()::timestamp at time zone 'Asia/Tashkent';
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return jsonb_build_object('shops', (select coalesce(jsonb_agg(x order by x.main desc, x.revenue desc), '[]') from (
      select h.id, h.name, h.parent_id is null main, pr profit_ok, s.revenue, s.checks, s.cash, s.card, s.debt, s.off, case when pr then s.cost end cost,
        case when pr then e.v end expenses, case when pr then k.v end loss, t.revenue t_revenue, t.checks t_checks, case when pr then t.revenue - t.cost - te.v - tk.v end t_net,
        (select coalesce(round(sum(p.stock * p.buy_price)), 0) from products p where pr and p.shop_id = h.id and not p.archived and p.stock > 0) stock_value,
        (select count(*) from products p where p.shop_id = h.id and not p.archived and p.stock <= p.min_stock and (p.min_stock > 0 or p.stock <= 0)) low,
        (select coalesce(sum(balance), 0) from contacts c where c.shop_id = h.id and c.kind = 'customer' and c.balance > 0) debts,
        (select count(*) from members m where m.shop_id = h.id and m.active) staff,
        (select count(*) from web_orders o where o.shop_id = h.id and o.created_at >= d0) web_today,
        (select count(*) from web_orders o where o.shop_id = h.id and o.status not in ('done','canceled','rejected')) web_open,
        exists (select 1 from shifts f where f.shop_id = h.id and f.closed_at is null) shift_open,
        (select coalesce(jsonb_agg(jsonb_build_object('day', g.d::date, 'v', coalesce(z.v, 0)) order by g.d), '[]') from generate_series(tk_today() - 13, tk_today(), interval '1 day') g(d)
          left join (select (created_at at time zone 'Asia/Tashkent')::date d, sum(total) v from sales where shop_id = h.id and returned_at is null and created_at >= d0 - interval '13 days' group by 1) z on z.d = g.d::date) trend
      from (select h0.*, can(h0.id, 'profit') pr from shops h0 where (h0.id = root or h0.parent_id = root) and h0.archived_at is null and can(h0.id, 'report')) h
      cross join lateral (select coalesce(sum(total),0) revenue, coalesce(round(sum(cost)),0) cost, count(*) checks, coalesce(sum(pay_cash),0) cash, coalesce(sum(pay_card),0) card, coalesce(sum(pay_debt),0) debt, coalesce(sum(discount),0) off from sales where shop_id = h.id and returned_at is null and created_at >= p_from and created_at < p_to) s
      cross join lateral (select coalesce(sum(total),0) revenue, coalesce(round(sum(cost)),0) cost, count(*) checks from sales where shop_id = h.id and returned_at is null and created_at >= d0) t
      cross join lateral (select coalesce(sum(amount),0) v from expenses where shop_id = h.id and created_at >= p_from and created_at < p_to) e
      cross join lateral (select coalesce(sum(amount),0) v from expenses where shop_id = h.id and created_at >= d0) te
      cross join lateral (select coalesce(round(sum(-delta * coalesce(price,0))),0) v from stock_logs where shop_id = h.id and kind = 'chiqim' and created_at >= p_from and created_at < p_to) k
      cross join lateral (select coalesce(round(sum(-delta * coalesce(price,0))),0) v from stock_logs where shop_id = h.id and kind = 'chiqim' and created_at >= d0) tk) x),
    'transit', (select coalesce(round(sum((i.qty - i.got - i.damaged - i.missing - i.back) * i.buy_price)), 0) from transfer_items i join transfers f on f.id = i.transfer_id where not f.closed and f.status <> 'draft' and root_of(f.from_shop) = root and can(f.from_shop, 'profit')));
end $$;

-- ============ 4. Umumiy katalog va filiallardagi qoldiq ============
create or replace function public.twin(p products, p_to uuid) returns uuid language sql stable security definer set search_path = public as $$
  select id from products x where x.shop_id = p_to and not x.archived and x.unit = p.unit
    and ((p.barcode is not null and x.barcode = p.barcode) or (lower(x.name) = lower(p.name) and x.size is not distinct from p.size and x.color is not distinct from p.color))
  order by (x.barcode is not distinct from p.barcode) desc, x.created_at limit 1 $$;
create or replace function public.stock_net(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare root uuid := root_of(p_shop);
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', k, 'name', nm, 'unit', unit, 'photo', photo, 'barcode', bc, 'total', total, 'way', coalesce(w.q, 0), 'rows', rows) order by nm) from (
    select coalesce(p.barcode, lower(p.name) || '|' || coalesce(p.size, '') || '|' || coalesce(p.color, '')) || '|' || p.unit k, min(p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, '')) nm, p.unit, max(p.photo_url) photo, max(p.barcode) bc, sum(greatest(p.stock, 0)) total, array_agg(p.id) ids,
      jsonb_agg(jsonb_build_object('shop', p.shop_id, 'id', p.id, 'stock', p.stock, 'reserved', p.reserved, 'min', p.min_stock, 'sell', p.sell_price, 'exp', p.expires_on)) rows
    from products p join shops h on h.id = p.shop_id where (h.id = root or h.parent_id = root) and h.archived_at is null and is_member(h.id) and not p.archived group by 1, p.unit) g
    left join lateral (select sum(i.qty - i.got - i.damaged - i.missing - i.back) q from transfer_items i join transfers f on f.id = i.transfer_id where i.product_id = any (g.ids) and not f.closed and f.status <> 'draft') w on true), '[]');
end $$;
create or replace function public.catalog_copy(p_from uuid, p_to uuid, p_ids jsonb default null) returns int language plpgsql security definer set search_path = public as $$
declare p products%rowtype; n int := 0;
begin
  if not (can(p_from, 'stock') and can(p_to, 'price')) then raise exception 'Ruxsat yo''q'; end if;
  if p_from = p_to or root_of(p_from) is distinct from root_of(p_to) then raise exception 'Faqat o''z filiallaringiz orasida'; end if;
  for p in select * from products where shop_id = p_from and not archived and (p_ids is null or p_ids ? id::text) order by created_at loop
    if twin(p, p_to) is not null then continue; end if;
    insert into products(shop_id, name, barcode, category, unit, is_weighed, buy_price, sell_price, wholesale_price, stock, min_stock, photo_url, size, color, attrs)
      values (p_to, p.name, p.barcode, p.category, p.unit, p.is_weighed, p.buy_price, p.sell_price, p.wholesale_price, 0, p.min_stock, p.photo_url, p.size, p.color, p.attrs); n := n + 1;
  end loop;
  return n;
end $$;
-- Bitta tovar narxini tanlangan filiallarda birdan o'zgartirish
create or replace function public.price_net(p_shop uuid, p_product uuid, p_sell numeric, p_whole numeric, p_shops uuid[]) returns int language plpgsql security definer set search_path = public as $$
declare p products%rowtype; s uuid; t uuid; n int := 0;
begin
  select * into p from products where id = p_product and shop_id = p_shop; if not found then raise exception 'Mahsulot topilmadi'; end if;
  if p_sell is null or p_sell < 0 or coalesce(p_whole, 0) < 0 then raise exception 'Narx noto''g''ri'; end if;
  foreach s in array p_shops loop
    if not can(s, 'price') or root_of(s) is distinct from root_of(p_shop) then raise exception 'Bu filial narxini o''zgartirish ruxsati yo''q'; end if;
    t := case when s = p_shop then p.id else twin(p, s) end; if t is null then continue; end if;
    update products set sell_price = p_sell, wholesale_price = coalesce(p_whole, wholesale_price) where id = t; n := n + 1;
  end loop;
  return n;
end $$;

-- ============ 5. Muddat partiyalari ============
create or replace function public.batch_in(p_shop uuid, p_product uuid, p_exp date, p_qty numeric) returns void language sql security definer set search_path = public as $$
  insert into batches(shop_id, product_id, expires_on, qty) select p_shop, p_product, p_exp, p_qty where p_exp is not null and p_qty > 0 $$;
create or replace function public.batch_move() returns trigger language plpgsql security definer set search_path = public as $$
declare left_ numeric; b record; had boolean; nx date;
begin
  if tg_op = 'INSERT' then perform batch_in(new.shop_id, new.id, new.expires_on, new.stock); return null; end if;
  if new.stock < old.stock then
    left_ := old.stock - new.stock; had := false;
    for b in select id, qty from batches where product_id = new.id and qty > 0 order by expires_on, created_at for update loop
      had := true; exit when left_ <= 0;
      update batches set qty = qty - least(qty, left_) where id = b.id; left_ := left_ - least(b.qty, left_);
    end loop;
    if had then select min(expires_on) into nx from batches where product_id = new.id and qty > 0; perform set_config('ombor.batch', '1', true); update products set expires_on = nx where id = new.id and expires_on is distinct from nx; perform set_config('ombor.batch', '', true); end if;
  elsif new.expires_on is distinct from old.expires_on and coalesce(current_setting('ombor.batch', true), '') <> '1' and coalesce(current_setting('ombor.kind', true), '') not in ('kirim','kochdi') then
    -- Muddat tovar oynasida qo'lda yozildi: hamma qoldiq shu muddatda deb olinadi
    update batches set qty = 0 where product_id = new.id and qty > 0; perform batch_in(new.shop_id, new.id, new.expires_on, new.stock);
  end if;
  return null;
end $$;
insert into public.batches(shop_id, product_id, expires_on, qty) select shop_id, id, expires_on, stock from public.products p where expires_on is not null and stock > 0 and not archived and not exists (select 1 from public.batches b where b.product_id = p.id);
drop trigger if exists products_batch on public.products;
create trigger products_batch after insert or update of stock, expires_on on public.products for each row execute function public.batch_move();
select public.tuzat('public.receive_goods(uuid,jsonb,uuid,numeric,uuid)', 'insert into receipt_items(receipt_id, product_id, qty, buy_price) values (v_rec, v_pid, q, b);', 'insert into receipt_items(receipt_id, product_id, qty, buy_price) values (v_rec, v_pid, q, b); perform batch_in(p_shop, v_pid, v_exp, q);');

-- ============ 6. Filiallararo o'tkazma: jo'natildi, yo'lda, qabul qilindi ============
create or replace function public.transfer_json(t public.transfers) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(t) - 'items' - 'created_by' || jsonb_build_object('from_name', (select name from shops where id = t.from_shop), 'to_name', (select name from shops where id = t.to_shop),
    'total', case when can(t.from_shop, 'buy') or can(t.to_shop, 'buy') then t.total end, 'can_send', can(t.from_shop, 'transfer'), 'can_receive', can(t.to_shop, 'transfer'),
    'items', case when exists (select 1 from transfer_items where transfer_id = t.id) then (select jsonb_agg(jsonb_build_object('id', i.id, 'product_id', i.product_id, 'name', i.name, 'unit', i.unit, 'barcode', i.barcode, 'qty', i.qty, 'got', i.got, 'damaged', i.damaged, 'missing', i.missing, 'back', i.back) order by i.name) from transfer_items i where i.transfer_id = t.id)
      else (select jsonb_agg(e || jsonb_build_object('got', e->'qty', 'damaged', 0, 'missing', 0, 'back', 0)) from jsonb_array_elements(t.items) e) end) $$;
create or replace function public.transfer_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not can(p_shop, 'transfer') then raise exception 'Sizga filiallararo o''tkazma ruxsati berilmagan'; end if;
  return coalesce((select jsonb_agg(transfer_json(t) order by t.closed, t.created_at desc) from (select * from transfers where from_shop = p_shop or (to_shop = p_shop and status <> 'draft') order by closed, created_at desc limit 200) t), '[]');
end $$;
-- p_send = false: qoralama saqlanadi. true: tovar jo'natiladi va qoldiqdan chiqadi. Bir xil p_id bilan qayta yuborilsa, ikkinchi marta ayirmaydi
create or replace function public.transfer_save(p_id uuid, p_from uuid, p_to uuid, p_items jsonb, p_note text, p_send boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare t transfers%rowtype; r record; p products%rowtype; tot numeric := 0; nt text;
begin
  if p_id is null then raise exception 'Raqam yo''q'; end if;
  perform need(p_from, 'transfer'); if auth.uid() is null then raise exception 'Avval kiring'; end if;
  perform pg_advisory_xact_lock(hashtext(p_id::text));
  select * into t from transfers where id = p_id for update;
  if found and t.from_shop <> p_from then raise exception 'Ruxsat yo''q'; end if;
  if found and t.status <> 'draft' then return transfer_json(t); end if;
  if p_from = p_to or root_of(p_from) is distinct from root_of(p_to) then raise exception 'Faqat o''z filiallaringiz orasida ko''chiriladi'; end if;
  perform net_need(p_from);
  if exists (select 1 from shops where id in (p_from, p_to) and archived_at is not null) then raise exception 'Arxivdagi filialga o''tkazma qilib bo''lmaydi'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Tovar tanlanmagan'; end if;
  if jsonb_array_length(p_items) > 300 then raise exception 'Bitta o''tkazmada 300 xildan ko''p tovar bo''lmaydi'; end if;
  if t.id is null then
    update shops set next_transfer_no = next_transfer_no + 1 where id = root_of(p_from) returning next_transfer_no - 1 into t.number;
    insert into transfers(id, from_shop, to_shop, items, status, closed, number, note, created_by, created_name) values (p_id, p_from, p_to, '[]', 'draft', false, t.number, nullif(left(trim(p_note), 500), ''), auth.uid(), my_name(p_from)) returning * into t;
  else
    update transfers set to_shop = p_to, note = nullif(left(trim(p_note), 500), '') where id = p_id returning * into t; delete from transfer_items where transfer_id = p_id;
  end if;
  if p_send then perform lock_products(p_from, p_items); end if;
  select name into nt from shops where id = p_to;
  perform set_config('ombor.kind', 'kochdi', true); perform set_config('ombor.note', 'O''tkazma #' || t.number || ': ' || nt || ' ga', true);
  for r in select (e->>'product_id')::uuid pid, sum((e->>'qty')::numeric) q from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    select * into p from products where id = r.pid and shop_id = p_from and not archived; if not found then raise exception 'Mahsulot topilmadi'; end if;
    if r.q is null or r.q <= 0 or (p.unit in ('dona','juft') and r.q <> trunc(r.q)) then raise exception 'Soni noto''g''ri: %', p.name; end if;
    if p_send then
      if r.q > p.stock - p.reserved then raise exception '% yetarli emas. Omborda: %', p.name, trim_scale(greatest(0, p.stock - p.reserved)); end if;
      perform set_config('ombor.price', p.buy_price::text, true); update products set stock = stock - r.q where id = p.id;
    end if;
    insert into transfer_items(transfer_id, product_id, name, unit, barcode, qty, buy_price, expires_on) values (p_id, p.id, p.name || coalesce(' ' || p.size, '') || coalesce(', ' || p.color, ''), p.unit, p.barcode, r.q, p.buy_price, p.expires_on);
    tot := tot + r.q * p.buy_price;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true);
  update transfers set total = round(tot), status = case when p_send then 'sent' else 'draft' end, sent_at = case when p_send then now() end, sent_name = case when p_send then my_name(p_from) end where id = p_id returning * into t;
  if p_send then perform act(p_from, 'otkazma', 'O''tkazma #' || t.number || ' jo''natildi: ' || nt, t.total); perform act(p_to, 'otkazma', 'O''tkazma #' || t.number || ' yo''lda: ' || (select name from shops where id = p_from), t.total); end if;
  return transfer_json(t);
end $$;
create or replace function public.transfer_road(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t transfers%rowtype;
begin
  select * into t from transfers where id = p_id for update; if not found or not can(t.from_shop, 'transfer') then raise exception 'O''tkazma topilmadi'; end if;
  if t.status = 'sent' then update transfers set status = 'road', road_at = now() where id = p_id returning * into t; end if;
  return transfer_json(t);
end $$;
-- p_rows: [{id, got, damaged, missing}] shu safar kelgani. Hammasi kelmagan bo'lsa, qolgani yo'lda turaveradi
create or replace function public.transfer_receive(p_id uuid, p_rows jsonb, p_note text default null, p_op uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare t transfers%rowtype; r record; i transfer_items%rowtype; p products%rowtype; v uuid; o jsonb; nf text; lost_ numeric := 0; n int := 0;
begin
  select * into t from transfers where id = p_id for update; if not found then raise exception 'O''tkazma topilmadi'; end if;
  if not can(t.to_shop, 'transfer') then raise exception 'Buni faqat qabul qiluvchi filial xodimi tasdiqlaydi'; end if;
  o := op_begin(t.to_shop, p_op); if o is not null then return transfer_json(t); end if;
  if t.closed or t.status not in ('sent','road','part') then raise exception 'Bu o''tkazma allaqachon yakunlangan'; end if;
  select name into nf from shops where id = t.from_shop;
  for r in select (e->>'id')::uuid id, coalesce((e->>'got')::numeric, 0) g, coalesce((e->>'damaged')::numeric, 0) d, coalesce((e->>'missing')::numeric, 0) m from jsonb_array_elements(p_rows) e order by 1 loop
    select * into i from transfer_items where id = r.id and transfer_id = p_id for update; if not found then raise exception 'Qator topilmadi'; end if;
    if least(r.g, r.d, r.m) < 0 or r.g + r.d + r.m > i.qty - i.got - i.damaged - i.missing - i.back then raise exception '%: jo''natilgandan ko''p yozilgan', i.name; end if;
    if r.g + r.d + r.m = 0 then continue; end if; n := n + 1;
    select * into p from products where id = i.product_id;
    v := case when p.id is null then null else twin(p, t.to_shop) end;
    if v is null and i.barcode is not null then select id into v from products where shop_id = t.to_shop and barcode = i.barcode and not archived; end if;
    perform set_config('ombor.kind', 'kochdi', true); perform set_config('ombor.note', 'O''tkazma #' || t.number || ': ' || nf || ' dan', true); perform set_config('ombor.price', i.buy_price::text, true); perform set_config('ombor.transfer', '1', true);
    if v is null then
      insert into products(shop_id, name, barcode, category, unit, is_weighed, buy_price, sell_price, wholesale_price, stock, min_stock, photo_url, size, color, attrs)
        values (t.to_shop, coalesce(p.name, i.name), i.barcode, p.category, i.unit, i.unit = 'kg', i.buy_price, coalesce(p.sell_price, 0), coalesce(p.wholesale_price, 0), 0, coalesce(p.min_stock, 0), p.photo_url, p.size, p.color, coalesce(p.attrs, '{}')) returning id into v;
    else perform 1 from products where id = v for update; end if;
    -- Kelmagan va buzilgani ham filialga kirim bo'lib, darhol zarar (chiqim) yoziladi: pul hisobi yo'qolib qolmaydi
    update products set stock = stock + r.g + r.d + r.m, buy_price = case when i.buy_price > 0 then i.buy_price else buy_price end where id = v;
    if r.d + r.m > 0 then
      perform set_config('ombor.kind', 'chiqim', true); perform set_config('ombor.note', concat_ws(', ', case when r.d > 0 then 'Yo''lda buzilgan: ' || trim_scale(r.d) end, case when r.m > 0 then 'Yetib kelmagan: ' || trim_scale(r.m) end) || ' (o''tkazma #' || t.number || ')', true);
      update products set stock = stock - r.d - r.m where id = v; lost_ := lost_ + (r.d + r.m) * i.buy_price;
    end if;
    perform set_config('ombor.kind', 'kochdi', true);
    if i.expires_on is not null and r.g > 0 then perform batch_in(t.to_shop, v, i.expires_on, r.g); update products set expires_on = least(expires_on, i.expires_on) where id = v; end if;
    update transfer_items set got = got + r.g, damaged = damaged + r.d, missing = missing + r.m where id = i.id;
  end loop;
  perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true); perform set_config('ombor.price', '', true); perform set_config('ombor.transfer', '', true);
  if n = 0 then raise exception 'Kelgan tovar sonini yozing'; end if;
  update transfers set closed = not exists (select 1 from transfer_items where transfer_id = p_id and got + damaged + missing + back < qty),
    status = case when exists (select 1 from transfer_items where transfer_id = p_id and got < qty) then 'part' else 'done' end,
    received_at = now(), received_name = my_name(t.to_shop), note = coalesce(nullif(concat_ws(E'\n', note, nullif(left(trim(p_note), 300), '')), ''), note) where id = p_id returning * into t;
  perform act(t.to_shop, 'otkazma', 'O''tkazma #' || t.number || case when t.status = 'done' then ' qabul qilindi' else ' qisman qabul qilindi' end || ': ' || nf || case when lost_ > 0 then ', zarar ' || fmt(lost_) else '' end, t.total);
  perform op_end(p_op, '{}'); return transfer_json(t);
end $$;
-- Bekor qilinsa, hali qabul qilinmagani jo'natgan filialga qaytadi
create or replace function public.transfer_cancel(p_id uuid, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare t transfers%rowtype; i record; q numeric;
begin
  select * into t from transfers where id = p_id for update; if not found or not can(t.from_shop, 'transfer') then raise exception 'O''tkazma topilmadi'; end if;
  if t.closed then return transfer_json(t); end if;
  if t.status <> 'draft' then
    if coalesce(trim(p_note), '') = '' then raise exception 'Bekor qilish sababini yozing'; end if;
    perform set_config('ombor.kind', 'kochdi', true); perform set_config('ombor.note', 'O''tkazma #' || t.number || ' bekor qilindi', true);
    for i in select * from transfer_items where transfer_id = p_id order by product_id for update loop
      q := i.qty - i.got - i.damaged - i.missing - i.back; if q <= 0 then continue; end if;
      update products set stock = stock + q, archived = false where id = i.product_id; if not found then raise exception 'Tovar topilmadi: %', i.name; end if;
      if i.expires_on is not null then perform batch_in(t.from_shop, i.product_id, i.expires_on, q); update products set expires_on = least(expires_on, i.expires_on) where id = i.product_id; end if;
      update transfer_items set back = back + q where id = i.id;
    end loop;
    perform set_config('ombor.kind', '', true); perform set_config('ombor.note', '', true);
  end if;
  update transfers set status = case when status = 'part' then 'part' else 'canceled' end, closed = true, canceled_at = now(), canceled_name = my_name(t.from_shop), cancel_note = nullif(left(trim(p_note), 300), '') where id = p_id returning * into t;
  perform act(t.from_shop, 'otkazma', 'O''tkazma #' || t.number || ' bekor qilindi' || coalesce(': ' || t.cancel_note, ''));
  return transfer_json(t);
end $$;
drop policy if exists "transfers_read" on public.transfers;
create policy "transfers_read" on public.transfers for select to authenticated using (can(from_shop, 'transfer') or can(to_shop, 'transfer'));

-- ============ 7. Xodimlar ============
create or replace function public.staff_list(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare root uuid := root_of(p_shop);
begin
  if not can(p_shop, 'staff') then raise exception 'Xodimlarni ko''rish ruxsati yo''q'; end if;
  return coalesce((select jsonb_agg(x order by x.role, x.name) from (select m.user_id, max(m.full_name) as name, max(m.phone) phone, min(m.role) as role,
      jsonb_agg(jsonb_build_object('shop', h.id, 'name', h.name, 'role', m.role, 'job', m.job, 'perms', m.perms, 'active', m.active) order by h.parent_id is not null, h.created_at) branches
    from members m join shops h on h.id = m.shop_id where (h.id = root or h.parent_id = root) and h.archived_at is null and can(h.id, 'staff') group by m.user_id) x), '[]');
end $$;
create or replace function public.staff_save(p_shop uuid, p_phone text, p_user uuid, p_job text, p_perms jsonb, p_shops uuid[]) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid := p_user; nm text; ph text := p_phone; s uuid; k text; lim int := staff_limit(p_shop); root uuid := root_of(p_shop);
begin
  if not can(p_shop, 'staff') then raise exception 'Xodimlarni boshqarish ruxsati yo''q'; end if;
  if p_job not in ('boshqaruvchi','kassir','omborchi','hisobchi','kuryer') then raise exception 'Lavozimni tanlang'; end if;
  if v is null then
    select id into v from auth.users where email = regexp_replace(p_phone, '\D', '', 'g') || '@ombor.pro';
    if v is null then raise exception 'Bu raqam bilan ro''yxatdan o''tgan odam topilmadi. Xodim avval o''z telefonida ro''yxatdan o''tsin'; end if;
  elsif not exists (select 1 from members m join shops h on h.id = m.shop_id where m.user_id = v and (h.id = root or h.parent_id = root)) then raise exception 'Xodim topilmadi'; end if;
  if v = auth.uid() then raise exception 'O''z ruxsatingizni o''zgartira olmaysiz'; end if;
  if coalesce(array_length(p_shops, 1), 0) = 0 then raise exception 'Kamida bitta filialni tanlang'; end if;
  if exists (select 1 from members m join shops h on h.id = m.shop_id where m.user_id = v and m.role = 'owner' and (h.id = root or h.parent_id = root)) then raise exception 'Biznes egasining ruxsati o''zgartirilmaydi'; end if;
  for k in select jsonb_object_keys(coalesce(p_perms, '{}')) loop
    if k not in ('buy','profit','sell','discount','return','debt','stock','price','transfer','report','staff','settings') or jsonb_typeof(p_perms->k) <> 'boolean' then raise exception 'Noma''lum ruxsat'; end if;
  end loop;
  select coalesce(raw_user_meta_data->>'full_name', p_phone), coalesce(nullif(p_phone, ''), '+' || split_part(email, '@', 1)) into nm, ph from auth.users where id = v;
  foreach s in array p_shops loop
    if root_of(s) is distinct from root or not can(s, 'staff') then raise exception 'Bu filialga xodim biriktirish ruxsati yo''q'; end if;
    -- O'zida yo'q ruxsatni boshqaga bera olmaydi
    if not is_owner(s) then for k in select unnest(array['buy','profit','sell','discount','return','debt','stock','price','transfer','report','staff','settings']) loop
      if coalesce((p_perms->>k)::boolean, job_can(p_job, k)) and not can(s, k) then raise exception 'O''zingizda yo''q ruxsatni bera olmaysiz'; end if; end loop; end if;
    insert into members(shop_id, user_id, role, full_name, phone, job, perms, active) values (s, v, 'seller', nm, ph, p_job, coalesce(p_perms, '{}'), true)
      on conflict (shop_id, user_id) do update set job = excluded.job, perms = excluded.perms, active = true;
    perform act(s, 'xodim', 'Xodim: ' || nm || ', ' || job_name('seller', p_job));
  end loop;
  update members m set active = false from shops h where h.id = m.shop_id and m.user_id = v and m.role <> 'owner' and (h.id = root or h.parent_id = root) and can(h.id, 'staff') and not (m.shop_id = any (p_shops));
  if lim is not null and (select count(distinct m.user_id) from members m join shops h on h.id = m.shop_id where (h.id = root or h.parent_id = root) and m.active and m.role <> 'owner') > lim then raise exception 'Xodim chegarasi: % ta', lim; end if;
  return v;
end $$;
create or replace function public.staff_off(p_shop uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare root uuid := root_of(p_shop);
begin
  if not can(p_shop, 'staff') then raise exception 'Xodimlarni boshqarish ruxsati yo''q'; end if;
  if p_user = auth.uid() then raise exception 'O''zingizni o''chira olmaysiz'; end if;
  update members m set active = false from shops h where h.id = m.shop_id and m.user_id = p_user and m.role <> 'owner' and (h.id = root or h.parent_id = root) and can(h.id, 'staff');
  perform act(p_shop, 'xodim', 'Xodim o''chirildi: ' || coalesce((select full_name from members where shop_id = p_shop and user_id = p_user), ''));
end $$;

-- ============ 8. Smena: farq bo'lsa sababi yoziladi ============
select public.tuzat('public.shift_close(uuid,numeric,text)', 'df := p_counted - ex;', 'df := p_counted - ex; if df <> 0 and coalesce(trim(p_note), '''') = '''' then raise exception ''Kassada farq bor (%). Sababini izohga yozing'', fmt(df); end if;');

-- ============ 9. Mijozlar ============
create or replace function public.customer_list(p_shop uuid, p_arch boolean default false) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(x order by x.spent desc, x.name) from (
    select c.id, c.name, c.phone, c.photo_url, c.address, c.note, count(s.id) visits, coalesce(sum(s.total), 0) spent, max(s.created_at) last_at,
      coalesce((tk_today() - (max(s.created_at) at time zone 'Asia/Tashkent')::date)::int, 999) as last, (c.created_at at time zone 'Asia/Tashkent')::date since, c.balance debt, c.bonus
    from contacts c left join sales s on s.contact_id = c.id and s.shop_id = c.shop_id and s.returned_at is null where c.shop_id = p_shop and c.kind = 'customer' and c.archived = p_arch group by c.id) x), '[]');
end $$;
create or replace function public.tel9(p text) returns text language sql immutable set search_path = public as $$ select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 9), '') $$;
create or replace function public.customer_card(p_shop uuid, p_contact uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c contacts%rowtype; root uuid := root_of(p_shop);
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from contacts where id = p_contact and shop_id = p_shop and kind = 'customer'; if not found then raise exception 'Mijoz topilmadi'; end if;
  return jsonb_build_object('fav', coalesce((select jsonb_agg(x) from (select i.name, i.unit, sum(i.qty) qty, sum(i.total) total, count(distinct s.id) times from sale_items i join sales s on s.id = i.sale_id where s.contact_id = c.id and s.returned_at is null and i.qty > 0 group by 1, 2 order by 5 desc, 4 desc limit 6) x), '[]'),
    'sales', coalesce((select jsonb_agg(x) from (select s.id, s.number, s.total, s.pay_method, s.pay_debt, s.created_at, s.returned_at, (select string_agg(name, ', ') from sale_items where sale_id = s.id) goods from sales s where s.contact_id = c.id order by s.created_at desc limit 30) x), '[]'),
    'pays', case when can(p_shop, 'debt') then coalesce((select jsonb_agg(x) from (select id, amount, method, kind, note, created_at from debt_payments where contact_id = c.id order by created_at desc limit 30) x), '[]') else '[]' end,
    'branches', coalesce((select jsonb_agg(x) from (select h.id shop, h.name, d.id, d.balance debt, (select coalesce(sum(total), 0) from sales where contact_id = d.id and returned_at is null) spent, (select count(*) from sales where contact_id = d.id and returned_at is null) visits, (select max(created_at) from sales where contact_id = d.id) last_at
      from contacts d join shops h on h.id = d.shop_id where (h.id = root or h.parent_id = root) and is_member(h.id) and d.kind = 'customer' and (d.id = c.id or tel9(d.phone) = tel9(c.phone)) order by h.parent_id is not null, h.created_at) x), '[]'));
end $$;
-- Shu biznesning boshqa filialida bor mijozni telefonidan taniydi
create or replace function public.customer_find(p_shop uuid, p_phone text) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(x) from (select d.name, d.phone, d.address, d.note, d.photo_url, h.name shop, d.balance debt from contacts d join shops h on h.id = d.shop_id
    where is_member(p_shop) and is_member(h.id) and h.id <> p_shop and root_of(h.id) = root_of(p_shop) and d.kind = 'customer' and not d.archived and length(tel9(p_phone)) = 9 and tel9(d.phone) = tel9(p_phone) order by d.created_at limit 1) x $$;
create or replace function public.customer_archive(p_shop uuid, p_contact uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare c contacts%rowtype;
begin
  perform need(p_shop, 'debt'); if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into c from contacts where id = p_contact and shop_id = p_shop for update; if not found then raise exception 'Mijoz topilmadi'; end if;
  if p_on and c.balance <> 0 then raise exception 'Mijozda % so''m qarz bor. Avval qarzni yoping', fmt(c.balance); end if;
  update contacts set archived = p_on where id = c.id; perform act(p_shop, 'mijoz', case when p_on then 'Mijoz arxivlandi: ' else 'Mijoz arxivdan qaytdi: ' end || c.name);
end $$;

-- ============ 10. Ogohlantirishlar ============
create or replace function public.alerts(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare h shops%rowtype; a jsonb; r jsonb := '[]'; m int; st boolean := can(p_shop, 'stock');
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  select * into h from shops where id = p_shop; a := coalesce(h.settings->'alerts', '{}'); m := least(90, greatest(1, coalesce((a->>'days')::int, 30)));
  r := r || coalesce((select jsonb_agg(jsonb_build_object('k', case when stock <= 0 then 'out' else 'low' end, 'id', id, 't', name || coalesce(' ' || size, ''), 'n', stock, 'u', unit, 'min', min_stock) order by stock <= 0 desc, stock) from (select * from products where shop_id = p_shop and not archived and (stock <= 0 or (min_stock > 0 and stock <= min_stock)) order by stock <= 0 desc, stock limit 100) x), '[]');
  r := r || coalesce((select jsonb_agg(jsonb_build_object('k', 'exp', 'id', product_id, 't', name, 'n', qty, 'u', unit, 'd', expires_on - tk_today(), 'at', expires_on) order by expires_on) from (select b.product_id, p.name || coalesce(' ' || p.size, '') as name, p.unit, b.expires_on, sum(b.qty) qty from batches b join products p on p.id = b.product_id where b.shop_id = p_shop and b.qty > 0 and not p.archived and p.stock > 0 and b.expires_on <= tk_today() + m group by 1, 2, 3, 4 order by 4 limit 100) x), '[]');
  if can(p_shop, 'transfer') then r := r || coalesce((select jsonb_agg(jsonb_build_object('k', 'way', 'id', t.id, 't', (select name from shops where id = t.from_shop), 'n', t.number, 'at', t.sent_at) order by t.sent_at) from transfers t where t.to_shop = p_shop and not t.closed and t.status <> 'draft'), '[]'); end if;
  if can(p_shop, 'report') then r := r || coalesce((select jsonb_agg(jsonb_build_object('k', 'kassa', 'id', f.id, 't', f.closed_name, 'n', f.counted - f.expected, 'at', f.closed_at) order by f.closed_at desc) from shifts f where f.shop_id = p_shop and f.closed_at > now() - interval '7 days' and f.counted <> f.expected), '[]'); end if;
  r := r || coalesce((select jsonb_agg(jsonb_build_object('k', 'web', 'id', o.id, 't', o.name, 'n', o.number, 'at', o.created_at) order by o.created_at) from web_orders o where o.shop_id = p_shop and o.status = 'new'), '[]');
  if is_owner(p_shop) and h.paid_until - tk_today() <= 7 then r := r || jsonb_build_array(jsonb_build_object('k', 'tarif', 't', 'Tarif', 'd', h.paid_until - tk_today(), 'at', h.paid_until)); end if;
  return r;
end $$;

-- ============ 11. Avto-zaxira: kuniga bitta, oxirgi 7 tasi saqlanadi ============
create or replace function public.backup_auto(p_shop uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if not is_owner(p_shop) or exists (select 1 from backups where shop_id = p_shop and day = tk_today()) then return false; end if;
  d := backup_shop(p_shop) || jsonb_build_object('dastur', 'Ombor Pro', 'manba', 'baza', 'sana', now());
  if octet_length(d::text) > 20000000 then return false; end if;
  insert into backups(shop_id, day, size, info, data) values (p_shop, tk_today(), octet_length(d::text), jsonb_build_object('products', jsonb_array_length(d->'products'), 'sales', jsonb_array_length(d->'sales'), 'contacts', jsonb_array_length(d->'contacts')), d) on conflict do nothing;
  delete from backups where shop_id = p_shop and day not in (select day from backups where shop_id = p_shop order by day desc limit 7);
  return true;
end $$;
create or replace function public.backup_list(p_shop uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'size', size, 'info', info, 'at', created_at) order by day desc), '[]') from backups where shop_id = p_shop and is_owner(p_shop) $$;
create or replace function public.backup_get(p_shop uuid, p_day date) returns jsonb language sql stable security definer set search_path = public as $$ select data from backups where shop_id = p_shop and day = p_day and is_owner(p_shop) $$;
-- Tiklangandan keyin bazadagi son va summalar nusxadagisi bilan solishtiriladi
create or replace function public.backup_check(p_shop uuid, p_data jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t text; n bigint; m bigint; r jsonb := '[]'; a numeric; b numeric;
begin
  if not is_owner(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  foreach t in array array['products','contacts','sales','receipts','debt_payments','expenses','shifts'] loop
    execute format('select count(*) from public.%I where shop_id = $1', t) into n using p_shop; m := coalesce(jsonb_array_length(p_data->t), 0); r := r || jsonb_build_object('t', t, 'baza', n, 'nusxa', m, 'ok', n = m);
  end loop;
  select coalesce(sum(stock), 0) into a from products where shop_id = p_shop; select coalesce(sum((e->>'stock')::numeric), 0) into b from jsonb_array_elements(coalesce(p_data->'products', '[]')) e; r := r || jsonb_build_object('t', 'stock', 'baza', a, 'nusxa', b, 'ok', a = b);
  select coalesce(sum(balance), 0) into a from contacts where shop_id = p_shop; select coalesce(sum((e->>'balance')::numeric), 0) into b from jsonb_array_elements(coalesce(p_data->'contacts', '[]')) e; r := r || jsonb_build_object('t', 'balance', 'baza', a, 'nusxa', b, 'ok', a = b);
  select coalesce(sum(total), 0) into a from sales where shop_id = p_shop; select coalesce(sum((e->>'total')::numeric), 0) into b from jsonb_array_elements(coalesce(p_data->'sales', '[]')) e; r := r || jsonb_build_object('t', 'total', 'baza', a, 'nusxa', b, 'ok', a = b);
  return r;
end $$;

-- ============ 12. Internetsiz savdo: aloqa qaytganda asl vaqti yoziladi ============
create or replace function public.sale_time(p_sale uuid, p_at timestamptz) returns void language sql security definer set search_path = public as $$
  update sales set created_at = p_at where id = p_sale and seller_id = auth.uid() and returned_at is null and created_at > now() - interval '10 minutes' and p_at < created_at and p_at > now() - interval '3 days' $$;

-- ============ 13. Tovarlar: kelish narxi faqat ruxsati borga ============
create or replace function public.product_list(p_shop uuid, p_arch boolean default false, p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b boolean := can(p_shop, 'buy');
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  return coalesce((select jsonb_agg(case when b then to_jsonb(p) else to_jsonb(p) || jsonb_build_object('buy_price', 0, 'attrs', p.attrs - 'usd_buy') end order by p.name, p.id) from products p where p.shop_id = p_shop and (p.id = p_id or (p_id is null and p.archived = p_arch))), '[]');
end $$;

-- ============ 14. Onlayn do'kon: mijoz filial tanlaydi ============
create or replace function public.web_branches(p_slug text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', w.slug, 'name', h.name, 'address', coalesce(w.address, h.address), 'lat', coalesce(w.lat, h.lat), 'lng', coalesce(w.lng, h.lng), 'closed', w.closed or h.closed, 'main', w.shop_id::text = coalesce(r.settings #>> '{web,main}', r.id::text)) order by h.parent_id is not null, h.created_at), '[]')
  from web_stores s join shops r on r.id = root_of(s.shop_id) join shops h on (h.id = r.id or h.parent_id = r.id) join web_stores w on w.shop_id = h.id
  where s.slug = lower(p_slug) and coalesce(r.settings #>> '{web,branches}', '') = 'true' and h.archived_at is null and web_live(w) $$;

-- ============ 15. Yordam so'rovi va admin ============
create or replace function public.support_send(p_shop uuid, p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if length(coalesce(trim(p_text), '')) < 3 then raise exception 'Savolingizni yozing'; end if;
  if (select count(*) from support where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then raise exception 'Bir soatda 5 tadan ko''p yuborib bo''lmaydi'; end if;
  insert into support(shop_id, user_id, who, phone, body) select p_shop, auth.uid(), full_name, phone, left(trim(p_text), 2000) from members where shop_id = p_shop and user_id = auth.uid();
end $$;
create or replace function public.support_mine(p_shop uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (select id, body, answer, answered_at, created_at from support where shop_id = p_shop and user_id = auth.uid() order by created_at desc limit 20) x $$;
create or replace function public.admin_support(p_id uuid default null, p_answer text default null) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  if p_id is not null then if coalesce(trim(p_answer), '') = '' then raise exception 'Javobni yozing'; end if; update support set answer = left(trim(p_answer), 2000), answered_at = now() where id = p_id; end if;
  return coalesce((select jsonb_agg(x) from (select s.id, s.who, s.phone, s.body, s.answer, s.answered_at, s.created_at, h.name shop from support s join shops h on h.id = s.shop_id order by s.answer is not null, s.created_at desc limit 200) x), '[]');
end $$;
create or replace function public.admin_board() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare td date := tk_today();
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  return jsonb_build_object('businesses', (select count(*) from shops where parent_id is null), 'active', (select count(*) from shops where parent_id is null and not blocked and paid_until >= td), 'branches', (select count(*) from shops where parent_id is not null and archived_at is null),
    'trial', (select count(*) from shops where parent_id is null and trial_from is not null and td - trial_from between 0 and 20), 'soon', (select count(*) from shops where parent_id is null and paid_until between td and td + 7), 'expired', (select count(*) from shops where parent_id is null and paid_until < td),
    'web', (select count(*) from web_stores w where web_state(w) = 'active'), 'web_trial', (select count(*) from web_stores w where web_state(w) = 'trial'), 'support', (select count(*) from support where answer is null),
    'limits', coalesce((select data->'limits' from app_settings where id = 1), '{}'), 'own', (select coalesce(jsonb_object_agg(id, limits), '{}') from shops where limits <> '{}'),
    'revenue', (select coalesce(jsonb_agg(x order by x.m), '[]') from (select to_char(decided_at at time zone 'Asia/Tashkent', 'YYYY-MM') m, sum(sum) filter (where kind = 'web') web, sum(sum) filter (where kind <> 'web') tarif from shop_requests where status = 'approved' and sum > 0 and decided_at > now() - interval '12 months' group by 1) x),
    'log', (select coalesce(jsonb_agg(x), '[]') from (select l.id, l.shop_name shop, l.what, l.note, l.at, coalesce((select full_name from members where user_id = l.who limit 1), 'Tizim') who from web_log l order by l.id desc limit 100) x));
end $$;
-- p_shop bo'sh: hamma uchun versiya bo'yicha chegara. Mavjud filial va xodimlar o'chmaydi, faqat yangisi cheklanadi
create or replace function public.admin_limits(p_shop uuid, p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
declare d jsonb := '{}'; k text;
begin
  if not is_admin() then raise exception 'Faqat admin'; end if;
  for k in select jsonb_object_keys(p_data) loop
    if k not in ('b1','b2','b3','s1','s2','s3','branches','staff') then raise exception 'Noma''lum chegara'; end if;
    if p_data->>k is not null then if (p_data->>k)::int not between 0 and 1000 then raise exception 'Chegara 0 dan 1000 gacha'; end if; d := d || jsonb_build_object(k, (p_data->>k)::int); end if;
  end loop;
  if p_shop is null then update app_settings set data = data || jsonb_build_object('limits', d) where id = 1; else update shops set limits = d where id = p_shop and parent_id is null; end if;
  insert into web_log(shop_id, shop_name, who, what, note) values (p_shop, (select name from shops where id = p_shop), auth.uid(), 'Chegara o''zgardi', d::text);
end $$;
create or replace function public.shops_admin_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is null and is_admin() then insert into web_log(shop_id, shop_name, who, what, note) values (new.id, new.name, auth.uid(), 'Tarif o''zgardi',
    concat_ws(', ', case when new.plan <> old.plan then new.plan || '-versiya' end, case when new.paid_until <> old.paid_until then dmy(new.paid_until) || ' gacha' end, case when new.blocked <> old.blocked then case when new.blocked then 'bloklandi' else 'blokdan chiqdi' end end, case when new.device_limit <> old.device_limit then new.device_limit || ' qurilma' end)); end if;
  return null;
end $$;
drop trigger if exists shops_admin on public.shops;
create trigger shops_admin after update on public.shops for each row when (old.plan <> new.plan or old.paid_until <> new.paid_until or old.blocked <> new.blocked or old.device_limit <> new.device_limit) execute function public.shops_admin_log();

-- ============ Ruxsatlar ============
drop function public.tuzat(text, text, text);
do $grants$ declare f text;
begin
  foreach f in array array['job_can(text,text)','job_name(text,text)','can(uuid,text)','need(uuid,text)','branch_save(uuid,jsonb)','branch_add(uuid,jsonb,uuid)','branch_state(uuid,text,text)','branch_list(uuid)','net_board(uuid,timestamptz,timestamptz)','stock_net(uuid)','catalog_copy(uuid,uuid,jsonb)','price_net(uuid,uuid,numeric,numeric,uuid[])',
    'transfer_list(uuid)','transfer_save(uuid,uuid,uuid,jsonb,text,boolean)','transfer_road(uuid)','transfer_receive(uuid,jsonb,text,uuid)','transfer_cancel(uuid,text)','staff_list(uuid)','staff_save(uuid,text,uuid,text,jsonb,uuid[])','staff_off(uuid,uuid)','customer_list(uuid,boolean)','customer_card(uuid,uuid)','customer_find(uuid,text)','customer_archive(uuid,uuid,boolean)',
    'alerts(uuid)','backup_auto(uuid)','backup_list(uuid)','backup_get(uuid,date)','backup_check(uuid,jsonb)','sale_time(uuid,timestamptz)','product_list(uuid,boolean,uuid)','support_send(uuid,text)','support_mine(uuid)','admin_support(uuid,text)','admin_board()','admin_limits(uuid,jsonb)','web_branches(text)','v2_staff(uuid,timestamptz,timestamptz)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  grant execute on function public.web_branches(text) to anon;
  foreach f in array array['perm_guard()','guard_product()','root_of(uuid)','branch_limit(uuid)','staff_limit(uuid)','net_need(uuid)','twin(products,uuid)','batch_in(uuid,uuid,date,numeric)','batch_move()','transfer_json(transfers)','tel9(text)','shops_admin_log()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $grants$;

-- ############################################################
-- 6-QISM: v5-chat.sql (chatda o'chirish)
-- ############################################################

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

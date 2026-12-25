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
  for it in select product_id, qty, price from sale_items where sale_id = s.id and product_id is not null loop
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
    select s.id, 'sale' kind, s.created_at at, s.pay_debt delta, s.pay_debt amount, s.total, s.total - s.pay_debt paid, s.pay_method method, s.number, s.due_on, s.note,
      s.returned_at is not null canceled, (select full_name from members where shop_id = p_shop and user_id = s.seller_id) who,
      (select jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'qty', i.qty, 'price', i.price, 'total', i.total)) from sale_items i where i.sale_id = s.id) items
      from sales s where s.shop_id = p_shop and s.contact_id = p_contact and s.pay_debt > 0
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
create or replace function public.stock_out(p_shop uuid, p_rows jsonb, p_reason text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; p products%rowtype; q numeric; n int := 0; v numeric := 0; v_name text;
begin
  if not is_member(p_shop) then raise exception 'Ruxsat yo''q'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Sababini tanlang'; end if;
  if coalesce(jsonb_array_length(p_rows), 0) = 0 then raise exception 'Tovar tanlanmagan'; end if;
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
  return jsonb_build_object('items', n, 'total', round(v));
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
  foreach t in array array['products','contacts','sales','receipts','debt_payments','debt_adds','installments','expenses','shifts','cash_moves','stock_counts','stock_logs','activity'] loop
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

-- ============ Ruxsatlar ============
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
    'stock_out(uuid,jsonb,text,text)','day_report(uuid,timestamptz,timestamptz)','backup_shop(uuid)','set_my_name(text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  foreach f in array array['act(uuid,text,text,numeric)','dmy(date)','barcode_once()','act_products()','act_rows()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $grants$;

commit;

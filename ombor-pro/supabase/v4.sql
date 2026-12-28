-- Ombor Pro, 4-qism: filiallar, xodim ruxsatlari, bosqichli o'tkazma, partiya muddati, ogohlantirish, avto-zaxira.
-- Faqat qo'shadi: mavjud jadval va yozuvlar o'chirilmaydi. Qayta ishga tushirsa ham bo'ladi.
-- Har filial shops jadvalida alohida qator (parent_id). Bosh do'kon o'zi "Asosiy filial": eski yozuvlar ko'chirilmaydi.
begin;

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

commit;

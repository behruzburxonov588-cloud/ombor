-- Ombor Pro: 2-versiya hisobotlari (mijozlar, xodimlar, soatlar). Faqat o'qish.
-- HALI QO'LLANMAGAN. Supabase'ga faqat egasining ruxsati bilan qo'yiladi.
-- Eslatma: repodagi schema.sql eski. Productionda boshqa funksiyalar ham bor, shuning uchun
-- bu fayl faqat yangi funksiyalarni qo'shadi va boshqa narsaga tegmaydi.

-- Mijozlar: xaridlar soni, jami xarid, oxirgi xariddan beri kun, qarz
create or replace function public.v2_customers(p_shop uuid)
returns table(id uuid, name text, phone text, visits bigint, spent numeric, last_days int, since date, debt numeric)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.phone,
         count(s.id) as visits,
         coalesce(sum(s.total), 0) as spent,
         coalesce(((now() at time zone 'Asia/Tashkent')::date - (max(s.created_at) at time zone 'Asia/Tashkent')::date)::int, 999) as last_days,
         (c.created_at at time zone 'Asia/Tashkent')::date as since,
         c.balance as debt
  from contacts c
  left join sales s on s.contact_id = c.id and s.shop_id = c.shop_id and s.returned_at is null
  where c.shop_id = p_shop and c.kind = 'customer' and is_member(p_shop)
  group by c.id, c.name, c.phone, c.created_at, c.balance
  order by spent desc;
$$;

-- Xodimlar (faqat do'kon egasiga): davr ichida sotuv summasi, cheklar soni, sotilgan mahsulot soni
create or replace function public.v2_staff(p_shop uuid, p_from timestamptz, p_to timestamptz)
returns table(name text, role text, sales_total numeric, checks_count bigint, items_count numeric)
language sql stable security definer set search_path = public as $$
  select coalesce(m.full_name, case when m.role = 'owner' then 'Do''kon egasi' else 'Xodim' end) as name,
         case when m.role = 'owner' then 'Do''kon egasi' else 'Sotuvchi' end as role,
         coalesce((select sum(s.total) from sales s
                   where s.shop_id = p_shop and s.seller_id = m.user_id and s.returned_at is null
                     and s.created_at >= p_from and s.created_at < p_to), 0) as sales_total,
         (select count(*) from sales s
           where s.shop_id = p_shop and s.seller_id = m.user_id and s.returned_at is null
             and s.created_at >= p_from and s.created_at < p_to) as checks_count,
         coalesce((select sum(si.qty) from sale_items si
                   join sales s on s.id = si.sale_id
                   where s.shop_id = p_shop and s.seller_id = m.user_id and s.returned_at is null
                     and s.created_at >= p_from and s.created_at < p_to), 0) as items_count
  from members m
  where m.shop_id = p_shop and m.active and is_owner(p_shop)
  order by sales_total desc;
$$;

-- Soatlar: hafta kuni (0 = dushanba) va soat bo'yicha cheklar soni (Toshkent vaqti)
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

-- Faqat tizimga kirganlar chaqira oladi
revoke execute on function public.v2_customers(uuid), public.v2_staff(uuid, timestamptz, timestamptz), public.v2_heat(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.v2_customers(uuid), public.v2_staff(uuid, timestamptz, timestamptz), public.v2_heat(uuid, timestamptz, timestamptz) to authenticated;

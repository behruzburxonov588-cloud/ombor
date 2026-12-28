-- Ombor Pro, 3-QISM: qarz muddatlari va daftari, to'lovni bekor qilish, chiqim, faoliyat tarixi, kunlik hisobot, zaxira nusxa.
-- YANGI bazaga bu fayl KERAK EMAS: u yangi-baza.sql ning ichida bor.
-- Faqat v2.sql allaqachon qo'yilgan ISHLAB TURGAN bazaga, bir marta qo'yiladi. Mavjud ma'lumotlar o'chmaydi va o'zgarmaydi.
-- Oldin zaxira nusxa oling. Qayta qo'yilsa ham zarar qilmaydi.

begin;

do $guard$ begin
  if to_regclass('public.shifts') is null then raise exception 'TOXTADI: avval v2.sql ni qoying'; end if;
end $guard$;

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

commit;

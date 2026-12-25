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

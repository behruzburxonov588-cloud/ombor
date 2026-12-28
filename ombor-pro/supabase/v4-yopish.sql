-- Ombor Pro: kelish narxini yopish. FAQAT yangi sayt joylangandan KEYIN ishga tushiriladi (eski sayt ochiq qolsa, tovarlarni ko'rsata olmaydi).
-- Shundan keyin "kelish narxi" ruxsati yo'q xodim uni hech qanday yo'l bilan o'qiy olmaydi. Tovar ro'yxati product_list funksiyasidan olinadi.
begin;
do $c$ declare c text; t text; hide text[];
begin
  foreach t in array array['products','sale_items','sales'] loop
    hide := case t when 'products' then array['buy_price','attrs'] when 'sale_items' then array['buy_price'] else array['cost'] end;
    select string_agg(quote_ident(column_name), ',') into c from information_schema.columns where table_schema = 'public' and table_name = t and not column_name = any (hide);
    execute format('revoke select on public.%I from authenticated', t); execute format('grant select (%s) on public.%I to authenticated', c, t);
  end loop;
end $c$;
drop policy if exists "receipts_read" on public.receipts;
create policy "receipts_read" on public.receipts for select to authenticated using (can(shop_id, 'buy') or is_admin());
drop policy if exists "receipt_items_read" on public.receipt_items;
create policy "receipt_items_read" on public.receipt_items for select to authenticated using (exists (select 1 from receipts r where r.id = receipt_items.receipt_id and can(r.shop_id, 'buy')));
drop policy if exists "stock_logs_read" on public.stock_logs;
create policy "stock_logs_read" on public.stock_logs for select to authenticated using (is_member(shop_id) and (kind in ('sotuv','qaytdi') or can(shop_id, 'buy')));
commit;

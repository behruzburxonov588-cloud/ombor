import { createClient } from '@supabase/supabase-js'
import type { Api } from './api'
import { tashkentToday } from './plan'
import type { ActivityRow, DayRow, DebtCredit, LedgerRow, SaleItem, AiLog, CashMove, CountDoc, Membership, NetReport, PayInfo, Shift, ShiftStats, TgChat, Transfer, UsdSync, AiReply, AdminCode, AdminShop, ReceiptDoc, Contact, Device, Expense, HistoryRow, Member, Product, ProfitReport, ProductStat, Sale, Shop, ShopRequest, StockLog } from './types'
import { phoneDigits } from './format'

const emailOf = (phone: string) => phoneDigits(phone) + '@ombor.pro'
const num = (v: unknown) => Number(v ?? 0)

const toProduct = (r: Record<string, unknown>): Product => ({
  id: r.id as string,
  name: r.name as string,
  barcode: (r.barcode as string) ?? null,
  category: (r.category as string) ?? null,
  unit: r.unit as string,
  is_weighed: !!r.is_weighed,
  buy_price: num(r.buy_price),
  sell_price: num(r.sell_price),
  stock: num(r.stock),
  min_stock: num(r.min_stock),
  attrs: (r.attrs as Record<string, string>) ?? {},
  expires_on: (r.expires_on as string) ?? null,
  photo_url: (r.photo_url as string) ?? null,
  wholesale_price: num(r.wholesale_price),
  supplier_id: (r.supplier_id as string) ?? null,
  size: (r.size as string) ?? null,
  color: (r.color as string) ?? null,
})

const toShift = (r: Record<string, unknown>): Shift => {
  const st = (r.stats ?? {}) as Record<string, unknown>
  const stats = Object.fromEntries(['checks', 'cash', 'card', 'debt', 'off', 'back', 'back_n', 'out', 'debt_in', 'debt_out', 'put', 'took', 'expected'].map((k) => [k, num(st[k])])) as unknown as ShiftStats
  const n = (v: unknown) => (v == null ? null : num(v))
  return { id: r.id as string, opened_name: (r.opened_name as string) ?? null, opened_at: r.opened_at as string, start_cash: num(r.start_cash),
    closed_name: (r.closed_name as string) ?? null, closed_at: (r.closed_at as string) ?? null, counted: n(r.counted), expected: n(r.expected), note: (r.note as string) ?? null, stats }
}
const ACTIVE = 'ombor-dokon' // shu qurilmada tanlangan do'kon yoki filial

export function createSupabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })

  const must = <T,>(res: { data: T; error: { message: string } | null }): T => {
    if (res.error) throw new Error(res.error.message)
    return res.data
  }

  const userOf = (u: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | null) =>
    u ? { id: u.id, phone: '+' + (u.email ?? '').split('@')[0], name: String(u.user_metadata?.full_name ?? '') } : null

  const saleItems = (lines: { product: Product; qty: number; price: number; sum?: number }[]) =>
    lines.map((l) => ({ product_id: l.product.id, qty: l.qty, price: l.price, ...(l.sum == null ? {} : { sum: l.sum }) }))
  const myShops = async (): Promise<Membership[]> => {
    const { data: s } = await sb.auth.getSession()
    if (!s.session) return []
    const rows = must(await sb.from('members').select('role, created_at, shops(*)').eq('user_id', s.session.user.id).eq('active', true).order('created_at'))
    return ((rows ?? []) as unknown as { role: 'owner' | 'seller'; shops: Shop | null }[]).filter((r) => r.shops)
      .map((r) => ({ role: r.role, shop: { ...r.shops!, usd_rate: num(r.shops!.usd_rate), usd_markup: num(r.shops!.usd_markup), settings: r.shops!.settings ?? {} } }))
  }

  return {
    mode: 'supabase',

    async currentUser() {
      const { data } = await sb.auth.getSession()
      return userOf(data.session?.user ?? null)
    },
    async signIn(phone, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: emailOf(phone), password })
      if (error) throw error
      return userOf(data.user)!
    },
    async signUp(name, phone, password) {
      const { data, error } = await sb.auth.signUp({ email: emailOf(phone), password, options: { data: { full_name: name } } })
      if (error) throw error
      if (!data.session) throw new Error("Supabase'da Authentication › Sign In / Providers › Email bo'limida \"Confirm email\" ni o'chiring")
      return userOf(data.user)!
    },
    async signOut() { await sb.auth.signOut() },
    async updateMe(name) {
      must(await sb.rpc('set_my_name', { p_name: name }))
      const { error } = await sb.auth.updateUser({ data: { full_name: name } }); if (error) throw error
    },
    async changePassword(phone, old, next) {
      const a = await sb.auth.signInWithPassword({ email: emailOf(phone), password: old }); if (a.error) throw a.error
      const { error } = await sb.auth.updateUser({ password: next }); if (error) throw error
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },

    async myMembership() {
      const l = await myShops()
      const id = localStorage.getItem(ACTIVE)
      return l.find((m) => m.shop.id === id) ?? l.find((m) => !m.shop.parent_id) ?? l[0] ?? null
    },
    myShops,
    useShop(shopId) { localStorage.setItem(ACTIVE, shopId) },
    async createShop(name, type, code, ownerName, phone) {
      must(await sb.rpc('create_shop', { p_name: name, p_type: type, p_code: code, p_owner_name: ownerName, p_phone: phone }))
    },
    async updateShop(shopId, patch) { must(await sb.from('shops').update(patch).eq('id', shopId)) },
    async saveSettings(shopId, patch) {
      // Boshqa qurilmada saqlangan sozlama yo'qolmasligi uchun avval oxirgisini o'qiymiz
      const cur = must(await sb.from('shops').select('settings').eq('id', shopId).single()) as { settings: Record<string, unknown> | null }
      must(await sb.from('shops').update({ settings: { ...(cur.settings ?? {}), ...patch } }).eq('id', shopId))
    },
    async aiUsedToday(shopId) {
      const day = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)
      const { data } = await sb.from('ai_usage').select('used').eq('shop_id', shopId).eq('day', day).maybeSingle()
      return Number(data?.used ?? 0)
    },
    async aiChat(shopId, messages, media) {
      const { data, error } = await sb.functions.invoke('ai-chat', { body: { shop_id: shopId, messages, media: media ?? undefined } })
      if (error) {
        let m = "AI bilan aloqa bo'lmadi. Qayta urinib ko'ring"
        try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) m = j.error } catch { /* */ }
        throw new Error(m)
      }
      return data as AiReply
    },
    async syncUsd(shopId) {
      // Avtomatik kurs bazada yoqilmagan bo'lsa, har safar so'ramaslik uchun 1 soat eslab qolinadi
      const k = 'ombor-usd-off'
      if (Number(localStorage.getItem(k) || 0) > Date.now()) throw new Error('Avtomatik kurs yoqilmagan')
      let r = await sb.rpc('sync_usd_rate', { p_shop: shopId })
      // Bugungi kurs bazada yo'q bo'lsa, Markaziy bankdan olib kelinadi (soatiga ko'pi bilan bir marta)
      if (!r.error && !(r.data as UsdSync | null)?.fresh && Number(localStorage.getItem('ombor-usd-try') || 0) < Date.now()) {
        try { localStorage.setItem('ombor-usd-try', String(Date.now() + 3600000)) } catch { /* */ }
        const f = await sb.functions.invoke('usd-rate', { body: {} })
        if (!f.error) r = await sb.rpc('sync_usd_rate', { p_shop: shopId })
      }
      if (r.error && (r.status === 404 || /not find|does not exist/i.test(r.error.message))) { try { localStorage.setItem(k, String(Date.now() + 3600000)) } catch { /* */ } }
      return must(r) as UsdSync
    },
    async setUsdMode(shopId, auto, markup) { return must(await sb.rpc('set_usd_mode', { p_shop: shopId, p_auto: auto, p_markup: markup })) as UsdSync },
    async setUsdRate(shopId, rate) { return Number(must(await sb.rpc('set_usd_rate', { p_shop: shopId, p_rate: rate }))) || 0 },
    async registerDevice(shopId, k, name) {
      return must(await sb.rpc('register_device', { p_shop: shopId, p_key: k, p_name: name })) as 'ok' | 'limit'
    },
    async devices(shopId) {
      return must(await sb.from('devices').select('*').eq('shop_id', shopId).order('created_at')) as Device[]
    },
    async removeDevice(id) { must(await sb.from('devices').delete().eq('id', id)) },
    async members(shopId) {
      return must(await sb.from('members').select('user_id, role, full_name, phone, active').eq('shop_id', shopId).order('created_at')) as Member[]
    },
    async addSeller(shopId, phone) { return must(await sb.rpc('add_seller', { p_shop: shopId, p_phone: phone })) as string },
    async setMemberActive(shopId, userId, active) {
      must(await sb.from('members').update({ active }).eq('shop_id', shopId).eq('user_id', userId))
    },

    async products(shopId) {
      const rows = must(await sb.from('products').select('*').eq('shop_id', shopId).eq('archived', false).order('name'))
      return (rows ?? []).map(toProduct)
    },
    async saveProduct(shopId, p) {
      const row = { ...p, shop_id: shopId, ...(p.unit ? { is_weighed: p.unit === 'kg' } : {}) }
      const res = p.id
        ? await sb.from('products').update(row).eq('id', p.id).select().single()
        : await sb.from('products').insert({ ...row, name: p.name ?? '' }).select().single()
      return toProduct(must(res) as Record<string, unknown>)
    },
    async archiveProduct(_shopId, id) { must(await sb.from('products').update({ archived: true }).eq('id', id)) },
    async uploadPhoto(shopId, file) {
      const path = `${shopId}/${crypto.randomUUID()}.jpg`
      must(await sb.storage.from('product-photos').upload(path, file, { contentType: 'image/jpeg' }))
      return sb.storage.from('product-photos').getPublicUrl(path).data.publicUrl
    },
    async receive(shopId, rows, supplierId, paid) {
      must(await sb.rpc('receive_goods', { p_shop: shopId, p_rows: rows, p_supplier: supplierId, p_paid: paid }))
    },

    async sell(shopId, lines, method, contactId, given, extra) {
      const r = must(await sb.rpc('create_sale', { p_shop: shopId, p_items: saleItems(lines), p_method: method, p_contact: contactId, p_given: given,
        p_pay: method === 'mix' ? extra?.pays ?? null : null, p_bonus: extra?.bonus ?? 0,
        p_due: extra?.due || null, p_note: extra?.note || null, p_id: extra?.id ?? null })) as Record<string, unknown>
      return { id: r.id as string, number: r.number as number, total: num(r.total), earned: num(r.earned), balance: r.balance == null ? null : num(r.balance) }
    },
    async sales(shopId, day) {
      const from = new Date(day + 'T00:00:00'), to = new Date(from.getTime() + 86400000)
      const [names, res] = await Promise.all([sb.from('members').select('user_id, full_name').eq('shop_id', shopId), sb.from('sales')
        .select('id, number, pay_method, total, given, created_at, returned_at, seller_id, pay_cash, pay_card, pay_debt, discount, bonus_used, bonus_earned, due_on, note, contact_id, contacts(name), sale_items(name, unit, qty, price, total)')
        .eq('shop_id', shopId).gte('created_at', from.toISOString()).lt('created_at', to.toISOString())
        .order('created_at', { ascending: false })])
      const who = new Map((names.data ?? []).map((m) => [m.user_id as string, m.full_name as string | null]))
      return ((must(res) ?? []) as Record<string, unknown>[]).map((r) => ({
        id: r.id as string, number: r.number as number, pay_method: r.pay_method as Sale['pay_method'],
        total: num(r.total), given: r.given == null ? null : num(r.given), created_at: r.created_at as string,
        contact_name: (r.contacts as { name: string } | null)?.name ?? null, seller_name: who.get(r.seller_id as string) ?? null, returned_at: (r.returned_at as string) ?? null,
        pays: { cash: num(r.pay_cash), card: num(r.pay_card), debt: num(r.pay_debt) }, discount: num(r.discount), bonus_used: num(r.bonus_used), bonus_earned: num(r.bonus_earned),
        due_on: (r.due_on as string) ?? null, note: (r.note as string) ?? null, contact_id: (r.contact_id as string) ?? null,
        items: ((r.sale_items as Record<string, unknown>[]) ?? []).map((i) => ({ name: i.name as string, unit: i.unit as string, qty: num(i.qty), price: num(i.price), total: num(i.total) })),
      }))
    },
    async todayStats(shopId) {
      const from = new Date(); from.setHours(0, 0, 0, 0)
      const rows = must(await sb.from('sales').select('total').eq('shop_id', shopId).is('returned_at', null).gte('created_at', from.toISOString()))
      return { total: (rows ?? []).reduce((a: number, r: { total: unknown }) => a + num(r.total), 0), count: rows?.length ?? 0 }
    },

    async returnSale(saleId) { const r = must(await sb.rpc('return_sale', { p_sale: saleId })) as Record<string, unknown> | null; return { refund: num(r?.refund) } },
    async receiptsList(shopId) {
      const rows = must(await sb.from('receipts').select('id, created_at, total, paid, canceled_at, contacts(name), receipt_items(id, product_id, qty, buy_price, products(name, unit))')
        .eq('shop_id', shopId).order('created_at', { ascending: false }).limit(100))
      return (rows ?? []).map((r: Record<string, unknown>) => ({
        id: r.id as string, created_at: r.created_at as string, total: num(r.total), paid: num(r.paid), canceled_at: (r.canceled_at as string) ?? null,
        supplier_name: (r.contacts as { name: string } | null)?.name ?? null,
        items: ((r.receipt_items as Record<string, unknown>[]) ?? []).map((i) => {
          const pr = i.products as { name: string; unit: string } | null
          return { id: i.id as string, product_id: i.product_id as string, name: pr?.name ?? '—', unit: pr?.unit ?? 'dona', qty: num(i.qty), buy_price: num(i.buy_price) }
        }),
      })) as ReceiptDoc[]
    },
    async receiptUpdateItem(itemId, q, buy) { must(await sb.rpc('receipt_update_item', { p_item: itemId, p_qty: q, p_buy: buy })) },
    async receiptCancel(rid) { must(await sb.rpc('receipt_cancel', { p_receipt: rid })) },

    async productHistory(shopId, productId) {
      const rows = must(await sb.from('stock_logs').select('id, kind, delta, stock_after, price, note, created_at')
        .eq('shop_id', shopId).eq('product_id', productId).order('created_at', { ascending: false }).limit(200))
      return (rows ?? []).map((r: Record<string, unknown>) => ({
        id: String(r.id), kind: r.kind as StockLog['kind'], delta: num(r.delta), stock_after: num(r.stock_after),
        price: r.price == null ? null : num(r.price), note: (r.note as string) ?? null, created_at: r.created_at as string,
      }))
    },
    async productStats(shopId, days) {
      const rows = (must(await sb.rpc('product_stats', { p_shop: shopId, p_days: days })) ?? []) as Record<string, unknown>[]
      return rows.map((r) => ({ ...(r as unknown as ProductStat), stock: num(r.stock), min_stock: num(r.min_stock), sell_price: num(r.sell_price), buy_price: r.buy_price == null ? null : num(r.buy_price),
        sold: num(r.sold), revenue: num(r.revenue), profit: r.profit == null ? null : num(r.profit) }))
    },
    async profitReport(shopId, from, to) {
      const r = must(await sb.rpc('profit_report', { p_shop: shopId, p_from: from.toISOString(), p_to: to.toISOString() })) as Record<string, unknown>
      return {
        revenue: num(r.revenue), cost: num(r.cost), profit: num(r.profit), expenses: num(r.expenses), net: num(r.net), count: num(r.count),
        items: ((r.items as Record<string, unknown>[]) ?? []).map((i) => ({ name: i.name as string, unit: i.unit as string, qty: num(i.qty), revenue: num(i.revenue), cost: num(i.cost), profit: num(i.profit) })),
      } as ProfitReport
    },
    async expenses(shopId, from, to) {
      const rows = must(await sb.from('expenses').select('id, amount, category, note, created_at, from_cash').eq('shop_id', shopId)
        .gte('created_at', from.toISOString()).lt('created_at', to.toISOString()).order('created_at', { ascending: false }))
      return (rows ?? []).map((r: Record<string, unknown>) => ({ id: r.id as string, amount: num(r.amount), category: r.category as string, note: (r.note as string) ?? null, created_at: r.created_at as string, from_cash: !!r.from_cash })) as Expense[]
    },
    async addExpense(shopId, amount, category, note, fromCash) {
      must(await sb.from('expenses').insert({ shop_id: shopId, amount, category, note, from_cash: fromCash }))
    },
    async deleteExpense(shopId, eid) {
      must(await sb.from('expenses').delete().eq('shop_id', shopId).eq('id', eid))
    },

    async shiftCurrent(shopId) { const r = must(await sb.rpc('shift_current', { p_shop: shopId })) as Record<string, unknown> | null; return r ? toShift(r) : null },
    async shiftOpen(shopId, start) { must(await sb.rpc('shift_open', { p_shop: shopId, p_start: start })) },
    async shiftMove(shopId, amount, note) { must(await sb.rpc('shift_move', { p_shop: shopId, p_amount: amount, p_note: note })) },
    async shiftMoves(shiftId) {
      const rows = must(await sb.from('cash_moves').select('id, amount, note, created_at').eq('shift_id', shiftId).order('created_at', { ascending: false }))
      return ((rows ?? []) as CashMove[]).map((r) => ({ ...r, amount: num(r.amount) }))
    },
    async shiftClose(shopId, counted, note) {
      const id = must(await sb.rpc('shift_close', { p_shop: shopId, p_counted: counted, p_note: note })) as string
      return toShift(must(await sb.from('shifts').select('*').eq('id', id).single()) as Record<string, unknown>)
    },
    async shiftList(shopId) {
      const rows = must(await sb.from('shifts').select('*').eq('shop_id', shopId).not('closed_at', 'is', null).order('opened_at', { ascending: false }).limit(30))
      return ((rows ?? []) as Record<string, unknown>[]).map(toShift)
    },

    async applyCount(shopId, rows) {
      const r = must(await sb.rpc('apply_count', { p_shop: shopId, p_rows: rows })) as Record<string, unknown>
      return { items: num(r.items), minus: num(r.minus), plus: num(r.plus) }
    },
    async countList(shopId) {
      const rows = must(await sb.from('stock_counts').select('id, who, items, minus, plus, created_at').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(20))
      return ((rows ?? []) as CountDoc[]).map((r) => ({ ...r, minus: num(r.minus), plus: num(r.plus) }))
    },
    async importProducts(shopId, rows, mode) {
      const r = must(await sb.rpc('import_products', { p_shop: shopId, p_rows: rows, p_mode: mode })) as Record<string, unknown>
      return { added: num(r.added), updated: num(r.updated) }
    },

    async contacts(shopId, kind) {
      const rows = must(await sb.from('contacts').select('*').eq('shop_id', shopId).eq('kind', kind).order('balance', { ascending: false }))
      return (rows ?? []).map((r: Record<string, unknown>) => ({ ...(r as unknown as Contact), balance: num(r.balance), bonus: num(r.bonus) }))
    },
    async saveContact(shopId, c) {
      const row: Record<string, unknown> = { shop_id: shopId, kind: c.kind, name: c.name, phone: c.phone }
      for (const k of ['address', 'note', 'photo_url'] as const) if (c[k] !== undefined) row[k] = c[k]
      const res = c.id ? await sb.from('contacts').update(row).eq('id', c.id).select().single() : await sb.from('contacts').insert(row).select().single()
      const r = must(res) as Record<string, unknown>
      return { ...(r as unknown as Contact), balance: num(r.balance) }
    },
    async payDebt(shopId, contactId, amount, method, note, id) {
      const r = must(await sb.rpc('pay_debt', { p_shop: shopId, p_contact: contactId, p_amount: amount, p_method: method, p_note: note || null, p_id: id ?? null })) as Record<string, unknown>
      return { id: r.id as string, before: r.before == null ? num(r.after) + amount : num(r.before), after: num(r.after) }
    },
    async cancelPayment(_shopId, paymentId, reason) { must(await sb.rpc('payment_cancel', { p_payment: paymentId, p_note: reason })) },
    async addDebt(shopId, contactId, amount, due, note, id) {
      const r = must(await sb.rpc('add_debt', { p_shop: shopId, p_contact: contactId, p_amount: amount, p_due: due || null, p_note: note || null, p_id: id ?? null })) as Record<string, unknown>
      return { id: r.id as string, before: r.before == null ? num(r.after) - amount : num(r.before), after: num(r.after) }
    },
    async setDue(shopId, creditId, due) { must(await sb.rpc('set_due', { p_shop: shopId, p_id: creditId, p_due: due || null })) },
    async debtBook(shopId, kind) {
      const r = must(await sb.rpc('debt_book', { p_shop: shopId, p_kind: kind })) as { credits: DebtCredit[]; last: { contact_id: string; at: string; amount: number }[]; paid_today: number }
      return { credits: r.credits.map((c) => ({ ...c, amount: num(c.amount) })), last: r.last.map((c) => ({ ...c, amount: num(c.amount) })), paid_today: num(r.paid_today) }
    },
    async debtLedger(shopId, contactId) {
      const rows = (must(await sb.rpc('debt_ledger', { p_shop: shopId, p_contact: contactId })) ?? []) as LedgerRow[]
      const n = (v: number | null) => (v == null ? null : num(v))
      return rows.map((r) => ({ ...r, delta: num(r.delta), amount: num(r.amount), total: n(r.total), paid: n(r.paid), items: r.items?.map((i: SaleItem) => ({ ...i, qty: num(i.qty), price: num(i.price), total: num(i.total) })) ?? null }))
    },
    async stockOut(shopId, rows, reason, note) {
      const r = must(await sb.rpc('stock_out', { p_shop: shopId, p_rows: rows, p_reason: reason, p_note: note })) as Record<string, unknown>
      return { items: num(r.items), total: num(r.total) }
    },
    async stockOuts(shopId) {
      const rows = must(await sb.from('stock_logs').select('id, product_id, delta, price, note, created_at, products(name, size, unit)').eq('shop_id', shopId).eq('kind', 'chiqim').order('created_at', { ascending: false }).limit(200))
      return ((rows ?? []) as unknown as Record<string, unknown>[]).map((r) => {
        const p = r.products as { name: string; size: string | null; unit: string } | null
        return { id: String(r.id), product_id: r.product_id as string, name: p ? p.name + (p.size ? ' ' + p.size : '') : '—', unit: p?.unit ?? 'dona', qty: -num(r.delta), price: r.price == null ? null : num(r.price), note: (r.note as string) ?? null, created_at: r.created_at as string }
      })
    },
    async dayReport(shopId, from, to) {
      const rows = (must(await sb.rpc('day_report', { p_shop: shopId, p_from: from.toISOString(), p_to: to.toISOString() })) ?? []) as DayRow[]
      const n = (v: number | null) => (v == null ? null : num(v))
      return rows.map((r) => ({ day: r.day, revenue: num(r.revenue), profit: n(r.profit), checks: num(r.checks), cash: num(r.cash), card: num(r.card), debt: num(r.debt), off: num(r.off), debt_in: num(r.debt_in), debt_out: num(r.debt_out), expenses: n(r.expenses), loss: n(r.loss) }))
    },
    async activity(shopId, before) {
      let q = sb.from('activity').select('id, who, kind, text, amount, created_at').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(100)
      if (before) q = q.lt('created_at', before)
      return ((must(await q) ?? []) as unknown as ActivityRow[]).map((r) => ({ ...r, id: String(r.id), amount: r.amount == null ? null : num(r.amount) }))
    },
    async backup(shopId) { return must(await sb.rpc('backup_shop', { p_shop: shopId })) as Record<string, unknown> },
    async sellInstallment(shopId, lines, contactId, down, downMethod, months, first, id) {
      const r = must(await sb.rpc('sell_installment', { p_shop: shopId, p_items: saleItems(lines), p_contact: contactId, p_down: down, p_down_method: downMethod, p_months: months, p_first: first, p_id: id ?? null })) as Record<string, unknown>
      return { id: r.id as string, number: r.number as number, total: num(r.total), monthly: num(r.monthly), rest: num(r.rest) }
    },
    async installments(shopId, contactId) {
      let q = sb.from('installments').select('*, contacts(name), sales(number)').eq('shop_id', shopId).order('created_at', { ascending: false })
      if (contactId) q = q.eq('contact_id', contactId); else q = q.is('closed_at', null)
      const rows = must(await q.limit(500))
      return (rows ?? []).map((r: Record<string, unknown>) => ({
        id: r.id as string, contact_id: r.contact_id as string, contact_name: (r.contacts as { name: string } | null)?.name ?? null,
        sale_id: (r.sale_id as string) ?? null, sale_number: (r.sales as { number: number } | null)?.number ?? null,
        total: num(r.total), down: num(r.down), months: r.months as number, monthly: num(r.monthly), start_date: r.start_date as string,
        paid: num(r.paid), created_at: r.created_at as string, closed_at: (r.closed_at as string) ?? null,
      }))
    },
    async history(shopId, contact) {
      const out: HistoryRow[] = []
      const pays = must(await sb.from('debt_payments').select('amount, method, created_at').eq('shop_id', shopId).eq('contact_id', contact.id).order('created_at', { ascending: false }).limit(30))
      for (const p of pays ?? []) out.push({ at: p.created_at, text: "To'lov, " + (p.method === 'card' ? 'karta' : 'naqd'), amount: -num(p.amount) })
      if (contact.kind === 'customer') {
        const s = must(await sb.from('sales').select('number, pay_debt, created_at, returned_at').eq('shop_id', shopId).eq('contact_id', contact.id).gt('pay_debt', 0).order('created_at', { ascending: false }).limit(30))
        for (const r of s ?? []) out.push({ at: r.created_at, text: `Qarzga xarid, chek #${r.number}${r.returned_at ? ' (qaytarilgan)' : ''}`, amount: r.returned_at ? 0 : num(r.pay_debt) })
      } else {
        const s = must(await sb.from('receipts').select('total, paid, created_at').eq('shop_id', shopId).eq('supplier_id', contact.id).order('created_at', { ascending: false }).limit(30))
        for (const r of s ?? []) out.push({ at: r.created_at, text: 'Tovar keldi', amount: num(r.total) - num(r.paid) })
      }
      return out.sort((a, b) => b.at.localeCompare(a.at))
    },

    async v2Customers(shopId) {
      const rows = must(await sb.rpc('v2_customers', { p_shop: shopId })) as Record<string, unknown>[] | null
      return (rows ?? []).map((r) => ({ id: String(r.id), name: String(r.name), phone: (r.phone as string | null) ?? null, visits: num(r.visits), spent: num(r.spent), last: num(r.last_days), since: String(r.since), debt: num(r.debt), bonus: num(r.bonus) }))
    },
    async v2Staff(shopId, from, to) {
      const rows = must(await sb.rpc('v2_staff', { p_shop: shopId, p_from: from.toISOString(), p_to: to.toISOString() })) as Record<string, unknown>[] | null
      return (rows ?? []).map((r) => ({ name: String(r.name), role: String(r.role), sales: num(r.sales_total), checks: num(r.checks_count), items: num(r.items_count), off: num(r.off_total), back: num(r.back_count) }))
    },
    async v2Heat(shopId, from, to) {
      const rows = must(await sb.rpc('v2_heat', { p_shop: shopId, p_from: from.toISOString(), p_to: to.toISOString() })) as Record<string, unknown>[] | null
      return (rows ?? []).map((r) => ({ dow: num(r.dow), hour: num(r.hr), count: num(r.cnt) }))
    },

    async payInfo() { return must(await sb.rpc('pay_info')) as PayInfo },
    async requestPay(shopId, plan, months, photo) {
      const path = `${shopId}/${crypto.randomUUID()}.jpg`
      must(await sb.storage.from('pay-checks').upload(path, photo, { contentType: 'image/jpeg' }))
      must(await sb.rpc('request_pay', { p_shop: shopId, p_plan: plan, p_months: months, p_photo: path }))
    },
    async payPhoto(path) { return must(await sb.storage.from('pay-checks').createSignedUrl(path, 600))!.signedUrl },
    async tgChats(shopId) { return (must(await sb.from('tg_chats').select('chat_id, name, created_at').eq('shop_id', shopId).order('created_at')) ?? []) as TgChat[] },
    async tgNewCode(shopId) { return must(await sb.rpc('tg_new_code', { p_shop: shopId })) as string },
    async tgRemove(shopId, chatId) { must(await sb.from('tg_chats').delete().eq('shop_id', shopId).eq('chat_id', chatId)) },
    async tgTest(shopId) { return num(must(await sb.rpc('tg_test', { p_shop: shopId }))) },
    async aiLog(shopId, what, who) { must(await sb.from('ai_logs').insert({ shop_id: shopId, what: what.slice(0, 300), who })) },
    async aiLogs(shopId) {
      const rows = must(await sb.from('ai_logs').select('id, what, who, created_at').eq('shop_id', shopId).gte('created_at', new Date(Date.parse(tashkentToday()) - 5 * 3600000).toISOString()).order('created_at', { ascending: false }).limit(50))
      return (rows ?? []) as AiLog[]
    },
    async createBranch(shopId, name, address) { return must(await sb.rpc('create_branch', { p_shop: shopId, p_name: name, p_address: address })) as string },
    async transfer(from, to, items) { must(await sb.rpc('transfer_goods', { p_from: from, p_to: to, p_items: items })) },
    async transfers(shopId) {
      const rows = must(await sb.from('transfers').select('*').or(`from_shop.eq.${shopId},to_shop.eq.${shopId}`).order('created_at', { ascending: false }).limit(50))
      return ((rows ?? []) as Transfer[]).map((r) => ({ ...r, total: num(r.total) }))
    },
    async networkReport(shopId, from, to) { return must(await sb.rpc('network_report', { p_shop: shopId, p_from: from.toISOString(), p_to: to.toISOString() })) as NetReport },

    async adminSetSettings(p) { must(await sb.rpc('admin_set_settings', { p_data: p })) },
    async isAdmin() {
      const { data: s } = await sb.auth.getSession()
      if (!s.session) return false
      const { data } = await sb.from('admins').select('user_id').eq('user_id', s.session.user.id).maybeSingle()
      return !!data
    },
    async adminShops() {
      const rows = must(await sb.rpc('admin_overview')) as Record<string, unknown>[]
      return (rows ?? []).map((r) => ({ ...(r as unknown as AdminShop), today_total: num(r.today_total), month_total: num(r.month_total), today_count: num(r.today_count), device_count: num(r.device_count) }))
    },
    async adminSetAi(shopId, until) { must(await sb.rpc('admin_set_ai', { p_shop: shopId, p_until: until })) },
    async adminUpdateShop(shopId, p) {
      must(await sb.rpc('admin_update_shop', { p_shop: shopId, p_plan: p.plan ?? null, p_device_limit: p.device_limit ?? null, p_paid_until: p.paid_until ?? null, p_note: p.note ?? null }))
    },
    async adminCodes() { return (must(await sb.rpc('admin_codes')) ?? []) as AdminCode[] },
    async adminDeleteCode(code) { must(await sb.rpc('admin_delete_code', { p_code: code })) },
    async requestMore(shopId, kind, amount, note) {
      must(await sb.rpc('request_more', { p_shop: shopId, p_kind: kind, p_amount: amount, p_note: note }))
    },
    async myRequests(shopId) {
      return must(await sb.from('shop_requests').select('*').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(10)) as ShopRequest[]
    },
    async adminRequests() {
      const rows = must(await sb.from('shop_requests').select('*, shops(name, members(phone, role))').order('created_at', { ascending: false }).limit(100))
      return (rows ?? []).map((r: Record<string, unknown>) => {
        const sh = r.shops as { name: string; members: { phone: string; role: string }[] } | null
        return { ...(r as unknown as ShopRequest), shop_name: sh?.name ?? '', owner_phone: sh?.members?.find((m) => m.role === 'owner')?.phone ?? null }
      })
    },
    async adminDecide(rid, ok, reason) { must(await sb.rpc('admin_decide', { p_req: rid, p_ok: ok, p_reason: reason ?? null })) },
    async adminMakeCode(months) { return must(await sb.rpc('make_code', { p_months: months })) as string },
    async adminExtend(shopId, months) { must(await sb.rpc('admin_extend', { p_shop: shopId, p_months: months })) },
    async adminBlock(shopId, blocked) { must(await sb.rpc('admin_block', { p_shop: shopId, p_blocked: blocked })) },
    async adminAddDeviceSlot(shopId, count) { must(await sb.rpc('admin_add_device_slot', { p_shop: shopId, p_count: count })) },
  }
}

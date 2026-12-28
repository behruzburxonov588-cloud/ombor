// Namuna rejimi: Supabase ulanmaguncha ilova shu brauzerning xotirasida ishlaydi.
import type { Api, SellExtra } from './api'
import type { ActivityRow, DayRow, DebtCredit, LedgerRow, Contact, Installment, Device, Expense, Member, Membership, Product, Sale, SaleItem, Shop, StockLog, ShopRequest, User, HeatCell, StaffStat,
  AdminCode, AiLog, CartLine, CashMove, CountDoc, PayInfo, PayMethod, ReturnDone, SaleReturn, Shift, ShiftStats, Transfer } from './types'
import { money, phoneDigits, qty as fmtQty } from './format'
import { lineSum, r3 } from './cart'
import { checkProduct, checkReceive } from './check'
import { bonusPct } from './bonus'
import { paysOf, planSum } from './pay'
import { tashkentToday } from './plan'
import { CUSTOMERS } from '../v2/demo'
import { createLocalWeb, type Core, type WebDb } from '../shop/web-local'
import { batchPut, batchTake, localNet, type Batch, type NetCore, type NetDb } from '../net/local'
import { jobName } from '../net/types'

type LItem = SaleItem & { product_id?: string; buy?: number }
interface LPay { id: string; shop_id: string; contact_id: string; amount: number; method: string; at: string; shift_id?: string | null; kind: 'pay' | 'refund' | 'cancel'; note?: string | null; who?: string | null; canceled_at?: string | null }
interface LAdd { id: string; shop_id: string; contact_id: string; amount: number; due_on: string | null; note: string | null; who: string | null; at: string }
type LSale = Omit<Sale, 'items'> & { shop_id: string; contact_id: string | null; items: LItem[]; shift_id?: string | null; return_shift_id?: string | null; returns?: (SaleReturn & { shift_id?: string | null })[] }
type LProd = Product & { shop_id: string; archived?: boolean }
interface Db {
  installments?: (Installment & { shop_id: string })[]
  users: (User & { password: string })[]
  session: string | null
  shops: Shop[]
  members: (Member & { shop_id: string })[]
  products: LProd[]
  contacts: (Contact & { shop_id: string })[]
  sales: LSale[]
  payments: LPay[]
  adds?: LAdd[]
  acts?: (ActivityRow & { shop_id: string })[]
  receipts: { id?: string; who?: string | null; canceled_at?: string | null; shop_id: string; supplier_id: string | null; total: number; paid: number; at: string; items?: { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }[] }[]
  devices: (Device & { shop_id: string })[]
  logs?: (StockLog & { shop_id: string; product_id: string })[]
  expenses?: (Expense & { shop_id: string; shift_id?: string | null })[]
  costs?: Record<string, number>
  requests?: ShopRequest[]
  shifts?: (Omit<Shift, 'stats'> & { shop_id: string; stats?: ShiftStats })[]
  moves?: (CashMove & { shift_id: string })[]
  counts?: (CountDoc & { shop_id: string })[]
  transfers?: Transfer[]
  aiLogs?: (AiLog & { shop_id: string })[]
  codes?: AdminCode[]
  pay?: PayInfo
  web?: WebDb
  net?: NetDb
  batches?: Batch[]
  nextNo: Record<string, number>
}

const KEY = 'ombor-pro-demo'
const ACTIVE = 'ombor-dokon'
const id = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const tk = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10) // Toshkent kuni
const plusMonths = (from: string | null | undefined, n: number) => {
  const d = new Date((from && from > tashkentToday() ? from : tashkentToday()) + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10)
}

function seed(): Db {
  return { users: [], session: null, shops: [], members: [], products: [], contacts: [], sales: [], payments: [], receipts: [], devices: [], nextNo: {} }
}

function demoProducts(shopId: string, type: string): (Product & { shop_id: string })[] {
  const P = (name: string, unit: string, buy: number, sell: number, stock: number, extra: Partial<Product> = {}) => ({
    id: id(), shop_id: shopId, name, barcode: null, category: null, unit, is_weighed: unit === 'kg',
    buy_price: buy, sell_price: sell, stock, min_stock: unit === 'kg' ? 10 : 3, photo_url: null, size: null, color: null, attrs: {}, expires_on: null, ...extra,
  })
  // Namuna tovarlar do'kon turiga mos
  if (type === 'tel') return [
    P('Samsung Galaxy A15', 'dona', 1650000, 1890000, 4, { size: '4/128', color: 'qora', category: 'telefon', attrs: { kafolat: '12', holat: 'Yangi', usd_buy: '128', usd_sell: '148' } }),
    P('Samsung Galaxy A15', 'dona', 1900000, 2190000, 2, { size: '6/128', color: 'qora', category: 'telefon', attrs: { kafolat: '12', holat: 'Yangi', usd_buy: '148', usd_sell: '169' } }),
    P('Redmi Note 13', 'dona', 2300000, 2650000, 3, { size: '8/256', color: "ko'k", category: 'telefon', attrs: { kafolat: '12', holat: 'Yangi', usd_buy: '179', usd_sell: '205' } }),
    P('iPhone 13', 'dona', 6200000, 6900000, 1, { size: '128 GB', color: 'oq', category: 'telefon', attrs: { kafolat: '6', holat: 'B/u', imei: '356789104512378', usd_buy: '480', usd_sell: '535' } }),
    P('Zaryadlovchi 25W Type-C', 'dona', 65000, 120000, 18, { category: 'aks', barcode: '4780098700011', attrs: { kafolat: '3' } }),
    P('Kabel Type-C 1 m', 'dona', 15000, 35000, 40, { category: 'aks', barcode: '4780098700028' }),
    P('AirPods Pro 2 (kopiya)', 'dona', 180000, 290000, 7, { category: 'quloq' }),
    P("iPhone 13 g'ilofi", 'dona', 20000, 50000, 2, { category: 'chexol' }),
    P('Himoya oynasi 9D', 'dona', 8000, 30000, 55, { category: 'chexol' }),
  ]
  if (type === 'oziq') return [
    P('Guruch Lazer', 'kg', 14000, 17500, 250, { category: 'bakaleya' }),
    P('Kartoshka', 'kg', 3500, 5000, 300, { category: 'meva' }),
    P('Pomidor', 'kg', 10000, 14000, 64, { category: 'meva' }),
    P('Shakar', 'kg', 11000, 13500, 500, { category: 'bakaleya' }),
    P("Kungaboqar yog'i 1 l", 'dona', 19000, 23000, 60, { barcode: '4780098765432', category: 'bakaleya' }),
    P('Qatiq 1 l', 'dona', 9000, 12000, 20, { category: 'sut', expires_on: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10) }),
    P('Coca-Cola 1,5 l', 'dona', 10500, 14000, 48, { barcode: '4870001234567', category: 'ichimlik', expires_on: new Date(Date.now() + 200 * 86400000).toISOString().slice(0, 10) }),
  ]
  return [
    P("Erkaklar ko'ylagi Oxford", 'dona', 165000, 289000, 2, { size: 'L', color: 'oq', barcode: '4780012345671', category: 'erkak' }),
    P('Paxta futbolka', 'dona', 45000, 89000, 42, { size: 'M', color: 'qora', barcode: '4780012345695', category: 'erkak' }),
    P('Klassik shim', 'dona', 170000, 310000, 11, { size: '50', category: 'erkak' }),
    P("Ayollar ko'ylagi", 'dona', 120000, 230000, 6, { size: 'S', color: 'qizil', category: 'ayol' }),
    P('Krossovka', 'juft', 250000, 420000, 5, { size: '42', color: 'oq', category: 'poyabzal' }),
    P('Charm kamar', 'dona', 40000, 85000, 9, { category: 'aks' }),
  ]
}

// Namuna savdolar: Mijozlar va Xodimlar sahifalari bo'sh ko'rinmasligi uchun so'nggi 60 kunga yoyilgan
function demoHistory(db: Db, shopId: string, ownerName: string) {
  const products = db.products.filter((p) => p.shop_id === shopId)
  const people = CUSTOMERS.slice(1, 13).map((c) => ({ id: id(), shop_id: shopId, kind: 'customer' as const, name: c.name, phone: c.phone, balance: 0 }))
  db.contacts.push(...people)
  const sellers = ['Sardor Aliyev', 'Malika Soliyeva']
  for (const full_name of sellers) db.members.push({ shop_id: shopId, user_id: id(), role: 'seller', full_name, phone: null, active: true })
  const names = [sellers[0], sellers[1], sellers[0], ownerName, sellers[1], sellers[0]]
  const hours = [10, 12, 13, 15, 17, 18, 18, 19]
  let no = db.nextNo[shopId] ?? 1
  for (let ago = 60; ago >= 1; ago--) for (let k = 0; k < 2 + (ago * 5) % 3; k++) {
    const n = ago * 7 + k * 3
    const p = products[n % products.length], qty = p.unit === 'kg' ? 2.5 : 1 + n % 2
    // Har uchinchi xaridor ro'yxatda yo'q; oxirgi ikki mijoz 35 kundan beri kelmagan
    const who = n % 3 === 0 ? null : people[(ago * 5 + k * 7 + (ago >> 2)) % people.length]
    const c = who && ago < 35 && people.indexOf(who) >= 10 ? null : who
    const at = new Date(Date.now() - ago * 86400000); at.setHours(hours[(n + k) % hours.length], (n * 11) % 60, 0, 0)
    const total = Math.round(qty * p.sell_price), sid = id()
    db.sales.push({ id: sid, shop_id: shopId, number: no++, pay_method: n % 4 ? 'cash' : 'card', total, given: null, created_at: at.toISOString(),
      contact_id: c?.id ?? null, contact_name: c?.name ?? null, seller_name: names[n % names.length], items: [{ name: p.name, unit: p.unit, qty, price: p.sell_price, total }] })
    ;(db.costs ??= {})[sid] = qty * p.buy_price
  }
  db.nextNo[shopId] = no
}

/** box: saqlanadigan joy. Namuna do'konida (/shop/namuna) xotirada turadi va brauzerga yozilmaydi */
export function createLocalApi(box: Core['box'] = localStorage): Api & { shopWeb: ReturnType<typeof createLocalWeb>['shop'] } {
  const load = (): Db => {
    let d: Db; try { d = JSON.parse(box.getItem(KEY) || '') as Db } catch { return seed() }
    for (const p of d.payments) { p.id ??= id(); p.kind ??= 'pay' } // eski namuna ma'lumotlari
    return d
  }
  let db = load()
  // Boshqa oynada o'zgarsa, eskisi ustiga yozib qo'yilmasin
  if (box === localStorage) window.addEventListener('storage', (e) => { if (e.key === KEY) db = load() })
  // Joy yetmasa, oxirgi saqlangan holatga qaytiladi: yarim yozilgan narsa qolmaydi
  const save = () => {
    try { box.setItem(KEY, JSON.stringify(db)) }
    catch { db = load(); throw new Error("Brauzer xotirasi to'ldi, bu o'zgarish saqlanmadi. Zaxira nusxa oling va katta rasmlarni kamaytiring") }
  }
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((f) => f())
  const me = () => db.users.find((u) => u.id === db.session) ?? null
  const log = (shopId: string, p: Product, kind: StockLog['kind'], delta: number, price: number | null, note: string | null) => {
    (db.logs ??= []).push({ id: id(), shop_id: shopId, product_id: p.id, kind, delta, stock_after: p.stock, price, note, created_at: now() })
  }
  const act = (shopId: string, kind: string, text: string, amount: number | null = null) => {
    const l = (db.acts ??= []); l.push({ id: id(), shop_id: shopId, who: me()?.name ?? null, kind, text, amount, created_at: now() }); if (l.length > 600) l.splice(0, l.length - 500)
  }
  const once = (shopId: string, code: string | null | undefined, own?: string) => {
    const t = code?.trim() && db.products.find((p) => p.shop_id === shopId && !p.archived && p.barcode === code.trim() && p.id !== own)
    if (t) throw new Error("Bu shtrix-kod boshqa tovarda bor: " + t.name)
  }
  const cust = (shopId: string, cid: string) => { const c = db.contacts.find((x) => x.id === cid && x.shop_id === shopId); if (!c) throw new Error('Mijoz topilmadi'); return c }
  const payRow = (shopId: string, contactId: string, amount: number, method: string, kind: LPay['kind'], note: string | null, pid?: string): LPay =>
    ({ id: pid ?? id(), shop_id: shopId, contact_id: contactId, amount, method, at: now(), shift_id: openShift(shopId)?.id ?? null, kind, note, who: me()?.name ?? null })
  const need = () => { const u = me(); if (!u) throw new Error('Avval tizimga kiring'); return u }
  const shopOf = (sid: string) => { const s = db.shops.find((x) => x.id === sid); if (!s) throw new Error("Do'kon topilmadi"); return s }
  const isOwner = (sid: string) => db.members.some((m) => m.shop_id === sid && m.user_id === db.session && m.role === 'owner')
  const openShift = (sid: string) => (db.shifts ?? []).find((h) => h.shop_id === sid && !h.closed_at)
  const myName = () => me()?.name || 'Kassir'
  // Bosh do'konning tarifi filiallarga ham o'tadi
  const syncBranches = (s: Shop) => { if (!s.parent_id) for (const b of db.shops) if (b.parent_id === s.id) Object.assign(b, { plan: s.plan, paid_until: s.paid_until, blocked: s.blocked, trial_from: s.trial_from, ai_until: s.ai_until }) }
  const shiftStats = (h: { id: string; start_cash: number }): ShiftStats => {
    const sum = <T,>(l: T[], g: (x: T) => number) => l.reduce((a, x) => a + g(x), 0)
    const ss = db.sales.filter((s) => s.shift_id === h.id), bb = db.sales.filter((s) => s.return_shift_id === h.id)
    const pays = (kind: string) => sum(db.payments.filter((p) => p.shift_id === h.id && p.method === 'cash' && db.contacts.find((c) => c.id === p.contact_id)?.kind === kind), (p) => p.amount)
    const mv = (db.moves ?? []).filter((m) => m.shift_id === h.id)
    // Chek summasi qisman qaytarilganda kamayadi, shuning uchun sotilgan paytdagi pul qaytgani bilan qo'shib olinadi
    const sold = (k: 'cash' | 'card' | 'debt') => sum(ss, (s) => paysOf(s)[k] + sum(s.returns ?? [], (r) => r[k]))
    const part = db.sales.flatMap((s) => s.returns ?? []).filter((r) => r.shift_id === h.id)
    const t = { checks: ss.length, cash: sold('cash'), card: sold('card'), debt: sold('debt'), off: sum(ss, (s) => s.discount ?? 0),
      back: sum(bb, (s) => paysOf(s).cash) + sum(part, (r) => r.cash), back_n: bb.length + part.length, out: sum((db.expenses ?? []).filter((e) => e.shift_id === h.id && e.from_cash !== false), (e) => e.amount),
      debt_in: pays('customer'), debt_out: pays('supplier'), put: sum(mv.filter((m) => m.amount > 0), (m) => m.amount), took: -sum(mv.filter((m) => m.amount < 0), (m) => m.amount) }
    return { ...t, expected: h.start_cash + t.cash - t.back - t.out + t.debt_in - t.debt_out + t.put - t.took }
  }
  // Xato chiqsa, yarim yozilgan narsa qolmasligi uchun
  const tx = <T,>(fn: () => T): T => { try { const v = fn(); save(); return v } catch (e) { db = load(); throw e } }
  /** Qoldiqni o'zgartiradigan yagona joy: grammgacha yaxlitlanadi va 0 dan past tushmaydi */
  const move = (p: LProd, d: number, why?: string) => {
    const to = r3(p.stock + d)
    if (d < 0 && to < 0) throw new Error(why ?? `${p.name} yetarli emas. Omborda: ${fmtQty(p.stock, p.unit)}`)
    p.stock = to; batchTake(db as never, p, d)
  }
  /** Onlayn buyurtma uchun band qilingani kassadan sotilmaydi */
  const free = (p: LProd, q: number) => { const r = p.reserved ?? 0; if (r > 0 && q <= p.stock && q > r3(p.stock - r)) throw new Error(`${p.name}: ${fmtQty(r, p.unit)} onlayn buyurtma uchun band. Olish mumkin: ${fmtQty(Math.max(0, r3(p.stock - r)))}`) }
  const soldOut = (p: LProd) => `${p.name}: bu kirimdan sotib bo'lingan. Omborda faqat ${fmtQty(Math.max(0, p.stock), p.unit)} qoldi`
  const viewSale = (s: LSale): Sale => ({ ...s, pays: paysOf(s), items: s.items.map((i, n) => ({ ...i, id: String(n) })) })
  const prodOf = (s: LSale, i: LItem) => db.products.find((x) => x.shop_id === s.shop_id && (i.product_id ? x.id === i.product_id : x.name === i.name))

  /** Chekda qolgan hamma narsani qaytarish */
  function returnAll(s: LSale) {
    let refund = 0
    for (const i of s.items) { const p = i.qty > 0 && prodOf(s, i); if (p) { move(p, i.qty); log(s.shop_id, p, 'qaytdi', i.qty, i.price, 'Chek #' + s.number + ' qaytarildi') } }
    const c = s.contact_id ? db.contacts.find((x) => x.id === s.contact_id) : undefined
    if (c) {
      const inst = (db.installments ?? []).find((x) => x.sale_id === s.id)
      // Qarzi to'lab bo'lingan bo'lsa, ortig'i mijozga naqd qaytadi: qarz manfiy bo'lmaydi
      c.balance -= inst ? inst.total - inst.down - inst.paid : paysOf(s).debt
      if (inst) { refund = inst.down + inst.paid; inst.closed_at = now() }
      if (c.balance < 0) { refund -= c.balance; c.balance = 0 }
      if (refund > 0) db.payments.push(payRow(s.shop_id, c.id, -refund, 'cash', 'refund', 'Chek #' + s.number + ' qaytarildi'))
      c.bonus = Math.max(0, (c.bonus ?? 0) + (s.bonus_used ?? 0) - (s.bonus_earned ?? 0))
    }
    s.returned_at = now(); s.return_shift_id = openShift(s.shop_id)?.id ?? null; act(s.shop_id, 'qaytarish', 'Chek #' + s.number + ' qaytarildi', s.total)
    return refund
  }
  /** Ayrim tovarlarni qaytarish: chek summasi kamayadi, qaytgani esa alohida yozuv bo'lib qoladi */
  function returnSome(s: LSale, want: Map<number, number>): ReturnDone {
    if ((db.installments ?? []).some((x) => x.sale_id === s.id)) throw new Error("Bo'lib to'lashga sotilgan chek faqat to'liq qaytariladi")
    if (!want.size) throw new Error('Tovar tanlanmagan')
    for (const [n, q] of want) {
      const i = s.items[n]; if (!i) throw new Error('Qator topilmadi')
      if (!(q > 0) || r3(q) > i.qty) throw new Error(`Qaytariladigan son noto'g'ri: ${i.name}. Chekda ${fmtQty(i.qty, i.unit)}`)
    }
    const pays = paysOf(s)
    if (s.items.every((i, n) => i.qty <= 0 || r3(want.get(n) ?? 0) === i.qty)) return { amount: s.total, ...pays, refund: returnAll(s), full: true }
    let amount = 0, cost = 0; const rows: SaleReturn['items'] = [], was = s.total, cost0 = db.costs?.[s.id] ?? 0
    for (const [n, q0] of want) {
      const i = s.items[n], q = r3(q0), t = q === i.qty ? i.total : Math.round(i.total * q / i.qty)
      cost += i.buy != null ? i.buy * q : was ? cost0 * t / was : 0
      const p = prodOf(s, i); if (p) { move(p, q); log(s.shop_id, p, 'qaytdi', q, i.price, 'Chek #' + s.number + ' dan qaytdi') }
      i.qty = r3(i.qty - q); i.total -= t; i.returned = r3((i.returned ?? 0) + q); i.returned_sum = (i.returned_sum ?? 0) + t
      amount += t; rows.push({ name: i.name, unit: i.unit, qty: q, total: t })
    }
    // Avval qarzidan ayiriladi, keyin naqd, oxirida karta
    const debt = Math.min(amount, pays.debt), cash = Math.min(amount - debt, pays.cash), card = amount - debt - cash
    const part = (v?: number) => (was ? Math.round((v ?? 0) * amount / was) : 0), bu = part(s.bonus_used), be = part(s.bonus_earned)
    let refund = 0
    const c = s.contact_id ? db.contacts.find((x) => x.id === s.contact_id) : undefined
    if (c) {
      c.balance -= debt; if (c.balance < 0) { refund = -c.balance; c.balance = 0 }
      if (refund > 0) db.payments.push(payRow(s.shop_id, c.id, -refund, 'cash', 'refund', 'Chek #' + s.number + ' dan qaytdi'))
      c.bonus = Math.max(0, (c.bonus ?? 0) + bu - be)
    }
    s.pays = { cash: pays.cash - cash, card: pays.card - card, debt: pays.debt - debt }
    s.discount = (s.discount ?? 0) - part(s.discount); s.bonus_used = (s.bonus_used ?? 0) - bu; s.bonus_earned = (s.bonus_earned ?? 0) - be
    s.total -= amount; s.given = null; (db.costs ??= {})[s.id] = Math.max(0, cost0 - cost)
    ;(s.returns ??= []).push({ id: id(), at: now(), amount, cash, card, debt, refund, items: rows, shift_id: openShift(s.shop_id)?.id ?? null })
    act(s.shop_id, 'qaytarish', `Chek #${s.number} dan qaytdi: ${rows.map((r) => r.name + ' ' + fmtQty(r.qty, r.unit)).join(', ')}`, amount)
    return { amount, cash, card, debt, refund, full: false }
  }

  function sellLocal(shopId: string, lines: CartLine[], method: PayMethod, contactId: string | null, given: number | null, extra?: SellExtra & { web?: boolean }) {
    const again = extra?.id && db.sales.find((s) => s.id === extra.id)
    if (again) return { id: again.id, number: again.number, total: again.total, earned: again.bonus_earned ?? 0, balance: db.contacts.find((c) => c.id === again.contact_id)?.balance ?? null }
    if (!lines.length) throw new Error("Savat bo'sh")
    const shop = shopOf(shopId), web = extra?.web, off = !web && !net.can(shopId, 'discount')
    if (!web) net.need(shopId, 'sell')
    if (shop.archived_at) throw new Error("Filial arxivda. Savdo qilib bo'lmaydi")
    if (shop.closed) throw new Error('Filial vaqtincha yopilgan. Savdo uchun uni oching')
    if (shop.blocked || shop.paid_until < tashkentToday()) throw new Error('Tarif muddati tugagan. Sotuv uchun muddatni uzaytiring')
    const no = (db.nextNo[shopId] ?? 1); db.nextNo[shopId] = no + 1
    let list = 0, cost = 0
    const items: LItem[] = lines.map((l) => {
      const p = db.products.find((x) => x.id === l.product.id && x.shop_id === shopId); if (!p) throw new Error('Mahsulot topilmadi')
      const ls = lineSum(l), total = l.sum == null ? ls : Math.round(l.sum)
      if (total < 0 || total > ls) throw new Error("Chegirma noto'g'ri: " + p.name)
      if (!(l.qty > 0) || l.qty > p.stock) throw new Error(p.stock > 0 ? `${p.name} yetarli emas. Omborda: ${fmtQty(p.stock, p.unit)}` : `${p.name} qolmagan`)
      if (off && (total < ls || l.price < Math.min(p.sell_price, p.wholesale_price || p.sell_price))) net.need(shopId, 'discount')
      if (shop.settings?.alerts?.block && p.expires_on && p.expires_on < tashkentToday()) throw new Error(`${p.name}: muddati o'tgan (${p.expires_on.split('-').reverse().join('.')}). Sotib bo'lmaydi`)
      free(p, l.qty); move(p, -l.qty); list += ls; cost += l.qty * p.buy_price
      log(shopId, p, 'sotuv', -l.qty, l.price, 'Chek #' + no)
      return { product_id: p.id, buy: p.buy_price, name: p.name, unit: p.unit, qty: l.qty, price: l.price, total }
    })
    const total = items.reduce((a, i) => a + i.total, 0), bonus = extra?.bonus ?? 0
    const pays = method === 'mix' ? extra?.pays ?? { cash: 0, card: 0, debt: 0 } : paysOf({ pay_method: method, total })
    if (pays.cash + pays.card + pays.debt !== total) throw new Error("Aralash to'lov jami summaga teng emas")
    const c = contactId ? db.contacts.find((x) => x.id === contactId) : undefined
    if (pays.debt > 0 && !c) throw new Error('Qarzga sotishda mijozni tanlang')
    if (bonus > 0 && (!c || bonus > (c.bonus ?? 0) || bonus > list - total)) throw new Error("Bonus summasi noto'g'ri")
    let earned = 0
    if (c) {
      const spent = db.sales.filter((s) => s.contact_id === c.id && !s.returned_at).reduce((a, s) => a + s.total, 0)
      earned = Math.floor((total - pays.debt) * bonusPct(shop, spent) / 100)
      c.bonus = (c.bonus ?? 0) - bonus + earned; c.balance += pays.debt
    }
    const sid = extra?.id ?? id()
    act(shopId, 'sotuv', 'Chek #' + no + (pays.debt > 0 ? ', qarzga ' + money(pays.debt) + ': ' + c!.name : ''), total)
    db.sales.push({ due_on: pays.debt > 0 ? extra?.due || null : null, note: extra?.note || null, id: sid, shop_id: shopId, number: no, pay_method: method, total, given, created_at: now(), contact_id: contactId, contact_name: c?.name ?? null, seller_name: me()?.name ?? null, items,
      pays, discount: list - total - bonus, bonus_used: bonus, bonus_earned: earned, shift_id: openShift(shopId)?.id ?? null })
    ;(db.costs ??= {})[sid] = cost
    return { id: sid, number: no, total, earned, balance: c?.balance ?? null }
  }

  const file = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("Rasm o'qilmadi")); r.readAsDataURL(f) })
  const web = createLocalWeb({ db: () => db as never, tx, uid: () => db.session, name: () => me()?.name ?? null, admin: () => localStorage.getItem('ombor-demo-admin') === '1', act, file, box, sell: (s, lines, m, c, x) => sellLocal(s, lines, m, c, null, { ...x, web: true }) })
  const net = localNet({ db: () => db as never, tx, uid: () => db.session, name: () => me()?.name ?? 'Xodim', admin: () => localStorage.getItem('ombor-demo-admin') === '1', box, act, log: log as NetCore['log'], move: move as NetCore['move'], backup: (s) => out.backup(s) })
  const saleShop = (sid: string) => { const s = db.sales.find((x) => x.id === sid); if (s) net.need(s.shop_id, 'return') }

  const out: Api & { shopWeb: ReturnType<typeof createLocalWeb>['shop'] } = {
    mode: 'demo', web: web.owner, net, shopWeb: web.shop,
    async currentUser() { const u = me(); return u ? { id: u.id, phone: u.phone, name: u.name } : null },
    async signIn(phone, password) {
      const u = db.users.find((x) => phoneDigits(x.phone) === phoneDigits(phone) && x.password === password)
      if (!u) throw new Error('Invalid login credentials')
      db.session = u.id; save(); emit(); return { id: u.id, phone: u.phone, name: u.name }
    },
    async signUp(name, phone, password) {
      if (password.length < 6) throw new Error('Password should be at least 6 characters')
      if (db.users.some((x) => phoneDigits(x.phone) === phoneDigits(phone))) throw new Error('User already registered')
      const u = { id: id(), name, phone: '+' + phoneDigits(phone), password }
      db.users.push(u); db.session = u.id; save(); emit(); return { id: u.id, phone: u.phone, name }
    },
    async signOut() { db.session = null; save(); emit() },
    async updateMe(name) { const u = me(); if (!u) throw new Error('Avval kiring'); u.name = name; save(); emit() },
    async changePassword(_phone, old, next) {
      const u = me(); if (!u || u.password !== old) throw new Error('Invalid login credentials')
      if (next.length < 6) throw new Error('Password should be at least 6 characters')
      u.password = next; save()
    },
    onAuthChange(cb) { listeners.add(cb); return () => { listeners.delete(cb) } },

    async myMembership() {
      const l = await this.myShops(), a = localStorage.getItem(ACTIVE + '-' + db.session) ?? localStorage.getItem(ACTIVE)
      return l.find((m) => m.shop.id === a && !m.shop.archived_at) ?? l.find((m) => !m.shop.parent_id) ?? l[0] ?? null
    },
    async myShops() {
      const u = me(); if (!u) return []
      return db.members.filter((m) => m.user_id === u.id && m.active).map((m) => ({ role: m.role, job: m.job ?? null, perms: m.perms ?? {}, shop: db.shops.find((s) => s.id === m.shop_id) })).filter((m) => !!m.shop).map((m) => ({ ...m, shop: m.shop! })).map((m): Membership => ({ ...m, shop: { ...m.shop, settings: m.shop.settings ?? {} } }))
    },
    useShop(shopId) { localStorage.setItem(ACTIVE + '-' + db.session, shopId) },
    async createShop(name, type, code, ownerName, phone) {
      const u = need()
      const cd = code.trim().toUpperCase(), made = (db.codes ?? []).find((c) => c.code === cd && !c.used_at)
      if (!made && cd !== 'OMB-TEST-0001') throw new Error("Aktivatsiya kodi noto'g'ri. Namuna rejimida OMB-TEST-0001 ni kiriting")
      const day = (n: number) => new Date(Date.parse(tashkentToday()) + n * 86400000).toISOString().slice(0, 10), trial = made?.months === 0
      const shop: Shop = { id: id(), name, shop_type: type, phone, address: null, device_limit: 3, settings: {}, usd_auto: false, usd_markup: 0,
        trial_from: trial ? tashkentToday() : null, paid_until: made && !trial ? plusMonths(null, made.months) : day(trial ? 20 : 30), blocked: false, receipt_footer: 'Xaridingiz uchun rahmat!',
        ai_until: day(7), plan: made ? 1 : Number(localStorage.getItem('ombor-demo-plan') || 3) }
      if (made) { made.used_at = now(); made.shop_name = name }
      db.shops.push(shop)
      db.members.push({ shop_id: shop.id, user_id: u.id, role: 'owner', full_name: ownerName, phone, active: true })
      db.products.push(...demoProducts(shop.id, type))
      if (type === 'tel') { shop.usd_rate = 12850; for (const p of db.products.filter((x) => x.shop_id === shop.id)) { const us = Number(p.attrs?.usd_sell) || 0, ub = Number(p.attrs?.usd_buy) || 0; if (us) p.sell_price = Math.ceil(us * 12850 / 1000) * 1000; if (ub) p.buy_price = Math.round(ub * 12850) } }
      const az = id(), ts = id(), d = (n: number) => new Date(Date.now() + n * 86400000).toISOString()
      db.contacts.push(
        { id: az, shop_id: shop.id, kind: 'customer', name: 'Aziza Rahimova', phone: '+998903112245', balance: 450000 },
        { id: ts, shop_id: shop.id, kind: 'supplier', name: 'Tekstil Savdo MChJ', phone: '+998712004567', balance: 1200000 },
      )
      ;(db.adds ??= []).push({ id: id(), shop_id: shop.id, contact_id: az, amount: 450000, due_on: day(5), note: "Eski daftardan ko'chirildi", who: ownerName, at: d(-10) },
        { id: id(), shop_id: shop.id, contact_id: ts, amount: 1200000, due_on: null, note: "Eski daftardan ko'chirildi", who: ownerName, at: d(-10) })
      demoHistory(db, shop.id, u.name)
      save(); emit()
    },
    async updateShop(shopId, patch) { const s = db.shops.find((x) => x.id === shopId); if (s) Object.assign(s, patch); save() },
    async saveSettings(shopId, patch) { const s = shopOf(shopId); s.settings = { ...(s.settings ?? {}), ...patch }; save() },
    async aiUsedToday() { return 0 },
    async aiChat(shopId, messages, media) { return localAi(this, shopId, messages[messages.length - 1].text, !!media, isOwner(shopId)) },
    async syncUsd(shopId) {
      // Namuna rejimida Markaziy bankka ulanish yo'q: kurs qo'lda yoziladi
      const s = shopOf(shopId)
      return { cbu: null, date: null, rate: s.usd_rate ?? 0, auto: !!s.usd_auto, markup: s.usd_markup ?? 0, changed: 0, fresh: true, hist: [] }
    },
    async setUsdMode(shopId, auto, markup) { const s = db.shops.find((x) => x.id === shopId)!; s.usd_auto = auto; s.usd_markup = markup; save(); return this.syncUsd(shopId) },
    async setUsdRate(shopId, rate) {
      const s = db.shops.find((x) => x.id === shopId); if (s) { s.usd_rate = rate; s.usd_auto = false; s.usd_updated_at = now() }
      let n = 0
      if (rate > 0) for (const p of db.products.filter((x) => x.shop_id === shopId)) {
        const us = Number(p.attrs?.usd_sell) || 0, ub = Number(p.attrs?.usd_buy) || 0
        if (us) p.sell_price = Math.ceil((us * rate) / 1000) * 1000
        if (ub) p.buy_price = Math.round(ub * rate)
        if (us || ub) n++
      }
      save(); emit(); return n
    },
    async registerDevice(shopId, k, name) {
      const ex = db.devices.find((d) => d.shop_id === shopId && d.device_key === k)
      if (ex) { ex.last_seen = now(); save(); return 'ok' }
      const shop = db.shops.find((s) => s.id === shopId)!
      if (db.devices.filter((d) => d.shop_id === shopId).length >= shop.device_limit) return 'limit'
      db.devices.push({ id: id(), shop_id: shopId, device_key: k, name, last_seen: now(), paid_extra: false }); save(); return 'ok'
    },
    async devices(shopId) { return db.devices.filter((d) => d.shop_id === shopId) },
    async removeDevice(did) { db.devices = db.devices.filter((d) => d.id !== did); save() },
    async members(shopId) { return db.members.filter((m) => m.shop_id === shopId) },

    async products(shopId) { const buy = net.can(shopId, 'buy'); return db.products.filter((p) => p.shop_id === shopId && !p.archived).map((p) => (buy ? p : { ...p, buy_price: 0 })).sort((a, b) => a.name.localeCompare(b.name)) },
    async saveProduct(shopId, p) {
      const ex = p.id ? db.products.find((x) => x.id === p.id) : undefined
      const { reserved: _r, ...rest } = p; p = rest as typeof p // band sonni faqat buyurtmalar o'zgartiradi
      net.need(shopId, 'stock')
      if (ex && (['stock', 'sell_price', 'buy_price', 'wholesale_price'] as const).some((k) => p[k] != null && p[k] !== (ex[k] ?? 0))) net.need(shopId, 'price')
      checkProduct(p); if (p.stock != null) p = { ...p, stock: r3(p.stock) }
      once(shopId, p.barcode, p.id)
      if (ex) { const before = ex.stock, exp = ex.expires_on ?? null
        if (p.sell_price != null && p.sell_price !== ex.sell_price) act(shopId, 'narx', `${ex.name}: sotuv narxi ${money(ex.sell_price)} → ${money(p.sell_price)}`, p.sell_price)
        Object.assign(ex, p, { is_weighed: (p.unit ?? ex.unit) === 'kg' }); if (ex.stock !== before) log(shopId, ex, 'tuzatish', r3(ex.stock - before), null, null); 
        if ((ex.expires_on ?? null) !== exp) { db.batches = (db.batches ?? []).filter((b) => b.product_id !== ex.id); batchPut(db as never, ex, ex.expires_on, ex.stock) }
        save(); return ex }
      const np = { id: id(), shop_id: shopId, barcode: null, category: null, unit: 'dona', buy_price: 0, sell_price: 0, stock: 0, min_stock: 0, photo_url: null, size: null, color: null, ...p, is_weighed: (p.unit ?? 'dona') === 'kg' } as Product & { shop_id: string }
      db.products.push(np); act(shopId, 'tovar', 'Yangi tovar: ' + np.name, np.sell_price); if (np.stock) log(shopId, np, 'yangi', np.stock, np.buy_price, null); save(); return np
    },
    async archiveProduct(sid, pid) { const p = db.products.find((x) => x.id === pid && x.shop_id === sid); if (p) { p.archived = true; act(sid, 'tovar', "Tovar arxivga olindi: " + p.name) } save() },
    async archived(shopId) { return db.products.filter((p) => p.shop_id === shopId && p.archived).sort((a, b) => a.name.localeCompare(b.name)) },
    async unarchive(shopId, pid) {
      const p = db.products.find((x) => x.id === pid && x.shop_id === shopId); if (!p) throw new Error('Mahsulot topilmadi')
      once(shopId, p.barcode, p.id); p.archived = false; act(shopId, 'tovar', 'Tovar arxivdan qaytdi: ' + p.name); save()
    },
    async uploadPhoto(_s, f) { return file(f) },
    async receive(shopId, rows, supplierId, paid) { tx(() => {
      net.need(shopId, 'stock')
      const total = checkReceive(rows, supplierId, paid)
      const items: { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }[] = []
      for (const r of rows) {
        let p = r.product_id ? db.products.find((x) => x.id === r.product_id && x.shop_id === shopId) : undefined
        if (r.product_id && !p) throw new Error('Mahsulot topilmadi: ' + r.name)
        if (!p) {
          once(shopId, r.barcode)
          p = { id: id(), shop_id: shopId, name: r.name, barcode: r.barcode || null, category: r.category || null, unit: r.unit, is_weighed: r.unit === 'kg',
            buy_price: r.buy, sell_price: r.sell, stock: 0, min_stock: 0, photo_url: r.photo_url ?? null, size: r.size || null, color: r.color || null,
            attrs: r.attrs ?? {}, expires_on: null }
          db.products.push(p)
        } else {
          if (p.archived) { once(shopId, p.barcode, p.id); p.archived = false }
          if (r.buy) p.buy_price = r.buy
          if (r.sell) p.sell_price = r.sell
          if (r.photo_url) p.photo_url = r.photo_url
          if (!p.category && r.category) p.category = r.category
          if (r.attrs) p.attrs = { ...(p.attrs ?? {}), ...r.attrs }
        }
        if (supplierId && !p.supplier_id) p.supplier_id = supplierId
        move(p, r.qty); batchPut(db as never, p, r.expires_on, r.qty)
        items.push({ id: id(), product_id: p.id, name: p.name + (p.size ? ' ' + p.size : ''), unit: p.unit, qty: r.qty, buy_price: r.buy })
        log(shopId, p, 'kirim', r.qty, r.buy, null)
      }
      act(shopId, 'kirim', 'Tovar qabul qilindi' + (supplierId ? ': ' + (db.contacts.find((x) => x.id === supplierId)?.name ?? '') : ''), total)
      db.receipts.push({ who: me()?.name ?? null, id: id(), canceled_at: null, shop_id: shopId, supplier_id: supplierId, total, paid, at: now(), items })
      if (supplierId) { const c = db.contacts.find((x) => x.id === supplierId); if (c) c.balance += total - paid }
    }) },

    async sell(shopId, lines, method, contactId, given, extra) { return tx(() => sellLocal(shopId, lines, method, contactId, given, extra)) },
    async sales(shopId, day) {
      return db.sales.filter((s) => s.shop_id === shopId && tk(s.created_at) === day).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(viewSale)
    },
    async findSales(shopId, q) {
      const s = q.trim().toLowerCase().replace(/^(#|chk)/, ''), n = /^\d+$/.test(s) ? Number(s) : null; if (!s) return []
      return db.sales.filter((x) => x.shop_id === shopId && (n != null ? x.number === n : !!x.contact_name?.toLowerCase().includes(s))).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50).map(viewSale)
    },
    async todayStats(shopId) {
      const d = tashkentToday()
      const s = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at && tk(x.created_at) === d)
      return { total: s.reduce((a, x) => a + x.total, 0), count: s.length }
    },

    async returnSale(saleId) { saleShop(saleId); return tx(() => {
      const s = db.sales.find((x) => x.id === saleId); if (!s || s.returned_at) throw new Error('Bu chek allaqachon qaytarilgan')
      return { refund: returnAll(s) }
    }) },
    async returnItems(saleId, items) { saleShop(saleId); return tx(() => {
      const s = db.sales.find((x) => x.id === saleId); if (!s) throw new Error('Chek topilmadi')
      if (s.returned_at) throw new Error('Bu chek allaqachon qaytarilgan')
      const want = new Map<number, number>(); for (const i of items) want.set(Number(i.id), (want.get(Number(i.id)) ?? 0) + i.qty)
      return returnSome(s, want)
    }) },
    async exchange(saleId, back, lines, method, due, bad) { saleShop(saleId); return tx(() => {
      const s = db.sales.find((x) => x.id === saleId); if (!s) throw new Error('Chek topilmadi')
      if (s.returned_at) throw new Error('Bu chek allaqachon qaytarilgan')
      if ((db.installments ?? []).some((x) => x.sale_id === s.id)) throw new Error("Bo'lib to'lashga sotilgan chekda almashtirish yo'q. Avval chekni qaytaring, keyin yangidan soting")
      if (!lines.length) throw new Error("O'rniga beriladigan tovarni tanlang")
      const want = new Map<number, number>(); for (const i of back) want.set(Number(i.id), (want.get(Number(i.id)) ?? 0) + i.qty)
      const r = returnSome(s, want), due0 = s.due_on ?? null
      if (bad) for (const [n, q] of want) { const p = prodOf(s, s.items[n]); if (p) { p.stock = r3(p.stock - q); log(s.shop_id, p, 'chiqim', -q, p.buy_price, 'Buzilgan: Chek #' + s.number + ' dan almashtirildi') } }
      const total = lines.reduce((a, l) => a + (l.sum == null ? lineSum(l) : Math.round(l.sum)), 0)
      // Hisob bazadagi exchange_items bilan bir xil: qaytgan pul yangi chekka o'sha turida o'tadi
      const k = { cash: r.cash + r.refund, card: r.card, debt: r.debt - r.refund }, g = { cash: 0, card: 0, debt: 0 }; let x = total - k.cash - k.card - k.debt
      if (x < 0) { g.debt = Math.min(-x, k.debt); g.cash = Math.min(-x - g.debt, k.cash); g.card = -x - g.debt - g.cash; k.debt -= g.debt; k.cash -= g.cash; k.card -= g.card; x = 0 } else k[method] += x
      const m: PayMethod = [k.cash, k.card, k.debt].filter((v) => v > 0).length > 1 ? 'mix' : k.card > 0 ? 'card' : k.debt > 0 ? 'debt' : 'cash'
      const d = sellLocal(s.shop_id, lines, m, s.contact_id ?? null, null, { pays: k, due: k.debt > 0 ? due ?? due0 : null, note: 'Chek #' + s.number + ' dan almashtirildi' } as SellExtra)
      return { sale: d.id, number: d.number, total, back: r.amount, pay: x, ...g }
    }) },
    async receiptsList(shopId) {
      return db.receipts.map((r, i) => ({ r, key: r.id ?? String(i) })).filter((x) => x.r.shop_id === shopId).map(({ r, key }) => ({ id: key, created_at: r.at, total: r.total, paid: r.paid, canceled_at: r.canceled_at ?? null,
        supplier_name: db.contacts.find((c) => c.id === r.supplier_id)?.name ?? null, items: r.items ?? [] })).reverse()
    },
    async receiptUpdateItem(itemId, qty, buy) { tx(() => {
      const r = db.receipts.find((x) => x.items?.some((i) => i.id === itemId)), it = r?.items?.find((i) => i.id === itemId)
      if (!r || !it) throw new Error('Qator topilmadi')
      if (r.canceled_at) throw new Error('Bu kirim bekor qilingan')
      if (!(qty >= 0) || !(buy >= 0)) throw new Error("Son yoki narx noto'g'ri")
      const p = db.products.find((x) => x.id === it.product_id)
      if (p) { const d = r3(qty - it.qty); if (d) { move(p, d, soldOut(p)); log(r.shop_id, p, 'tuzatish', d, buy, 'Kirim tahrirlandi') } p.buy_price = buy || p.buy_price }
      it.qty = qty; it.buy_price = buy
      const was = r.total; r.total = Math.round(r.items!.reduce((a, i) => a + i.qty * i.buy_price, 0))
      const c = db.contacts.find((x) => x.id === r.supplier_id); if (c) c.balance += r.total - was
    }) },
    async receiptCancel(rid) { tx(() => {
      const r = db.receipts.find((x, i) => (x.id ?? String(i)) === rid); if (!r) throw new Error('Kirim topilmadi')
      if (r.canceled_at) throw new Error('Allaqachon bekor qilingan')
      for (const i of r.items ?? []) { const p = db.products.find((x) => x.id === i.product_id); if (p && i.qty) { move(p, -i.qty, soldOut(p)); log(r.shop_id, p, 'tuzatish', -i.qty, null, 'Kirim bekor qilindi') } }
      const c = db.contacts.find((x) => x.id === r.supplier_id); if (c) c.balance -= r.total - r.paid
      r.canceled_at = now(); act(r.shop_id, 'kirim', 'Kirim bekor qilindi', r.total)
    }) },

    async productHistory(shopId, pid) {
      return (db.logs ?? []).filter((l) => l.shop_id === shopId && l.product_id === pid).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async productStats(shopId, days) {
      const from = Date.now() - days * 86400000, own = net.can(shopId, 'profit')
      const ss = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at)
      return db.products.filter((p) => p.shop_id === shopId && !p.archived).map((p) => {
        let sold = 0, revenue = 0, cost = 0, last: string | null = null, ever: string | null = null
        for (const s of ss) for (const i of s.items) if (i.qty > 0 && (i.product_id ? i.product_id === p.id : i.name === p.name)) {
          if (!ever || s.created_at > ever) ever = s.created_at
          if (Date.parse(s.created_at) >= from) { sold = r3(sold + i.qty); revenue += i.total; cost += i.qty * (i.buy ?? p.buy_price); if (!last || s.created_at > last) last = s.created_at }
        }
        return { id: p.id, name: p.name, unit: p.unit, stock: p.stock, min_stock: p.min_stock, sell_price: p.sell_price, buy_price: own ? p.buy_price : null, photo_url: p.photo_url,
          sold, revenue, profit: own ? Math.round(revenue - cost) : null, last_sold: last, last_sold_ever: ever }
      })
    },
    async profitReport(shopId, from, to) {
      net.need(shopId, 'profit')
      const ss = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at && new Date(x.created_at) >= from && new Date(x.created_at) < to)
      const map = new Map<string, { name: string; unit: string; qty: number; revenue: number; cost: number; profit: number }>()
      let cost = 0
      for (const s of ss) {
        const c = db.costs?.[s.id] ?? 0; cost += c
        const share = s.total ? c / s.total : 0
        for (const i of s.items) if (i.qty > 0) {
          const m = map.get(i.name) ?? { name: i.name, unit: i.unit, qty: 0, revenue: 0, cost: 0, profit: 0 }
          m.qty = r3(m.qty + i.qty); m.revenue += i.total; m.cost += Math.round(i.buy != null ? i.buy * i.qty : i.total * share); m.profit = m.revenue - m.cost; map.set(i.name, m)
        }
      }
      const revenue = ss.reduce((a, x) => a + x.total, 0)
      const expenses = (db.expenses ?? []).filter((e) => e.shop_id === shopId && new Date(e.created_at) >= from && new Date(e.created_at) < to).reduce((a, e) => a + e.amount, 0)
      const loss = Math.round((db.logs ?? []).filter((l) => l.shop_id === shopId && l.kind === 'chiqim' && new Date(l.created_at) >= from && new Date(l.created_at) < to).reduce((a, l) => a - l.delta * (l.price ?? 0), 0))
      return { revenue, cost: Math.round(cost), profit: revenue - Math.round(cost), expenses, loss, net: revenue - Math.round(cost) - expenses - loss, debt: ss.reduce((a, x) => a + paysOf(x).debt, 0), count: ss.length, items: [...map.values()].sort((a, b) => b.profit - a.profit) }
    },
    async expenses(shopId, from, to) {
      return (db.expenses ?? []).filter((e) => e.shop_id === shopId && new Date(e.created_at) >= from && new Date(e.created_at) < to).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async addExpense(shopId, amount, category, note, fromCash) {
      if (!(amount > 0)) throw new Error('Summani yozing')
      act(shopId, 'xarajat', 'Xarajat: ' + category + (note ? ', ' + note : ''), amount)
      ;(db.expenses ??= []).push({ id: id(), shop_id: shopId, amount, category, note, created_at: now(), from_cash: fromCash, shift_id: openShift(shopId)?.id ?? null }); save()
    },
    async deleteExpense(sid, eid) { const x = db.expenses?.find((e) => e.id === eid); if (x) act(sid, 'xarajat', "Xarajat o'chirildi: " + x.category, x.amount); db.expenses = (db.expenses ?? []).filter((e) => e.id !== eid); save() },

    async shiftCurrent(shopId) { const h = openShift(shopId); return h ? { ...h, stats: shiftStats(h) } : null },
    async shiftOpen(shopId, start) {
      if (openShift(shopId)) throw new Error('Smena allaqachon ochiq')
      ;(db.shifts ??= []).push({ id: id(), shop_id: shopId, opened_name: myName(), opened_at: now(), start_cash: start, closed_name: null, closed_at: null, counted: null, expected: null, note: null }); act(shopId, 'smena', 'Smena ochildi', start); save()
    },
    async shiftMove(shopId, amount, note) {
      const h = openShift(shopId); if (!h) throw new Error('Avval smenani oching')
      if (!amount) throw new Error('Summani kiriting')
      ;(db.moves ??= []).push({ id: id(), shift_id: h.id, amount, note, created_at: now() }); save()
    },
    async shiftMoves(shiftId) { return (db.moves ?? []).filter((m) => m.shift_id === shiftId).reverse() },
    async shiftClose(shopId, counted, note) {
      const h = openShift(shopId); if (!h) throw new Error("Ochiq smena yo'q")
      const stats = shiftStats(h)
      if (counted !== stats.expected && !note?.trim()) throw new Error(`Kassada farq bor (${money(counted - stats.expected)}). Sababini izohga yozing`)
      Object.assign(h, { closed_at: now(), closed_name: myName(), counted, expected: stats.expected, note, stats }); act(shopId, 'smena', 'Smena yopildi', counted); save()
      return { ...h, stats }
    },
    async shiftList(shopId) { return (db.shifts ?? []).filter((h) => h.shop_id === shopId && h.closed_at).sort((a, b) => b.opened_at.localeCompare(a.opened_at)).slice(0, 30).map((h) => ({ ...h, stats: h.stats ?? shiftStats(h) })) },

    async applyCount(shopId, rows) { return tx(() => {
      net.need(shopId, 'stock')
      let minus = 0, plus = 0, items = 0
      for (const r of rows) {
        const p = db.products.find((x) => x.id === r.product_id && x.shop_id === shopId); if (!p) continue
        if (!(r.counted >= 0)) throw new Error("Son noto'g'ri: " + p.name)
        const d = Math.max(-p.stock, r3(r.counted - r.seen)); items++ // sanash paytida sotilgani hisobga olinadi
        if (d) { move(p, d); log(shopId, p, 'tuzatish', d, null, 'Sanash') }
        if (d < 0) minus -= d * p.buy_price; else plus += d * p.buy_price
      }
      if (!items) throw new Error('Hech narsa sanalmagan')
      minus = Math.round(minus); plus = Math.round(plus)
      ;(db.counts ??= []).push({ id: id(), shop_id: shopId, who: myName(), items, minus, plus, created_at: now() }); act(shopId, 'ombor', `Sanash: ${items} ta tovar`, plus - minus)
      return { items, minus, plus }
    }) },
    async countList(shopId) { return (db.counts ?? []).filter((c) => c.shop_id === shopId).reverse().slice(0, 20) },
    async importProducts(shopId, rows, mode) { return tx(() => {
      net.need(shopId, 'price')
      let added = 0, updated = 0
      for (const r of rows) {
        checkProduct({ name: r.name, sell_price: r.sell, buy_price: r.buy, stock: r.stock ?? 0, min_stock: r.min ?? 0 })
        const p = r.product_id ? db.products.find((x) => x.id === r.product_id && x.shop_id === shopId) : undefined
        if (!p) {
          once(shopId, r.barcode)
          const np = { id: id(), shop_id: shopId, name: r.name, barcode: r.barcode, category: r.category, unit: r.unit || 'dona', is_weighed: r.unit === 'kg', buy_price: r.buy, sell_price: r.sell,
            stock: r.stock ?? 0, min_stock: r.min ?? 0, photo_url: null, size: null, color: null, attrs: {}, expires_on: null }
          db.products.push(np); if (np.stock) log(shopId, np, 'yangi', np.stock, np.buy_price, "Excel'dan"); added++
        } else {
          p.sell_price = r.sell; if (r.buy) p.buy_price = r.buy
          if (r.category) p.category = r.category
          if (!p.barcode) p.barcode = r.barcode
          if (r.min != null) p.min_stock = r.min
          if (r.stock != null) { const d = r3(mode === 'set' ? r.stock - p.stock : r.stock); p.stock = r3(p.stock + d); if (d) log(shopId, p, 'tuzatish', d, null, "Excel'dan") }
          updated++
        }
      }
      return { added, updated }
    }) },

    async contacts(shopId, kind) { return db.contacts.filter((c) => c.shop_id === shopId && c.kind === kind && !c.archived).sort((a, b) => b.balance - a.balance) },
    async saveContact(shopId, c) {
      const ex = c.id ? db.contacts.find((x) => x.id === c.id) : undefined, ph = phoneDigits(c.phone ?? '')
      if (!c.name.trim()) throw new Error('Ismini yozing')
      const twin = ph && ph !== phoneDigits(ex?.phone ?? '') && db.contacts.find((x) => x.shop_id === shopId && x.kind === c.kind && x.id !== c.id && phoneDigits(x.phone ?? '') === ph)
      if (twin) throw new Error(`Bu telefon raqami ro'yxatda bor: ${twin.name}`)
      if (ex) { Object.assign(ex, c); save(); return ex }
      const nc = { id: id(), shop_id: shopId, balance: 0, ...c }; db.contacts.push(nc); save(); return nc
    },
    async payDebt(shopId, contactId, amount, method, note, pid) { return tx(() => {
      net.need(shopId, 'debt')
      const c = cust(shopId, contactId), old = pid && db.payments.find((x) => x.id === pid)
      if (old) return { id: old.id, before: c.balance + amount, after: c.balance }
      if (!(amount > 0)) throw new Error("Summa noto'g'ri")
      if (amount > c.balance) throw new Error("To'lov qarzdan ko'p. Qarz: " + money(Math.max(0, c.balance)) + " so'm")
      const before = c.balance; c.balance -= amount
      const row = payRow(shopId, contactId, amount, method, 'pay', note || null, pid); db.payments.push(row)
      act(shopId, 'qarz', (c.kind === 'customer' ? "Qarz to'lovi: " : "Yetkazib beruvchiga to'lov: ") + c.name, amount)
      // muddatli jadvallarga eskisidan boshlab taqsimlanadi
      let left = amount
      for (const i of (db.installments ??= []).filter((x) => x.shop_id === shopId && x.contact_id === contactId && !x.closed_at).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
        if (left <= 0) break
        const take = Math.min(left, i.total - i.down - i.paid); i.paid += take; left -= take
        if (i.paid >= i.total - i.down) i.closed_at = now()
      }
      return { id: row.id, before, after: c.balance }
    }) },
    async cancelPayment(shopId, pid, reason) { tx(() => {
      if (!isOwner(shopId)) throw new Error("To'lovni faqat do'kon egasi bekor qiladi")
      const d = db.payments.find((x) => x.id === pid && x.shop_id === shopId); if (!d) throw new Error("To'lov topilmadi")
      if (d.kind !== 'pay' || d.canceled_at) throw new Error("Bu to'lov allaqachon bekor qilingan")
      if (!reason.trim()) throw new Error('Sababini yozing')
      if (d.note?.startsWith("Boshlang'ich")) throw new Error("Muddatli sotuvning boshlang'ich to'lovi chekni qaytarish orqali bekor qilinadi")
      const c = cust(shopId, d.contact_id); d.canceled_at = now(); c.balance += d.amount
      db.payments.push(payRow(shopId, d.contact_id, -d.amount, d.method, 'cancel', reason.trim()))
      let left = d.amount
      for (const i of (db.installments ?? []).filter((x) => x.contact_id === d.contact_id && x.paid > 0 && !db.sales.find((s) => s.id === x.sale_id)?.returned_at).sort((a, b) => b.created_at.localeCompare(a.created_at))) {
        if (left <= 0) break
        const take = Math.min(left, i.paid); i.paid -= take; i.closed_at = null; left -= take
      }
      act(shopId, 'qarz', `To'lov bekor qilindi: ${c.name} (${reason.trim()})`, d.amount)
    }) },
    async addDebt(shopId, contactId, amount, due, note, aid) { return tx(() => {
      net.need(shopId, 'debt')
      const c = cust(shopId, contactId)
      if (aid && (db.adds ?? []).some((x) => x.id === aid)) return { id: aid, before: c.balance - amount, after: c.balance }
      if (!amount) throw new Error("Summa noto'g'ri")
      if (amount < 0) {
        if (!isOwner(shopId)) throw new Error("Qarzni faqat do'kon egasi kamaytiradi")
        if (!note?.trim()) throw new Error('Tuzatish sababini yozing')
        if (c.balance + amount < 0) throw new Error("Qarz manfiy bo'lmaydi. Hozirgi qarz: " + money(Math.max(0, c.balance)) + " so'm")
      }
      const before = c.balance, row: LAdd = { id: aid ?? id(), shop_id: shopId, contact_id: contactId, amount, due_on: amount > 0 ? due || null : null, note: note?.trim() || null, who: me()?.name ?? null, at: now() }
      ;(db.adds ??= []).push(row); c.balance += amount
      act(shopId, 'qarz', (amount > 0 ? "Qarz qo'shildi: " : 'Qarz tuzatildi: ') + c.name + (row.note ? ` (${row.note})` : ''), amount)
      return { id: row.id, before, after: c.balance }
    }) },
    async setDue(shopId, cid, due) {
      const t = db.sales.find((s) => s.id === cid && s.shop_id === shopId) ?? (db.adds ?? []).find((a) => a.id === cid && a.shop_id === shopId)
      if (!t) throw new Error('Qarz topilmadi')
      const f = (v?: string | null) => (v ? v.split('-').reverse().join('.') : "yo'q")
      act(shopId, 'qarz', `${db.contacts.find((c) => c.id === t.contact_id)?.name ?? ''}: qaytarish kuni ${f(t.due_on)} → ${f(due)}`); t.due_on = due || null; save()
    },
    async debtBook(shopId, kind) {
      const open = new Set(db.contacts.filter((c) => c.shop_id === shopId && c.kind === kind && c.balance > 0).map((c) => c.id)), all = new Set(db.contacts.filter((c) => c.shop_id === shopId && c.kind === kind).map((c) => c.id))
      const credits: DebtCredit[] = []
      if (kind === 'customer') for (const s of db.sales) { const d = paysOf(s).debt; if (s.contact_id && open.has(s.contact_id) && d > 0 && !s.returned_at) credits.push({ id: s.id, contact_id: s.contact_id, at: s.created_at, amount: d, due_on: s.due_on ?? null, number: s.number, note: s.note ?? null, inst: !!db.installments?.some((i) => i.sale_id === s.id) }) }
      else for (const r of db.receipts) if (r.supplier_id && open.has(r.supplier_id) && !r.canceled_at && r.total > r.paid) credits.push({ id: r.id ?? r.at, contact_id: r.supplier_id, at: r.at, amount: r.total - r.paid, due_on: null, number: null, note: null, inst: false })
      for (const a of db.adds ?? []) if (open.has(a.contact_id) && a.amount > 0) credits.push({ id: a.id, contact_id: a.contact_id, at: a.at, amount: a.amount, due_on: a.due_on, number: null, note: a.note, inst: false })
      const last = new Map<string, { contact_id: string; at: string; amount: number }>()
      let paid = 0
      for (const p of db.payments) if (all.has(p.contact_id)) {
        if (p.kind !== 'refund' && tk(p.at) === tashkentToday()) paid += p.amount
        if (p.kind === 'pay' && !p.canceled_at && p.at > (last.get(p.contact_id)?.at ?? '')) last.set(p.contact_id, { contact_id: p.contact_id, at: p.at, amount: p.amount })
      }
      return { credits: credits.sort((a, b) => a.at.localeCompare(b.at)), last: [...last.values()], paid_today: paid }
    },
    async debtLedger(shopId, cid) {
      const out: LedgerRow[] = [], z = { total: null, paid: null, method: null, number: null, due_on: null, note: null, canceled: false, who: null, items: null }
      for (const s of db.sales) { const left = paysOf(s).debt, rr = s.returns ?? [], d = left + rr.reduce((a, r) => a + r.debt, 0); if (s.shop_id !== shopId || s.contact_id !== cid || d <= 0) continue
        const total = s.total + rr.reduce((a, r) => a + r.amount, 0)
        out.push({ ...z, id: s.id, kind: 'sale', at: s.created_at, delta: d, amount: d, total, paid: total - d, method: s.pay_method, number: s.number, due_on: s.due_on ?? null, note: s.note ?? null, canceled: !!s.returned_at, who: s.seller_name,
          items: s.items.map((i) => ({ ...i, qty: r3(i.qty + (i.returned ?? 0)), total: i.total + (i.returned_sum ?? 0) })) })
        for (const r of rr) if (r.debt > 0) out.push({ ...z, id: r.id, kind: 'return', at: r.at, delta: -r.debt, amount: r.debt, total: r.amount, number: s.number, note: r.items.map((i) => i.name).join(', ') })
        if (s.returned_at && left > 0) out.push({ ...z, id: s.id, kind: 'return', at: s.returned_at, delta: -left, amount: left, total: s.total, number: s.number }) }
      for (const r of db.receipts) if (r.shop_id === shopId && r.supplier_id === cid && r.total > r.paid) { const d = r.total - r.paid
        out.push({ ...z, id: r.id ?? r.at, kind: 'receipt', at: r.at, delta: d, amount: d, total: r.total, paid: r.paid, canceled: !!r.canceled_at, who: r.who ?? null, items: (r.items ?? []).map((i) => ({ name: i.name, unit: i.unit, qty: i.qty, price: i.buy_price, total: Math.round(i.qty * i.buy_price) })) })
        if (r.canceled_at) out.push({ ...z, id: r.id ?? r.at, kind: 'receipt_cancel', at: r.canceled_at, delta: -d, amount: d, total: r.total }) }
      for (const p of db.payments) if (p.shop_id === shopId && p.contact_id === cid) out.push({ ...z, id: p.id, kind: p.kind, at: p.at, delta: -p.amount, amount: p.amount, method: p.method, note: p.note ?? null, canceled: !!p.canceled_at, who: p.who ?? null })
      for (const a of db.adds ?? []) if (a.shop_id === shopId && a.contact_id === cid) out.push({ ...z, id: a.id, kind: 'add', at: a.at, delta: a.amount, amount: a.amount, due_on: a.due_on, note: a.note, who: a.who })
      return out.reverse().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 400)
    },
    async stockOut(shopId, rows, reason, note) { return tx(() => {
      net.need(shopId, 'stock')
      if (!reason.trim()) throw new Error('Sababini tanlang')
      if (!rows.length) throw new Error('Tovar tanlanmagan')
      let total = 0, nm = ''
      for (const r of rows) {
        const p = db.products.find((x) => x.id === r.product_id && x.shop_id === shopId); if (!p) throw new Error('Mahsulot topilmadi')
        if (!(r.qty > 0) || r.qty > p.stock) throw new Error(`${p.name} yetarli emas. Omborda: ${fmtQty(p.stock)}`)
        move(p, -r.qty); total += r.qty * p.buy_price; nm = p.name
        log(shopId, p, 'chiqim', -r.qty, p.buy_price, reason + (note?.trim() ? ': ' + note.trim() : ''))
      }
      act(shopId, 'ombor', `Chiqim (${reason}): ${rows.length === 1 ? nm : rows.length + ' ta tovar'}`, Math.round(total))
      return { items: rows.length, total: Math.round(total) }
    }) },
    async stockOuts(shopId) {
      return (db.logs ?? []).filter((l) => l.shop_id === shopId && l.kind === 'chiqim').reverse().slice(0, 200).map((l) => { const p = db.products.find((x) => x.id === l.product_id)
        return { id: l.id, product_id: l.product_id, name: p ? p.name + (p.size ? ' ' + p.size : '') : '—', unit: p?.unit ?? 'dona', qty: -l.delta, price: l.price, note: l.note, created_at: l.created_at } })
    },
    async dayReport(shopId, from, to) {
      const by = new Map<string, DayRow>(), own = (net.need(shopId, 'report'), net.can(shopId, 'profit')), f = from.toISOString(), t = to.toISOString()
      const at = (iso: string) => { const d = tk(iso); let r = by.get(d); if (!r) by.set(d, r = { day: d, revenue: 0, profit: 0, checks: 0, cash: 0, card: 0, debt: 0, off: 0, debt_in: 0, debt_out: 0, expenses: 0, loss: 0 }); return r }
      for (const s of db.sales) if (s.shop_id === shopId && !s.returned_at && s.created_at >= f && s.created_at < t) { const r = at(s.created_at), p = paysOf(s); r.revenue += s.total; r.profit! += s.total - (db.costs?.[s.id] ?? 0); r.checks++; r.cash += p.cash; r.card += p.card; r.debt += p.debt; r.off += s.discount ?? 0 }
      for (const p of db.payments) if (p.shop_id === shopId && p.at >= f && p.at < t) { const k = db.contacts.find((c) => c.id === p.contact_id)?.kind; if (k === 'customer') at(p.at).debt_in += p.amount; else if (k) at(p.at).debt_out += p.amount }
      for (const e of db.expenses ?? []) if (e.shop_id === shopId && e.created_at >= f && e.created_at < t) at(e.created_at).expenses! += e.amount
      for (const l of db.logs ?? []) if (l.shop_id === shopId && l.kind === 'chiqim' && l.created_at >= f && l.created_at < t) at(l.created_at).loss! += Math.round(-l.delta * (l.price ?? 0))
      return [...by.values()].map((r) => (own ? { ...r, profit: Math.round(r.profit!) } : { ...r, profit: null, expenses: null, loss: null })).sort((a, b) => a.day.localeCompare(b.day))
    },
    async activity(shopId, before) { return isOwner(shopId) ? (db.acts ?? []).filter((a) => a.shop_id === shopId && (!before || a.created_at < before)).reverse().slice(0, 100) : [] },
    async backup(shopId) {
      if (!isOwner(shopId)) throw new Error("Zaxira nusxani faqat do'kon egasi oladi")
      const own = <T extends { shop_id: string }>(l?: T[]) => (l ?? []).filter((x) => x.shop_id === shopId), s = shopOf(shopId)
      const ss = own(db.sales), hh = own(db.shifts), sid = new Set(ss.map((x) => x.id)), hid = new Set(hh.map((x) => x.id))
      return { manba: 'demo', costs: Object.fromEntries(Object.entries(db.costs ?? {}).filter(([k]) => sid.has(k))), cash_moves: (db.moves ?? []).filter((m) => hid.has(m.shift_id)), shop: { receipt_footer: s.receipt_footer, name: s.name, shop_type: s.shop_type, phone: s.phone, address: s.address, settings: s.settings }, products: own(db.products), contacts: own(db.contacts), sales: ss, receipts: own(db.receipts), debt_payments: own(db.payments),
        debt_adds: own(db.adds), installments: own(db.installments), expenses: own(db.expenses), shifts: hh, stock_counts: own(db.counts), stock_logs: own(db.logs), activity: own(db.acts), web_products: web.keep(shopId), web_store: db.web?.stores.find((x) => x.shop_id === shopId) ?? null, web_orders: (db.web?.orders ?? []).filter((x) => x.shop_id === shopId) }
    },
    async restore(shopId, data) { return tx(() => {
      if (!isOwner(shopId)) throw new Error("Nusxadan faqat do'kon egasi tiklaydi")
      if (data.manba !== 'demo') throw new Error("Bu nusxa bazaga ulangan saytdan olingan, namuna rejimida tiklanmaydi")
      const rows = <T extends object>(k: string) => { const l = data[k] ?? []; if (!Array.isArray(l) || l.some((x) => !x || typeof x !== 'object')) throw new Error("Nusxa fayli buzilgan: " + k); return (l as T[]).map((x) => ({ ...x, shop_id: shopId })) }
      const swap = <T extends { shop_id: string }>(cur: T[] | undefined, k: string) => [...(cur ?? []).filter((x) => x.shop_id !== shopId), ...rows<T>(k)]
      const hadS = new Set(db.sales.filter((x) => x.shop_id === shopId).map((x) => x.id)), hadH = new Set((db.shifts ?? []).filter((x) => x.shop_id === shopId).map((x) => x.id))
      db.products = swap(db.products, 'products'); db.contacts = swap(db.contacts, 'contacts'); db.sales = swap(db.sales, 'sales'); db.receipts = swap(db.receipts, 'receipts')
      db.payments = swap(db.payments, 'debt_payments'); db.adds = swap(db.adds, 'debt_adds'); db.installments = swap(db.installments, 'installments'); db.expenses = swap(db.expenses, 'expenses')
      db.shifts = swap(db.shifts, 'shifts'); db.counts = swap(db.counts, 'stock_counts'); db.logs = swap(db.logs, 'stock_logs')
      db.costs = { ...Object.fromEntries(Object.entries(db.costs ?? {}).filter(([k]) => !hadS.has(k))), ...(data.costs as Record<string, number> ?? {}) }
      db.moves = [...(db.moves ?? []).filter((m) => !hadH.has(m.shift_id)), ...((data.cash_moves as CashMove[] ?? []) as (CashMove & { shift_id: string })[])]
      // Faoliyat tarixi o'chirilmaydi: hozirgisi qoladi, nusxadagi yo'qlari qo'shiladi
      const has = new Set((db.acts ?? []).map((a) => a.id)); db.acts = [...(db.acts ?? []), ...rows<ActivityRow & { shop_id: string }>('activity').filter((a) => !has.has(a.id))].sort((a, b) => a.created_at.localeCompare(b.created_at))
      const sh = shopOf(shopId), d = (data.shop ?? {}) as Partial<Shop>
      for (const k of ['name', 'phone', 'address', 'receipt_footer', 'settings'] as const) if (d[k] !== undefined) (sh as unknown as Record<string, unknown>)[k] = d[k]
      web.back(shopId, data.web_products)
      db.nextNo[shopId] = Math.max(db.nextNo[shopId] ?? 1, ...db.sales.filter((x) => x.shop_id === shopId).map((x) => x.number + 1))
      act(shopId, 'zaxira', 'Zaxira nusxadan tiklandi' + (data.sana ? ': ' + String(data.sana).slice(0, 10).split('-').reverse().join('.') : ''))
      return { products: rows('products').length, contacts: rows('contacts').length, sales: rows('sales').length }
    }) },
    async sellInstallment(shopId, lines, contactId, down, downMethod, months, first, sid) {
      if (!contactId) throw new Error('Muddatli sotuvda mijozni tanlang')
      if (months < 1 || months > 36) throw new Error("Muddat 1 oydan 36 oygacha bo'lishi kerak")
      return tx(() => {
        const made = sid && db.installments?.find((x) => x.sale_id === sid)
        if (made) return { id: sid, number: made.sale_number ?? 0, total: made.total, monthly: made.monthly, rest: made.total - made.down }
        const r = sellLocal(shopId, lines, 'debt', contactId, null, { id: sid })
        if (down >= r.total) throw new Error("Boshlang'ich to'lov jami summadan kam bo'lishi kerak")
        if (down > 0) { const c = db.contacts.find((x) => x.id === contactId); if (c) c.balance -= down; db.payments.push(payRow(shopId, contactId, down, downMethod, 'pay', "Boshlang'ich to'lov, chek #" + r.number)) }
        const rest = r.total - down, monthly = Math.ceil(rest / months / 1000) * 1000
        ;(db.installments ??= []).push({ id: id(), shop_id: shopId, contact_id: contactId, sale_id: r.id, sale_number: r.number, total: r.total, down, months, monthly, start_date: first, paid: 0, created_at: now(), closed_at: null })
        return { id: r.id, number: r.number, total: r.total, monthly, rest }
      })
    },
    async installments(shopId, contactId) {
      return (db.installments ?? []).filter((x) => x.shop_id === shopId && (contactId ? x.contact_id === contactId : !x.closed_at))
        .map((x) => ({ ...x, contact_name: db.contacts.find((c) => c.id === x.contact_id)?.name ?? null }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async history(shopId, c) {
      const out = db.payments.filter((p) => p.shop_id === shopId && p.contact_id === c.id).map((p) => ({ at: p.at, text: "To'lov, " + (p.method === 'card' ? 'karta' : 'naqd'), amount: -p.amount }))
      if (c.kind === 'customer') out.push(...db.sales.filter((s) => s.contact_id === c.id && paysOf(s).debt > 0).map((s) => ({ at: s.created_at, text: 'Qarzga xarid, chek #' + s.number + (s.returned_at ? ' (qaytarilgan)' : ''), amount: s.returned_at ? 0 : paysOf(s).debt })))
      else out.push(...db.receipts.filter((r) => r.supplier_id === c.id && !r.canceled_at).map((r) => ({ at: r.at, text: 'Tovar keldi', amount: r.total - r.paid })))
      return out.sort((a, b) => b.at.localeCompare(a.at))
    },

    async v2Customers(shopId) {
      const nowMs = Date.now()
      const tday = (t: number) => Math.floor((t + 5 * 3600000) / 86400000) // Toshkent kuni
      return db.contacts.filter((c) => c.shop_id === shopId && c.kind === 'customer').map((c) => {
        const ss = db.sales.filter((s) => s.shop_id === shopId && s.contact_id === c.id && !s.returned_at)
        const times = ss.map((s) => Date.parse(s.created_at))
        const last = times.length ? Math.max(...times) : 0
        const first = times.length ? Math.min(...times) : nowMs
        return { id: c.id, name: c.name, phone: c.phone, visits: ss.length, spent: ss.reduce((a, s) => a + s.total, 0), last: last ? tday(nowMs) - tday(last) : 999, since: new Date(first).toISOString().slice(0, 10), debt: c.balance, bonus: c.bonus ?? 0 }
      })
    },
    async v2Staff(shopId, from, to) {
      // Faol xodimlar savdosi bo'lmasa ham ko'rinadi (bazadagi v2_staff kabi)
      const by = new Map<string, StaffStat>()
      for (const m of db.members) if (m.shop_id === shopId && m.active) {
        const name = db.users.find((u) => u.id === m.user_id)?.name ?? m.full_name ?? 'Xodim'
        by.set(name, { name, role: jobName(m.role, m.job), sales: 0, checks: 0, items: 0, off: 0, back: 0 })
      }
      for (const s of db.sales) {
        const t = Date.parse(s.created_at)
        if (s.shop_id !== shopId || t < from.getTime() || t >= to.getTime()) continue
        const name = s.seller_name ?? 'Xodim'
        const r = by.get(name) ?? { name, role: 'Sotuvchi', sales: 0, checks: 0, items: 0, off: 0, back: 0 }
        if (s.returned_at) r.back += 1
        else { r.sales += s.total; r.checks += 1; r.off += s.discount ?? 0; r.items += (s.items ?? []).reduce((a, i) => a + i.qty, 0) }
        by.set(name, r)
      }
      return [...by.values()].sort((a, b) => b.sales - a.sales)
    },
    async v2Heat(shopId, from, to) {
      const cells = new Map<string, HeatCell>()
      for (const s of db.sales) {
        const t = Date.parse(s.created_at)
        if (s.shop_id !== shopId || s.returned_at || t < from.getTime() || t >= to.getTime()) continue
        const d = new Date(t + 5 * 3600000) // Toshkent vaqti (UTC+5)
        const dow = (d.getUTCDay() + 6) % 7 // 0 = dushanba
        const hour = d.getUTCHours()
        const k = dow + '-' + hour
        const c = cells.get(k) ?? { dow, hour, count: 0 }
        c.count += 1; cells.set(k, c)
      }
      return [...cells.values()]
    },
    async payInfo() { const p = db.pay ?? { p1: 15, p2: 25, p3: 40, rate: 0 }; return { ...p } },
    async requestPay(shopId, plan, months, photo) {
      if (shopOf(shopId).parent_id) throw new Error("To'lov bosh do'kondan qilinadi")
      if ((db.requests ?? []).some((r) => r.shop_id === shopId && r.kind === 'pay' && r.status === 'pending')) throw new Error('Chek allaqachon yuborilgan. Admin javobini kuting')
      const i = await this.payInfo(), sum = planSum([i.p1, i.p2, i.p3][plan - 1], months, i.rate)
      if (sum <= 0) throw new Error("Narx hali belgilanmagan. Admin bilan bog'laning")
      const url = await this.uploadPhoto(shopId, new File([photo], 'chek.jpg', { type: 'image/jpeg' }))
      ;(db.requests ??= []).unshift({ id: id(), shop_id: shopId, kind: 'pay', plan, sum, photo: url, amount: months, note: null, status: 'pending', created_at: now() }); save()
    },
    async payPhoto(path) { return path },
    async tgChats() { return [] },
    async tgNewCode() { throw new Error('Telegram namuna rejimida ulanmaydi') },
    async tgRemove() {},
    async tgTest() { throw new Error('Telegram namuna rejimida ulanmaydi') },
    async aiLog(shopId, what, who) { (db.aiLogs ??= []).unshift({ id: id(), shop_id: shopId, what, who, created_at: now() }); save() },
    async aiLogs(shopId) { return (db.aiLogs ?? []).filter((l) => l.shop_id === shopId && tk(l.created_at) === tashkentToday()) },


    async adminSetSettings(p) { if (Math.min(p.p1, p.p2, p.p3) <= 0) throw new Error('Narxlarni kiriting'); db.pay = { ...db.pay, ...p }; save() },
    async isAdmin() { return localStorage.getItem('ombor-demo-admin') === '1' }, // faqat namuna rejimida sinash uchun
    async adminShops() {
      const sum = (sid: string, days: number) => { const from = Date.parse(tashkentToday()) - 5 * 3600000 - (days - 1) * 86400000, l = db.sales.filter((x) => x.shop_id === sid && !x.returned_at && Date.parse(x.created_at) >= from); return { n: l.length, t: l.reduce((a, x) => a + x.total, 0) } }
      return db.shops.map((s) => ({ ...s, today_total: sum(s.id, 1).t, today_count: sum(s.id, 1).n, month_total: sum(s.id, 30).t, products: db.products.filter((p) => p.shop_id === s.id && !p.archived).length,
        last_seen: db.devices.filter((d) => d.shop_id === s.id).map((d) => d.last_seen).sort().pop() ?? null, device_count: db.devices.filter((d) => d.shop_id === s.id).length, parent_name: db.shops.find((x) => x.id === s.parent_id)?.name ?? null,
        owner_phone: db.members.find((m) => m.shop_id === s.id && m.role === 'owner')?.phone ?? null }))
    },
    async requestMore(shopId, kind, amount, note) {
      if ((db.requests ?? []).some((r) => r.shop_id === shopId && r.kind === kind && r.status === 'pending')) throw new Error("So'rov allaqachon yuborilgan. Admin javobini kuting")
      ;(db.requests ??= []).unshift({ id: id(), shop_id: shopId, kind, amount, note, status: 'pending', created_at: now() }); save()
    },
    async myRequests(shopId) { return (db.requests ?? []).filter((r) => r.shop_id === shopId) },
    async adminRequests() { return (db.requests ?? []).map((r) => ({ ...r, shop_name: db.shops.find((s) => s.id === r.shop_id)?.name ?? '', owner_phone: db.members.find((m) => m.shop_id === r.shop_id && m.role === 'owner')?.phone ?? null })) },
    async adminDecide(rid, ok, reason) {
      const r = (db.requests ?? []).find((x) => x.id === rid); if (!r || r.status !== 'pending') throw new Error("So'rov topilmadi yoki allaqachon ko'rib chiqilgan")
      const s = db.shops.find((x) => x.id === r.shop_id)
      if (r.kind === 'web') web.decide(r, ok, reason)
      else if (ok && s) {
        if (r.kind === 'device') s.device_limit += r.amount
        else if (r.kind === 'plan') s.plan = Math.min(3, Math.max(s.plan ?? 1, r.amount))
        else if (r.kind === 'ai') s.ai_until = plusMonths(s.ai_until, r.amount)
        else { if (r.kind === 'pay') { s.plan = r.plan ?? s.plan; s.trial_from = null } s.paid_until = plusMonths(s.paid_until, r.amount); s.blocked = false }
        syncBranches(s)
      }
      r.status = ok ? 'approved' : 'rejected'; r.reason = reason?.trim() || null; r.decided_at = now(); save()
    },
    async adminSetAi(shopId, until) { const s = shopOf(shopId); s.ai_until = until; syncBranches(s); save() },
    async adminUpdateShop(shopId, p) {
      const s = shopOf(shopId)
      if (p.plan) { if (p.plan !== s.plan) s.trial_from = null; s.plan = p.plan }
      if (p.device_limit) s.device_limit = Math.max(1, p.device_limit)
      if (p.paid_until) s.paid_until = p.paid_until
      if (p.note != null) s.admin_note = p.note || null
      syncBranches(s); save()
    },
    async adminCodes() { return [...(db.codes ?? [])].reverse() },
    async adminDeleteCode(code) { db.codes = (db.codes ?? []).filter((c) => c.code !== code || c.used_at); save() },
    async adminMakeCode(months) {
      const h = () => Math.random().toString(16).slice(2, 6).padEnd(4, '0').toUpperCase(), code = `OMB-${h()}-${h()}`
      ;(db.codes ??= []).push({ code, months, created_at: now(), used_at: null, shop_name: null }); save(); return code
    },
    async adminExtend(shopId, months) { const s = shopOf(shopId); s.paid_until = plusMonths(s.paid_until, months); s.blocked = false; syncBranches(s); save() },
    async adminBlock(shopId, blocked) { const s = shopOf(shopId); s.blocked = blocked; syncBranches(s); save() },
    async adminAddDeviceSlot(shopId, count) { const s = db.shops.find((x) => x.id === shopId); if (s) s.device_limit = Math.max(1, s.device_limit + count); save() },
  }
  return out
}

// Namuna rejimidagi yordamchi: internetsiz, shu brauzerdagi haqiqiy raqamlardan javob beradi. Haqiqiy AI baza ulangach ishlaydi.
async function localAi(a: Api, shopId: string, text: string, media: boolean, owner: boolean): Promise<import('./types').AiReply> {
  const left = 100, q = text.toLowerCase().replace(/[‘’`ʻ]/g, "'")
  if (media) return { left, text: "Namuna rejimida rasm va ovoz o'qilmaydi. Buyruqni yozib yuboring." }
  const num = (s: string) => Math.round(Number(s.replace(/\s/g, '').replace(',', '.')))
  const amt = (s: string) => { const m = s.match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(ming|mln|million)?/); return m ? Math.round(Number(m[1].replace(/\s/g, '').replace(',', '.')) * (m[2] === 'ming' ? 1000 : m[2] ? 1000000 : 1)) : 0 }
  if (/keldi|kirim/.test(q)) {
    const items = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(ta|dona|kg)\s+([^,\d][^,]*?)\s+(\d[\d\s]*)\s*(ming)?\s*(?:so'm)?dan/gi)].map((m) => ({ name: m[3].trim(), qty: Number(m[1].replace(',', '.')), unit: m[2].toLowerCase() === 'kg' ? 'kg' : 'dona', buy: num(m[4]) * (m[5] ? 1000 : 1), sell: null }))
    return items.length ? { left, text: `${items.length} ta tovarni ajratdim, tekshirib saqlang.`, receive: { supplier: null, items } } : { left, text: 'Shunday yozing: "20 ta Coca-Cola 10 500 dan, 12 ta Fanta 10 mingdan keldi"' }
  }
  const price = text.match(/^(.+?)\s+narxini\s+(.+?)\s*(?:so'm)?\s*(?:ga|qil|qilib)/i)
  if (price) return { left, text: "Narxni o'zgartirish tayyor.", action: { kind: 'price', name: price[1].trim(), amount: amt(price[2]) } }
  const debt = text.match(/^(\S+(?:\s\S+)?)\s+(\d.*?)\s*(?:so'm)?\s*qarzini\s+(?:berdi|to'ladi)/i)
  if (debt) return { left, text: "Qarz to'lovi tayyor.", action: { kind: 'debt', name: debt[1].trim(), amount: amt(debt[2]), method: /karta/.test(q) ? 'card' : 'cash' } }
  if (/xarajat|ijara|to'ladim/.test(q) && amt(q)) return { left, text: 'Xarajat tayyor.', action: { kind: 'exp', amount: amt(q), name: /ijara/.test(q) ? 'Ijara' : /svet|gaz|suv/.test(q) ? 'Svet, gaz, suv' : 'Boshqa', note: text } }
  if (/buyurtma/.test(q)) return { left, text: "Tugayotgan tovarlar bo'yicha ro'yxat tuzdim.", action: { kind: 'order' } }
  const day0 = new Date(Date.parse(tashkentToday()) - 5 * 3600000)
  if (/foyda|savdo|sotildi|bugun/.test(q)) {
    const r = await a.profitReport(shopId, day0, new Date())
    return { left, text: `Bugun **${r.count} ta chek**, savdo **${money(r.revenue)} so'm**.` + (owner ? `\nTovardan foyda: **${money(r.profit)} so'm**, xarajat: ${money(r.expenses)} so'm.` : '') + (r.items.length ? '\n\nKo\'p sotilgan:\n' + r.items.slice(0, 5).map((i) => `- ${i.name}: ${fmtQty(i.qty, i.unit)}`).join('\n') : '') }
  }
  if (/qarz/.test(q)) {
    const c = (await a.contacts(shopId, 'customer')).filter((x) => x.balance > 0)
    return { left, text: c.length ? `Jami qarz: **${money(c.reduce((s, x) => s + x.balance, 0))} so'm**.\n` + c.slice(0, 8).map((x) => `- ${x.name}: ${money(x.balance)}`).join('\n') : "Hozir hech kim qarzdor emas." }
  }
  if (/tuga|qoldi|kam|sotilma/.test(q)) {
    const st = await a.productStats(shopId, 30), l = /sotilma/.test(q) ? st.filter((p) => p.stock > 0 && !p.sold) : st.filter((p) => p.stock <= p.min_stock)
    return { left, text: l.length ? l.slice(0, 10).map((p) => `- **${p.name}**: ${fmtQty(p.stock, p.unit)} qoldi`).join('\n') : /sotilma/.test(q) ? "30 kundan beri sotilmagan tovar yo'q." : "Kam qolgan tovar yo'q." }
  }
  return { left, text: "Bu namuna rejimi: savdo, foyda, qarz va qoldiq haqida so'rashingiz mumkin. To'liq AI sayt bazaga ulangach ishlaydi." }
}

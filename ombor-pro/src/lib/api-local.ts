// Namuna rejimi: Supabase ulanmaguncha ilova shu brauzerning xotirasida ishlaydi.
import type { Api } from './api'
import type { Contact, Installment, Device, Expense, Member, Product, Sale, Shop, StockLog, ShopRequest, User, HeatCell, StaffStat } from './types'
import { phoneDigits } from './format'
import { CUSTOMERS } from '../v2/demo'

interface Db {
  installments?: (Installment & { shop_id: string })[]
  users: (User & { password: string })[]
  session: string | null
  shops: Shop[]
  members: (Member & { shop_id: string })[]
  products: (Product & { shop_id: string })[]
  contacts: (Contact & { shop_id: string })[]
  sales: (Sale & { shop_id: string; contact_id: string | null })[]
  payments: { shop_id: string; contact_id: string; amount: number; method: string; at: string }[]
  receipts: { shop_id: string; supplier_id: string | null; total: number; paid: number; at: string; items?: { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }[] }[]
  devices: (Device & { shop_id: string })[]
  logs?: (StockLog & { shop_id: string; product_id: string })[]
  expenses?: (Expense & { shop_id: string })[]
  costs?: Record<string, number>
  requests?: ShopRequest[]
  nextNo: Record<string, number>
}

const KEY = 'ombor-pro-demo'
const id = () => crypto.randomUUID()
const now = () => new Date().toISOString()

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

export function createLocalApi(): Api {
  const load = (): Db => { try { return JSON.parse(localStorage.getItem(KEY) || '') as Db } catch { return seed() } }
  let db = load()
  const save = () => localStorage.setItem(KEY, JSON.stringify(db))
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((f) => f())
  const me = () => db.users.find((u) => u.id === db.session) ?? null
  const log = (shopId: string, p: Product, kind: StockLog['kind'], delta: number, price: number | null, note: string | null) => {
    (db.logs ??= []).push({ id: id(), shop_id: shopId, product_id: p.id, kind, delta, stock_after: p.stock, price, note, created_at: now() })
  }
  const need = () => { const u = me(); if (!u) throw new Error('Avval tizimga kiring'); return u }

  return {
    mode: 'demo',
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
    onAuthChange(cb) { listeners.add(cb); return () => { listeners.delete(cb) } },

    async myMembership() {
      const u = me(); if (!u) return null
      const m = db.members.find((x) => x.user_id === u.id && x.active)
      const shop = m && db.shops.find((s) => s.id === m.shop_id)
      return m && shop ? { role: m.role, shop } : null
    },
    async createShop(name, type, code, ownerName, phone) {
      const u = need()
      if (!/^OMB-/i.test(code.trim())) throw new Error("Aktivatsiya kodi noto'g'ri. Namuna rejimida OMB-TEST-0001 ni kiriting")
      const shop: Shop = { id: id(), name, shop_type: type, phone, address: null, device_limit: 3,
        paid_until: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), blocked: false, receipt_footer: 'Xaridingiz uchun rahmat!', ai_until: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), plan: Number(localStorage.getItem('ombor-demo-plan') || 2) }
      db.shops.push(shop)
      db.members.push({ shop_id: shop.id, user_id: u.id, role: 'owner', full_name: ownerName, phone, active: true })
      db.products.push(...demoProducts(shop.id, type))
      if (type === 'tel') { shop.usd_rate = 12850; for (const p of db.products.filter((x) => x.shop_id === shop.id)) { const us = Number(p.attrs?.usd_sell) || 0, ub = Number(p.attrs?.usd_buy) || 0; if (us) p.sell_price = Math.ceil(us * 12850 / 1000) * 1000; if (ub) p.buy_price = Math.round(ub * 12850) } }
      db.contacts.push(
        { id: id(), shop_id: shop.id, kind: 'customer', name: 'Aziza Rahimova', phone: '+998903112245', balance: 450000 },
        { id: id(), shop_id: shop.id, kind: 'supplier', name: 'Tekstil Savdo MChJ', phone: '+998712004567', balance: 1200000 },
      )
      demoHistory(db, shop.id, u.name)
      save(); emit()
    },
    async updateShop(shopId, patch) { const s = db.shops.find((x) => x.id === shopId); if (s) Object.assign(s, patch); save() },
    async aiUsedToday() { return 3 },
    async aiChat(_shopId, messages, media) {
      // Namuna rejimi: haqiqiy AI oynasini sinash uchun soxta javob
      await new Promise((r) => setTimeout(r, 700))
      const q = messages[messages.length - 1].text.toLowerCase()
      if (media || q.includes('keldi')) return { left: 96, heard: media?.mime.startsWith('audio') ? "20 ta Coca-Cola 10 500 dan, 12 ta Fanta 10 mingdan keldi, Baraka Savdodan" : null,
        text: media?.mime.startsWith('image') ? "Yuk xatini o'qidim: 4 ta tovar. Sariq joylarni tekshirib saqlang." : "3 ta tovarni ajratdim, tekshirib saqlang.",
        receive: { supplier: 'Baraka Savdo', items: [
          { name: 'Coca-Cola 1,5 l', qty: 20, unit: 'dona', buy: 10500, sell: null },
          { name: 'Fanta 1,5 l', qty: 12, unit: 'dona', buy: 10000, sell: 12500 },
          { name: 'Pepsi 2 l', qty: 12, unit: 'dona', buy: 13500, sell: null },
          ...(media?.mime.startsWith('image') ? [{ name: 'Suv Hydrolife 1,5 l', qty: 24, unit: 'dona', buy: 2800, sell: 4000 }] : []),
        ] } }
      if (q.includes('xato')) throw new Error('Bugungi AI savollar chegarasi tugadi (100 ta). Ertaga yana ishlaydi')
      return { left: 97, text: q.includes('foyda')
        ? "Bugun soat 19:10 gacha **14 ta chek**, savdo **1 250 000 so'm**.\nTovardan foyda: **218 500 so'm** (17% ustama).\n\nEng ko'p foyda keltirgan tovarlar:\n- Coca-Cola 1,5 l: 46 ta, +115 000 so'm\n- Shakar: 12 kg, +30 000 so'm\n\nKechagi shu vaqtdan **12% ko'p**."
        : "Kam qolgan tovarlar:\n- **Shakar**: 3 kg qoldi, kuniga ~6 kg sotilyapti. **50 kg** buyurtma qiling.\n- **Sut 1 l**: 5 ta qoldi. **60 ta** oling.\n\nBuyurtmani Mahsulotlar → Tovar qabul qilish bo'limida kiritasiz." }
    },
    async syncUsd(shopId) {
      // Namuna rejimi: Markaziy bank kursi o'rniga taxminiy qiymat
      const s = db.shops.find((x) => x.id === shopId)!
      const cbu = 12034.56
      if (s.usd_auto === undefined) s.usd_auto = true
      let changed = 0
      if (s.usd_auto) { const nr = Math.round(cbu + (s.usd_markup ?? 0)); if (s.usd_rate !== nr) { changed = await this.setUsdRate(shopId, nr); s.usd_auto = true; s.usd_updated_at = now(); save() } }
      const hist = [11968.2, 11985.4, 12002.9, 11994.1, 12010.7, 12021.3, cbu].map((v, i) => ({ d: new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10), v }))
      return { cbu, date: new Date().toLocaleDateString('ru-RU'), rate: s.usd_rate ?? 0, auto: !!s.usd_auto, markup: s.usd_markup ?? 0, changed, hist }
    },
    async setUsdMode(shopId, auto, markup) { const s = db.shops.find((x) => x.id === shopId)!; s.usd_auto = auto; s.usd_markup = markup; save(); return this.syncUsd(shopId) },
    async setUsdRate(shopId, rate) {
      const s = db.shops.find((x) => x.id === shopId); if (s) s.usd_rate = rate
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
    async addSeller(shopId, phone) {
      const u = db.users.find((x) => phoneDigits(x.phone) === phoneDigits(phone))
      if (!u) throw new Error("Bu raqam bilan ro'yxatdan o'tgan foydalanuvchi topilmadi")
      if (!db.members.some((m) => m.shop_id === shopId && m.user_id === u.id))
        db.members.push({ shop_id: shopId, user_id: u.id, role: 'seller', full_name: u.name, phone: u.phone, active: true })
      save(); return u.name
    },
    async setMemberActive(shopId, userId, active) {
      const m = db.members.find((x) => x.shop_id === shopId && x.user_id === userId); if (m) m.active = active; save()
    },

    async products(shopId) { return db.products.filter((p) => p.shop_id === shopId).sort((a, b) => a.name.localeCompare(b.name)) },
    async saveProduct(shopId, p) {
      const ex = p.id ? db.products.find((x) => x.id === p.id) : undefined
      if (ex) { const before = ex.stock; Object.assign(ex, p, { is_weighed: (p.unit ?? ex.unit) === 'kg' }); if (ex.stock !== before) log(shopId, ex, 'tuzatish', ex.stock - before, null, null); save(); return ex }
      const np = { id: id(), shop_id: shopId, barcode: null, category: null, unit: 'dona', buy_price: 0, sell_price: 0, stock: 0, min_stock: 0, photo_url: null, size: null, color: null, ...p, is_weighed: (p.unit ?? 'dona') === 'kg' } as Product & { shop_id: string }
      db.products.push(np); save(); return np
    },
    async archiveProduct(_s, pid) { db.products = db.products.filter((p) => p.id !== pid); save() },
    async uploadPhoto(_s, file) {
      return await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file) })
    },
    async receive(shopId, rows, supplierId, paid) {
      let total = 0
      const items: { id: string; product_id: string; name: string; unit: string; qty: number; buy_price: number }[] = []
      for (const r of rows) {
        let p = r.product_id ? db.products.find((x) => x.id === r.product_id) : undefined
        if (!p) {
          p = { id: id(), shop_id: shopId, name: r.name, barcode: r.barcode || null, category: r.category || null, unit: r.unit, is_weighed: r.unit === 'kg',
            buy_price: r.buy, sell_price: r.sell, stock: 0, min_stock: 0, photo_url: r.photo_url ?? null, size: r.size || null, color: r.color || null,
            attrs: r.attrs ?? {}, expires_on: r.expires_on || null }
          db.products.push(p)
        } else {
          if (r.buy) p.buy_price = r.buy
          if (r.sell) p.sell_price = r.sell
          if (r.photo_url) p.photo_url = r.photo_url
          if (!p.category && r.category) p.category = r.category
          if (r.attrs) p.attrs = { ...(p.attrs ?? {}), ...r.attrs }
          if (r.expires_on) p.expires_on = !p.expires_on || p.stock <= 0 ? r.expires_on : (r.expires_on < p.expires_on ? r.expires_on : p.expires_on)
        }
        p.stock += r.qty; total += r.qty * r.buy
        items.push({ id: id(), product_id: p.id, name: p.name + (p.size ? ' ' + p.size : ''), unit: p.unit, qty: r.qty, buy_price: r.buy })
        log(shopId, p, 'kirim', r.qty, r.buy, null)
      }
      db.receipts.push({ shop_id: shopId, supplier_id: supplierId, total, paid, at: now(), items })
      if (supplierId) { const c = db.contacts.find((x) => x.id === supplierId); if (c) c.balance += total - paid }
      save()
    },

    async sell(shopId, lines, method, contactId, given) {
      if (method === 'debt' && !contactId) throw new Error('Qarzga sotishda mijozni tanlang')
      const no = (db.nextNo[shopId] ?? 1); db.nextNo[shopId] = no + 1
      const items = lines.map((l) => ({ name: l.product.name, unit: l.product.unit, qty: l.qty, price: l.price, total: Math.round(l.qty * l.price) }))
      const total = items.reduce((a, i) => a + i.total, 0)
      let cost = 0
      for (const l of lines) { const p = db.products.find((x) => x.id === l.product.id); if (p) { p.stock -= l.qty; cost += l.qty * p.buy_price; log(shopId, p, 'sotuv', -l.qty, l.price, 'Chek #' + no) } }
      const c = contactId ? db.contacts.find((x) => x.id === contactId) : undefined
      if (method === 'debt' && c) c.balance += total
      db.sales.push({ id: id(), shop_id: shopId, number: no, pay_method: method, total, given, created_at: now(), contact_id: contactId, contact_name: c?.name ?? null, seller_name: me()?.name ?? null, items })
      const sid = db.sales[db.sales.length - 1].id; (db.costs ??= {})[sid] = cost
      save(); return { number: no, total }
    },
    async sales(shopId, day) {
      return db.sales.filter((s) => s.shop_id === shopId && s.created_at.slice(0, 10) === day).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async todayStats(shopId) {
      const d = new Date().toISOString().slice(0, 10)
      const s = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at && x.created_at.slice(0, 10) === d)
      return { total: s.reduce((a, x) => a + x.total, 0), count: s.length }
    },

    async returnSale(saleId) {
      const s = db.sales.find((x) => x.id === saleId); if (!s || s.returned_at) throw new Error('Bu chek allaqachon qaytarilgan')
      for (const i of s.items) { const p = db.products.find((x) => x.shop_id === s.shop_id && x.name === i.name); if (p) { p.stock += i.qty; log(s.shop_id, p, 'qaytdi', i.qty, i.price, 'Chek #' + s.number + ' qaytarildi') } }
      if (s.pay_method === 'debt' && s.contact_id) {
        const c = db.contacts.find((x) => x.id === s.contact_id); const inst = (db.installments ?? []).find((x) => x.sale_id === s.id)
        if (c) c.balance -= inst ? inst.total - inst.down - inst.paid : s.total
        if (inst) inst.closed_at = now()
      }
      s.returned_at = now(); save()
    },
    async receiptsList(shopId) {
      return db.receipts.filter((r) => r.shop_id === shopId).map((r, i) => ({ id: String(i), created_at: r.at, total: r.total, paid: r.paid, canceled_at: null,
        supplier_name: db.contacts.find((c) => c.id === r.supplier_id)?.name ?? null, items: r.items ?? [] })).reverse()
    },
    async receiptUpdateItem() { throw new Error("Namuna rejimida kirimni tahrirlab bo'lmaydi") },
    async receiptCancel() { throw new Error("Namuna rejimida kirimni bekor qilib bo'lmaydi") },

    async productHistory(shopId, pid) {
      return (db.logs ?? []).filter((l) => l.shop_id === shopId && l.product_id === pid).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async productStats(shopId, days) {
      const from = Date.now() - days * 86400000
      const ss = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at)
      return db.products.filter((p) => p.shop_id === shopId).map((p) => {
        let sold = 0, revenue = 0, last: string | null = null, ever: string | null = null
        for (const s of ss) for (const i of s.items) if (i.name === p.name) {
          if (!ever || s.created_at > ever) ever = s.created_at
          if (Date.parse(s.created_at) >= from) { sold += i.qty; revenue += i.total; if (!last || s.created_at > last) last = s.created_at }
        }
        return { id: p.id, name: p.name, unit: p.unit, stock: p.stock, min_stock: p.min_stock, sell_price: p.sell_price, buy_price: p.buy_price, photo_url: p.photo_url,
          sold, revenue, profit: Math.round(revenue - sold * p.buy_price), last_sold: last, last_sold_ever: ever }
      })
    },
    async profitReport(shopId, from, to) {
      const ss = db.sales.filter((x) => x.shop_id === shopId && !x.returned_at && new Date(x.created_at) >= from && new Date(x.created_at) < to)
      const map = new Map<string, { name: string; unit: string; qty: number; revenue: number; cost: number; profit: number }>()
      let cost = 0
      for (const s of ss) {
        const c = db.costs?.[s.id] ?? 0; cost += c
        const share = s.total ? c / s.total : 0
        for (const i of s.items) {
          const m = map.get(i.name) ?? { name: i.name, unit: i.unit, qty: 0, revenue: 0, cost: 0, profit: 0 }
          m.qty += i.qty; m.revenue += i.total; m.cost += Math.round(i.total * share); m.profit = m.revenue - m.cost; map.set(i.name, m)
        }
      }
      const revenue = ss.reduce((a, x) => a + x.total, 0)
      const expenses = (db.expenses ?? []).filter((e) => e.shop_id === shopId && new Date(e.created_at) >= from && new Date(e.created_at) < to).reduce((a, e) => a + e.amount, 0)
      return { revenue, cost: Math.round(cost), profit: revenue - Math.round(cost), expenses, net: revenue - Math.round(cost) - expenses, count: ss.length, items: [...map.values()].sort((a, b) => b.profit - a.profit) }
    },
    async expenses(shopId, from, to) {
      return (db.expenses ?? []).filter((e) => e.shop_id === shopId && new Date(e.created_at) >= from && new Date(e.created_at) < to).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async addExpense(shopId, amount, category, note) {
      (db.expenses ??= []).push({ id: id(), shop_id: shopId, amount, category, note, created_at: now() }); save()
    },
    async deleteExpense(_s, eid) { db.expenses = (db.expenses ?? []).filter((e) => e.id !== eid); save() },

    async contacts(shopId, kind) { return db.contacts.filter((c) => c.shop_id === shopId && c.kind === kind).sort((a, b) => b.balance - a.balance) },
    async saveContact(shopId, c) {
      const ex = c.id ? db.contacts.find((x) => x.id === c.id) : undefined
      if (ex) { Object.assign(ex, c); save(); return ex }
      const nc = { id: id(), shop_id: shopId, balance: 0, ...c }; db.contacts.push(nc); save(); return nc
    },
    async payDebt(shopId, contactId, amount, method) {
      if (amount <= 0) throw new Error("Summa noto'g'ri")
      const c = db.contacts.find((x) => x.id === contactId); if (c) c.balance -= amount
      db.payments.push({ shop_id: shopId, contact_id: contactId, amount, method, at: now() })
      // muddatli jadvallarga eskisidan boshlab taqsimlanadi
      let left = amount
      for (const i of (db.installments ??= []).filter((x) => x.shop_id === shopId && x.contact_id === contactId && !x.closed_at).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
        if (left <= 0) break
        const take = Math.min(left, i.total - i.down - i.paid); i.paid += take; left -= take
        if (i.paid >= i.total - i.down) i.closed_at = now()
      }
      save()
    },
    async sellInstallment(shopId, lines, contactId, down, downMethod, months, first) {
      if (!contactId) throw new Error('Muddatli sotuvda mijozni tanlang')
      if (months < 1 || months > 36) throw new Error("Muddat 1 oydan 36 oygacha bo'lishi kerak")
      const total = lines.reduce((a, l) => a + Math.round(l.qty * l.price), 0)
      if (down >= total) throw new Error("Boshlang'ich to'lov jami summadan kam bo'lishi kerak")
      const r = await this.sell(shopId, lines, 'debt', contactId, null)
      const sale = db.sales[db.sales.length - 1]
      if (down > 0) { const c = db.contacts.find((x) => x.id === contactId); if (c) c.balance -= down; db.payments.push({ shop_id: shopId, contact_id: contactId, amount: down, method: downMethod, at: now() }) }
      const rest = r.total - down, monthly = Math.ceil(rest / months / 1000) * 1000
      ;(db.installments ??= []).push({ id: id(), shop_id: shopId, contact_id: contactId, sale_id: sale.id, sale_number: sale.number, total: r.total, down, months, monthly, start_date: first, paid: 0, created_at: now(), closed_at: null })
      save(); return { ...r, monthly, rest }
    },
    async installments(shopId, contactId) {
      return (db.installments ?? []).filter((x) => x.shop_id === shopId && (contactId ? x.contact_id === contactId : !x.closed_at))
        .map((x) => ({ ...x, contact_name: db.contacts.find((c) => c.id === x.contact_id)?.name ?? null }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async history(shopId, c) {
      const out = db.payments.filter((p) => p.shop_id === shopId && p.contact_id === c.id).map((p) => ({ at: p.at, text: "To'lov, " + (p.method === 'card' ? 'karta' : 'naqd'), amount: -p.amount }))
      if (c.kind === 'customer') out.push(...db.sales.filter((s) => s.contact_id === c.id && s.pay_method === 'debt').map((s) => ({ at: s.created_at, text: 'Qarzga xarid, chek #' + s.number, amount: s.total })))
      else out.push(...db.receipts.filter((r) => r.supplier_id === c.id).map((r) => ({ at: r.at, text: 'Tovar keldi', amount: r.total - r.paid })))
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
        return { id: c.id, name: c.name, phone: c.phone, visits: ss.length, spent: ss.reduce((a, s) => a + s.total, 0), last: last ? tday(nowMs) - tday(last) : 999, since: new Date(first).toISOString().slice(0, 10), debt: c.balance }
      })
    },
    async v2Staff(shopId, from, to) {
      // Faol xodimlar savdosi bo'lmasa ham ko'rinadi (bazadagi v2_staff kabi)
      const by = new Map<string, StaffStat>()
      for (const m of db.members) if (m.shop_id === shopId && m.active) {
        const name = db.users.find((u) => u.id === m.user_id)?.name ?? m.full_name ?? 'Xodim'
        by.set(name, { name, role: m.role === 'owner' ? "Do'kon egasi" : 'Sotuvchi', sales: 0, checks: 0, items: 0 })
      }
      for (const s of db.sales) {
        const t = Date.parse(s.created_at)
        if (s.shop_id !== shopId || s.returned_at || t < from.getTime() || t >= to.getTime()) continue
        const name = s.seller_name ?? 'Xodim'
        const r = by.get(name) ?? { name, role: 'Sotuvchi', sales: 0, checks: 0, items: 0 }
        r.sales += s.total; r.checks += 1; r.items += (s.items ?? []).reduce((a, i) => a + i.qty, 0)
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
    async isAdmin() { return localStorage.getItem('ombor-demo-admin') === '1' }, // faqat namuna rejimida sinash uchun
    async adminShops() {
      return db.shops.map((s) => ({ ...s, device_count: db.devices.filter((d) => d.shop_id === s.id).length,
        owner_phone: db.members.find((m) => m.shop_id === s.id && m.role === 'owner')?.phone ?? null }))
    },
    async requestMore(shopId, kind, amount, note) {
      if ((db.requests ?? []).some((r) => r.shop_id === shopId && r.kind === kind && r.status === 'pending')) throw new Error("So'rov allaqachon yuborilgan. Admin javobini kuting")
      ;(db.requests ??= []).unshift({ id: id(), shop_id: shopId, kind, amount, note, status: 'pending', created_at: now() }); save()
    },
    async myRequests(shopId) { return (db.requests ?? []).filter((r) => r.shop_id === shopId) },
    async adminRequests() { return (db.requests ?? []).map((r) => ({ ...r, shop_name: db.shops.find((s) => s.id === r.shop_id)?.name ?? '' })) },
    async adminDecide(rid, ok) {
      const r = (db.requests ?? []).find((x) => x.id === rid); if (!r || r.status !== 'pending') return
      const s = db.shops.find((x) => x.id === r.shop_id)
      if (ok && s) { if (r.kind === 'device') s.device_limit += r.amount; else if (r.kind === 'plan') s.plan = Math.min(3, Math.max(s.plan ?? 1, r.amount)); else if (r.kind === 'ai') { const d = new Date(Math.max(Date.now(), s.ai_until ? Date.parse(s.ai_until) : 0)); d.setMonth(d.getMonth() + r.amount); s.ai_until = d.toISOString().slice(0, 10) } else { const d = new Date(Math.max(Date.now(), new Date(s.paid_until).getTime())); d.setMonth(d.getMonth() + r.amount); s.paid_until = d.toISOString().slice(0, 10) } }
      r.status = ok ? 'approved' : 'rejected'; save()
    },
    async adminSetAi(shopId, until) { const s = db.shops.find((x) => x.id === shopId); if (s) s.ai_until = until; save() },
    async adminUpdateShop(shopId, p) {
      const s = db.shops.find((x) => x.id === shopId); if (!s) return
      if (p.plan) s.plan = p.plan; if (p.device_limit) s.device_limit = Math.max(1, p.device_limit); if (p.paid_until) s.paid_until = p.paid_until
      if (p.note != null) s.admin_note = p.note || null; save()
    },
    async adminCodes() { return [] },
    async adminDeleteCode() {},
    async adminMakeCode() { return 'OMB-' + Math.random().toString(16).slice(2, 6).toUpperCase() + '-' + Math.random().toString(16).slice(2, 6).toUpperCase() },
    async adminExtend(shopId, months) {
      const s = db.shops.find((x) => x.id === shopId)!
      const base = Math.max(Date.parse(s.paid_until), Date.now()); const d = new Date(base); d.setMonth(d.getMonth() + months)
      s.paid_until = d.toISOString().slice(0, 10); s.blocked = false; save()
    },
    async adminBlock(shopId, blocked) { const s = db.shops.find((x) => x.id === shopId); if (s) s.blocked = blocked; save() },
    async adminAddDeviceSlot(shopId, count) { const s = db.shops.find((x) => x.id === shopId); if (s) s.device_limit = Math.max(1, s.device_limit + count); save() },
  }
}

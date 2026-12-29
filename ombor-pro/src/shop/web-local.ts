// Namuna rejimidagi onlayn do'kon. Qoidalar supabase/onlayn.sql bilan bir xil, ma'lumot shu brauzerda.
import type { Contact, PayInfo, PayMethod, CartLine, Product, Shop, ShopRequest, Sale } from '../lib/types'
import type { AdminStore, ChatMsg, ChatPage, ChatSend, PayCheck, MeForm, OrderForm, OwnerWeb, OwnStore, PublicStore, Quote, QuoteRow, ShopApi, StorePatch, SubState, WebAdmin, WebConf, WebCustomer, WebEvent, WebItem, WebMe, WebOrder, WebStatus, CartRow } from './types'
import { money, phoneDigits, qty as fq } from '../lib/format'
import { r3 } from '../lib/cart'
import { tashkentToday } from '../lib/plan'
import { CONF, due, km, over } from './shared'

type LProd = Product & { shop_id: string; archived?: boolean }
type LCust = WebMe & { shop_id: string; contact_id: string | null; note: string | null; created_at: string; last_seen: string }
type LMsg = Omit<ChatMsg, 'order' | 'product'> & { shop_id: string; user_id: string; order_id: string | null; product_id: string | null; c_hide?: boolean; s_hide?: boolean; cut_at?: string }
type LChat = { shop_id: string; user_id: string; c_seen: number; s_seen: number; c_from?: number; s_from?: number }
export interface WebDb {
  chats?: LChat[]; msgs?: LMsg[]; stores: OwnStore[]; items: (WebItem & { shop_id: string })[]; customers: LCust[]; orders: WebOrder[]
  visits: { shop_id: string; day: string; visitor: string; views: number }[]; log: { id: string; shop_id: string | null; shop: string | null; what: string; note: string | null; at: string; who: string }[]
}
interface Db { shops: Shop[]; members: { shop_id: string; user_id: string; role: string; active: boolean; phone: string | null }[]; products: LProd[]; contacts: (Contact & { shop_id: string })[]; sales: (Omit<Sale, 'items'> & { shop_id: string; items: { product_id?: string; name: string; unit: string; qty: number; price: number; total: number; buy?: number }[] })[]; requests?: ShopRequest[]; pay?: PayInfo; web?: WebDb }
/** Namuna bazasi (api-local) ichidagi umumiy ishlar */
export interface Core {
  db(): Db; tx<T>(fn: () => T): T; uid(): string | null; name(): string | null; admin(): boolean
  act(shopId: string, kind: string, text: string, amount?: number | null): void
  sell(shopId: string, lines: CartLine[], method: PayMethod, contactId: string | null, extra: { id: string; due?: string | null; note?: string | null; pays?: { cash: number; card: number; debt: number } }): unknown
  file(b: Blob): Promise<string>; box: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}
const ME = 'ombor-xaridor-demo', now = () => new Date().toISOString(), later = (days: number, from = Date.now()) => new Date(from + days * 86400000).toISOString()
const tk = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10)
const slugify = (s: string) => s.toLowerCase().replace(/['‘’ʻʼ`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'dokon'
const goodUrl = (u: string | null | undefined) => { u = u?.trim(); if (!u) return null; if (!/^(https?:\/\/[^\s"<>]+|data:image\/[a-z]+;base64,[\w+/=]+|\/tovar\/[\w.-]+)$/i.test(u)) throw new Error('Havola https:// bilan boshlansin'); return u }
const clean = (s: string | null | undefined, n: number) => s?.trim().slice(0, n) || null
const months = (from: number, n: number) => { const d = new Date(from); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString() }

export function createLocalWeb(c: Core): { owner: OwnerWeb; shop: ShopApi; decide(r: ShopRequest, ok: boolean, reason?: string): void; keep(shopId: string): unknown; back(shopId: string, saved: unknown): void } {
  const W = (): WebDb => (c.db().web ??= { stores: [], items: [], customers: [], orders: [], visits: [], log: [] })
  const member = (s: string) => c.db().members.some((m) => m.shop_id === s && m.user_id === c.uid() && m.active), owner = (s: string) => c.db().members.some((m) => m.shop_id === s && m.user_id === c.uid() && m.role === 'owner')
  const mustMember = (s: string) => { if (!member(s)) throw new Error("Ruxsat yo'q") }
  const mustOwner = (s: string, t = "Buni faqat do'kon egasi qiladi") => { if (!owner(s)) throw new Error(t) }
  const storeOf = (s: string) => W().stores.find((x) => x.shop_id === s), bySlug = (slug: string) => W().stores.find((x) => x.slug === slug.toLowerCase())
  const need = (s: string) => { const x = storeOf(s); if (!x) throw new Error("Avval onlayn do'konni yoqing"); return x }
  const pay = () => ({ web_price: 20, web_trial: 7, rate: 0, ...c.db().pay }), sum = (m: number) => Math.round(pay().web_price * m * pay().rate / 100) * 100
  const after = (iso: string | null) => !!iso && Date.parse(iso) > Date.now()
  const waiting = (s: string) => (c.db().requests ?? []).some((r) => r.shop_id === s && r.kind === 'web' && r.status === 'pending')
  const state = (s: OwnStore): SubState => s.suspended ? 'suspended' : after(s.paid_until) ? 'active' : after(s.trial_until) ? 'trial' : waiting(s.shop_id) ? 'pending' : s.canceled_at ? 'cancelled' : 'expired'
  const live = (s: OwnStore) => { const h = c.db().shops.find((x) => x.id === s.shop_id); return ['active', 'trial'].includes(state(s)) && !!h && !h.blocked && h.paid_until >= tashkentToday() }
  const log = (shopId: string | null, what: string, note: string | null = null) => W().log.unshift({ id: crypto.randomUUID(), shop_id: shopId, shop: c.db().shops.find((s) => s.id === shopId)?.name ?? null, what, note, at: now(), who: c.name() ?? 'Tizim' })
  const event = (o: WebOrder, status: WebStatus, who: string, note?: string | null) => { o.events.push({ status, at: now(), note: note?.trim() || null, who }) }
  const release = (o: WebOrder) => { for (const i of o.items) { const p = c.db().products.find((x) => x.id === i.product_id); if (p) p.reserved = Math.max(0, r3((p.reserved ?? 0) - i.qty)) } }
  const free = (p: Product) => Math.max(0, r3(p.stock - (p.reserved ?? 0)))
  const sweep = (shopId: string) => {
    const s = storeOf(shopId); if (!s) return
    const old = W().orders.filter((o) => o.shop_id === shopId && o.status === 'new' && o.pay_status !== 'paid' && o.dep_status !== 'paid' && !(W().msgs ?? []).some((m) => m.order_id === o.id && (m.check === 'wait' || (m.check === 'no' && Date.parse(m.at) > Date.now() - s.conf.expire_hours * 3600000))) && Date.parse(o.created_at) < Date.now() - s.conf.expire_hours * 3600000); if (!old.length) return
    c.tx(() => { for (const { id } of old) { const o = W().orders.find((x) => x.id === id)!; o.status = 'canceled'; o.ended_by = 'tizim'; o.reason = "Do'kon vaqtida javob bermadi"; release(o); event(o, 'canceled', 'Tizim', o.reason) } })
  }
  const price = (p: Product, w: WebItem) => { const base = w.price ?? p.sell_price; return w.off_price != null && w.off_price < base && (w.off_until ?? '9999') >= tashkentToday() ? w.off_price : base }
  const title = (p: Product) => p.name + (p.size ? ' ' + p.size : '') + (p.color ? ', ' + p.color : '')
  const extend = (s: OwnStore, m: number, d = 0) => { const from = Math.max(Date.now(), ...[s.paid_until, s.trial_until].filter(Boolean).map((x) => Date.parse(x!))); s.paid_until = later(d, Date.parse(months(from, m))); s.canceled_at = null }

  const lastCheck = (id: string): PayCheck | null => W().msgs?.filter((m) => m.order_id === id && m.check).at(-1)?.check ?? null
  const payTo = (o: WebOrder) => { const f = storeOf(o.shop_id)?.conf; return due(o) > 0 && f ? { no: f.card_no, name: f.card_name, sum: due(o) } : null }
  /** Cheklash sababi: raqami tasdiqlanmagan mijozda shu raqamdagi boshqa hisob ham qaraladi */
  const bar = (m: LCust) => { const x = m.blocked ? m : m.verified ? undefined : W().customers.find((y) => y.shop_id === m.shop_id && y.phone === m.phone && y.blocked); return x ? x.block_reason ?? 'yozilmagan' : null }
  const trust = (s: string, u?: string) => { const l = W().orders.filter((o) => o.shop_id === s && o.user_id === u); return l.some((o) => o.status === 'done') && !l.some((o) => o.no_show) }
  const depOf = (s: OwnStore, total: number, p?: string) => { const f = { ...CONF, ...s.conf }; return f.dep_for === 'off' || p === 'transfer' || total <= 0 || total < f.dep_from || f.card_no.length !== 16 || (f.dep_for === 'new' && trust(s.shop_id, who()?.id)) ? 0 : Math.min(total, Math.ceil(total * f.dep_pct / 100 / 1000) * 1000) }
  const forMe = (o: WebOrder): WebOrder => { const { user_id: _u, need_call: _n, no_show: _s, sale_id: _i, sale_no: _b, customer: _c, ...x } = o; return structuredClone({ ...x, pay_check: lastCheck(o.id), pay_to: payTo(o), events: o.events.map((e): WebEvent => ({ ...e, who: e.who === 'Mijoz' || e.who === 'Tizim' ? e.who : "Do'kon" })) }) }
  const forShop = (o: WebOrder): WebOrder => {
    const m = W().customers.find((x) => x.shop_id === o.shop_id && x.user_id === o.user_id), l = W().orders.filter((x) => x.shop_id === o.shop_id && (x.user_id === o.user_id || x.phone === o.phone))
    return structuredClone({ ...o, pay_check: lastCheck(o.id), pay_to: payTo(o), sale_no: c.db().sales.find((s) => s.id === o.sale_id)?.number ?? null, customer: m ? { photo: m.photo, note: m.note, blocked: !!bar(m), since: m.created_at, verified: m.verified, done: l.filter((x) => x.status === 'done').length, canceled: l.filter((x) => x.status === 'canceled').length, no_show: l.filter((x) => x.no_show).length } : null })
  }
  const orderOf = (id: string) => { const o = W().orders.find((x) => x.id === id); if (!o || !member(o.shop_id)) throw new Error('Buyurtma topilmadi'); return o }

  // ---- Suhbat ----
  const chatsOf = () => (W().chats ??= []), msgsOf = () => (W().msgs ??= [])
  const talk = (s: string, u: string) => (W().msgs ?? []).filter((m) => m.shop_id === s && m.user_id === u), roomOf = (s: string, u: string) => W().chats?.find((x) => x.shop_id === s && x.user_id === u)
  const show = (m: LMsg, staff: boolean): ChatMsg => {
    const { shop_id, user_id: _u, order_id, product_id, who, c_hide: _c, s_hide: _s, cut_at: _t, ...x } = m, o = W().orders.find((y) => y.id === order_id), p = c.db().products.find((y) => y.id === product_id && y.shop_id === shop_id), w = W().items.find((y) => y.product_id === product_id)
    return structuredClone({ ...x, order: o ? { id: o.id, number: o.number, total: o.total, sum: o.dep_status !== 'none' ? o.dep : o.total, status: o.status } : null, product: p && w ? { id: p.id, name: title(p), photo: p.photo_url, unit: p.unit, price: price(p, w) } : null, ...(staff ? { who } : {}) })
  }
  /** Shu tomonda o'chirilmagan xabarlar */
  const alive = (s: string, u: string, staff: boolean) => { const f = roomOf(s, u)?.[staff ? 's_from' : 'c_from'] ?? 0; return talk(s, u).filter((m) => m.n > f && !(staff ? m.s_hide : m.c_hide)) }
  const page = (s: string, u: string, staff: boolean, after?: number, before?: number): ChatPage => {
    const all = talk(s, u), l = alive(s, u, staff).filter((m) => m.n > (after ?? 0) && m.n < (before ?? Infinity)).slice(after == null ? -40 : -300), r = roomOf(s, u), k = staff ? 's_seen' : 'c_seen', top = l.at(-1)?.n ?? 0
    if (r && r[k] < top) c.tx(() => { roomOf(s, u)![k] = top })
    return { msgs: l.map((m) => show(m, staff)), seen: r?.[staff ? 'c_seen' : 's_seen'] ?? 0, checks: Object.fromEntries(all.filter((m) => m.check).slice(-40).map((m) => [m.id, m.check!])), from: r?.[staff ? 's_from' : 'c_from'] ?? 0, cut: Object.fromEntries(all.filter((m) => m.cut_at && (m.gone || (staff ? m.s_hide : m.c_hide))).map((m) => [m.id, !(staff ? m.s_hide : m.c_hide)])) }
  }
  const post = (s: string, u: string, id: string, side: ChatMsg['side'], by: string | null, d: ChatSend): LMsg => {
    const had = msgsOf().find((m) => m.id === id); if (had) { if (had.shop_id !== s || had.user_id !== u || had.side !== side) throw new Error("Ruxsat yo'q"); return had }
    const body = clean(d.body, 2000), o = d.order ? W().orders.find((x) => x.id === d.order && x.shop_id === s && x.user_id === u) : undefined; let check: PayCheck | null = null
    if (d.order && !o) throw new Error('Buyurtma topilmadi'); if (d.product && !W().items.some((x) => x.product_id === d.product && x.shop_id === s)) throw new Error('Tovar topilmadi')
    if (!body && !d.photo && !o && !d.product) throw new Error("Xabar bo'sh")
    if (side === 'c') {
      if (talk(s, u).filter((m) => m.side === 'c' && Date.parse(m.at) > Date.now() - 60000).length >= 20) throw new Error("Juda ko'p xabar yuborildi. Birozdan keyin yozing")
      if (d.check) { if (!d.photo || !o) throw new Error('Chek rasmini va buyurtmani tanlang'); if (due(o) > 0) check = 'wait' }
    }
    const n = Math.max(0, ...msgsOf().map((m) => m.n)) + 1, m: LMsg = { id, n, shop_id: s, user_id: u, side, who: by, body, photo: d.photo ?? null, order_id: o?.id ?? null, product_id: d.product ?? null, check, at: now() }
    msgsOf().push(m); let r = roomOf(s, u); if (!r) chatsOf().push(r = { shop_id: s, user_id: u, c_seen: 0, s_seen: 0 }); if (side === 'c') r.c_seen = n; if (side === 's') r.s_seen = n
    return m
  }
  const cut = (s: string, u: string, ids: string[], all: boolean, side: 'c' | 's') => c.tx(() => {
    const l = msgsOf().filter((m) => m.shop_id === s && m.user_id === u && ids.includes(m.id)), r = roomOf(s, u); if (!ids.length) throw new Error('Xabarni tanlang'); if (!r) throw new Error('Suhbat topilmadi')
    if (all && l.some((m) => m.side !== side)) throw new Error("Hammada faqat o'zingiz yozgan xabar o'chadi"); if (all && l.some((m) => m.check)) throw new Error("To'lov cheki hammada o'chirilmaydi")
    if (side === 's' && l.some((m) => m.check === 'wait')) throw new Error("Avval to'lov chekini tekshiring, keyin o'chirasiz")
    for (const m of l) { if (all) { Object.assign(m, { body: "Xabar o'chirildi", photo: null, order_id: null, product_id: null, gone: true }); if (m.n > r.c_seen) m.c_hide = true; if (m.n > r.s_seen) m.s_hide = true } m[side === 'c' ? 'c_hide' : 's_hide'] = true; m.cut_at = now() }
  })
  const newOf = (s: string, u: string) => { const r = roomOf(s, u); return alive(s, u, true).filter((m) => m.side === 'c' && m.n > (r?.s_seen ?? 0)).length }

  const calc = (s: OwnStore, rows: CartRow[], d: OrderForm): Quote => {
    if (!rows.length) throw new Error("Savat bo'sh")
    if (rows.length > 100) throw new Error("Bitta buyurtmada 100 xildan ko'p tovar bo'lmaydi")
    const f = s.conf, m = new Map<string, number>(); for (const r of rows) m.set(r.id, r3((m.get(r.id) ?? 0) + r.qty))
    let tot = 0, full = 0, ok = true
    const items: QuoteRow[] = [...m].map(([id, q]) => {
      const p = c.db().products.find((x) => x.id === id && x.shop_id === s.shop_id), w = W().items.find((x) => x.product_id === id && x.shop_id === s.shop_id)
      if (!p || !w?.on_sale || p.archived || !(p.sell_price > 0)) { ok = false; return { id, name: p ? title(p) : 'Tovar', qty: q, left: 0, msg: 'Endi sotilmaydi' } }
      const pr = price(p, w), list = w.price ?? p.sell_price, l = free(p)
      const msg = !(q > 0) || q > 100000 || (p.unit === 'dona' && !Number.isInteger(q)) ? "Soni noto'g'ri" : l <= 0 ? 'Qolmagan' : q > l ? `Faqat ${fq(l, p.unit)} qoldi` : w.max_qty != null && q > w.max_qty ? `Bitta buyurtmada ko'pi bilan ${fq(w.max_qty, p.unit)}` : null
      if (msg) ok = false
      tot += Math.round(pr * q); full += Math.round(list * q)
      return { id, name: title(p), unit: p.unit, photo: p.photo_url, price: pr, list, qty: q, total: Math.round(pr * q), msg, left: msg ? Math.min(l, w.max_qty ?? l) : null }
    }).sort((a, b) => a.name.localeCompare(b.name))
    let fee = 0, note: string | null = null
    if (d.kind === 'delivery') {
      if (!f.delivery) note = "Bu do'kon yetkazib bermaydi"
      fee = f.fee
      if (f.zones.length) { const z = f.zones.find((x) => x.name === d.zone); if (z) fee = z.fee; else note ??= 'Yetkazish hududini tanlang' }
      if (f.max_km > 0 && s.lat != null && s.lng != null) {
        if (d.lat == null || d.lng == null) note ??= 'Xaritada joyingizni belgilang'
        else { const x = km(s.lat, s.lng, d.lat, d.lng); if (x > f.max_km) note ??= `Manzil uzoq: ${fq(Math.round(x * 10) / 10)} km. Do'kon ${fq(f.max_km)} km gacha yetkazadi` }
      }
      if (f.free_from > 0 && tot >= f.free_from) fee = 0
    } else if (!f.pickup) note = "Do'kondan olib ketish yoqilmagan"
    if (tot < f.min_order) note ??= `Eng kam buyurtma: ${money(f.min_order)} so'm`
    return { items, items_total: tot, off: full - tot, fee, total: tot + fee, dep: depOf(s, tot + fee, d.pay), ok: ok && !note, note }
  }

  const who = (): { id: string; phone: string | null } | null => { try { return JSON.parse(c.box.getItem(ME) ?? 'null') } catch { return null } }
  const meOf = (slug: string) => { const u = who(), s = bySlug(slug), m = u && s ? W().customers.find((x) => x.shop_id === s.shop_id && x.user_id === u.id) : null; if (!m) return { phone: u?.phone ?? null, me: null }; const { note: _n, contact_id: _c, shop_id: _s, created_at: _a, last_seen: _l, ...x } = m; return { phone: m.phone, me: structuredClone({ ...x, blocked: !!bar(m), block_reason: bar(m) }) } }
  const open = (slug: string) => { const s = bySlug(slug); if (!s || !live(s)) throw new Error("Do'kon hozir ishlamayapti"); return s }

  const shop: ShopApi = {
    demo: true,
    async branches(slug) {
      const s = bySlug(slug), db = c.db(), h = db.shops.find((x) => x.id === s?.shop_id), top = h && db.shops.find((x) => x.id === (h.parent_id ?? h.id)), w = top?.settings?.web; if (!top || !w?.branches) return []
      return db.shops.filter((x) => (x.id === top.id || x.parent_id === top.id) && !x.archived_at).flatMap((x) => { const o = db.web?.stores.find((y) => y.shop_id === x.id); return o && live(o) ? [{ slug: o.slug, name: x.name, address: o.address ?? x.address ?? null, lat: o.lat ?? x.lat ?? null, lng: o.lng ?? x.lng ?? null, closed: o.closed || !!x.closed, main: x.id === (w.main ?? top.id) }] : [] })
    },
    async store(slug) {
      const s = bySlug(slug); if (!s) return null
      const h = c.db().shops.find((x) => x.id === s.shop_id)!, { max_pending: _m, expire_hours: _e, confirm: _c, card_no: _k, card_name: _h, ...conf } = s.conf
      const base: PublicStore = { id: s.shop_id, slug: s.slug, name: s.name, logo: s.logo, banner: s.banner, about: s.about, phone: s.phone, address: s.address, lat: s.lat, lng: s.lng, color: s.color, welcome: s.welcome, hours: s.hours, social: s.social, banners: s.banners, close_note: s.close_note, state: s.closed ? 'closed' : 'open', cats: h?.settings?.cats ?? [], shop_type: h?.shop_type ?? '', conf }
      return structuredClone(live(s) ? base : { ...base, banner: null, about: null, phone: null, address: null, lat: null, lng: null, social: {}, banners: [], close_note: null, state: 'off' as const })
    },
    async catalog(slug) {
      const s = open(slug)
      if (s.conf.login_first && !meOf(slug).me) return { need_login: true, items: [] }
      sweep(s.shop_id)
      const from = later(-30), n = new Map<string, number>()
      for (const x of c.db().sales) if (x.shop_id === s.shop_id && !x.returned_at && x.created_at > from) for (const i of x.items) { const id = i.product_id ?? c.db().products.find((p) => p.shop_id === s.shop_id && p.name === i.name)?.id; if (id) n.set(id, (n.get(id) ?? 0) + 1) }
      const items = W().items.filter((w) => w.shop_id === s.shop_id && w.on_sale).flatMap((w) => {
        const p = c.db().products.find((x) => x.id === w.product_id); if (!p || p.archived || !(p.sell_price > 0)) return []
        const pr = price(p, w), base = w.price ?? p.sell_price, l = free(p)
        return [{ id: p.id, name: title(p), base: p.name, size: p.size, unit: p.unit, cat: p.category, price: pr, old: pr < base ? base : null, photo: p.photo_url, photos: w.photos, about: w.about, featured: w.featured, max: w.max_qty, has: l > 0, left: l > 0 && l <= 10 ? l : null, at: w.published_at, pop: n.get(p.id) ?? 0 }]
      })
      return { items: items.sort((a, b) => a.name.localeCompare(b.name)) }
    },
    async visit(slug, key) {
      const s = bySlug(slug); if (!s) return
      c.tx(() => { const l = W().visits, d = tashkentToday(), v = l.find((x) => x.shop_id === s.shop_id && x.day === d && x.visitor === key); if (v) v.views++; else l.push({ shop_id: s.shop_id, day: d, visitor: key, views: 1 }) })
    },
    async quote(slug, items, d) { return calc(open(slug), items, d) },
    // Namuna rejimida SMS yuborilmaydi va soxta kod ham yo'q: raqam "tasdiqlanmagan" bo'lib qoladi
    async sms() { return false },
    async enter() { if (!who()) c.box.setItem(ME, JSON.stringify({ id: crypto.randomUUID(), phone: null })) },
    async sendCode() {},
    async verify() {},
    async signOut() { c.box.removeItem(ME) },
    async myKey() { return null }, async useKey() { return 'same' as const },
    async me(slug) { return meOf(slug) },
    async saveMe(slug, d: MeForm) {
      const u = who(), s = bySlug(slug); if (!u) throw new Error('Avval telefon raqamingizni yozing'); if (!s) throw new Error("Do'kon topilmadi")
      const ph = d.phone ? '+' + phoneDigits(d.phone) : u.phone; if (!ph) throw new Error('Avval telefon raqamingizni yozing'); if (!/^\+998\d{9}$/.test(ph)) throw new Error("Telefon raqamni to'liq yozing")
      if (!d.first_name.trim()) throw new Error('Ismingizni yozing')
      if (d.addresses.length > 10) throw new Error("Manzillar juda ko'p")
      c.tx(() => {
        const l = W().customers, m = l.find((x) => x.shop_id === s.shop_id && x.user_id === u.id)
        const v = { first_name: clean(d.first_name, 60)!, last_name: clean(d.last_name, 60), photo: d.photo, address: clean(d.address, 300), lat: d.lat, lng: d.lng, addresses: d.addresses, last_seen: now(), phone: ph }
        for (const o of W().orders) if (o.shop_id === s.shop_id && o.user_id === u.id && o.status === 'new') o.phone = ph
        if (m) Object.assign(m, v); else l.push({ ...v, shop_id: s.shop_id, user_id: u.id, blocked: false, block_reason: null, verified: false, contact_id: null, note: null, created_at: now() })
      })
      c.box.setItem(ME, JSON.stringify({ id: u.id, phone: ph }))
      return meOf(slug)
    },
    async deleteMe(slug) {
      const u = who(), s = bySlug(slug); if (!u || !s) return
      if (W().orders.some((o) => o.shop_id === s.shop_id && o.user_id === u.id && !over(o.status))) throw new Error("Ochiq buyurtmangiz bor. U tugagach o'chirasiz")
      c.tx(() => { const w = W(), m = w.customers.find((x) => x.shop_id === s.shop_id && x.user_id === u.id); if (m?.blocked) Object.assign(m, { first_name: "O'chirilgan", last_name: null, photo: null, address: null, lat: null, lng: null, addresses: [] }); else w.customers = w.customers.filter((x) => x !== m)
        w.msgs = msgsOf().filter((x) => x.shop_id !== s.shop_id || x.user_id !== u.id || x.check); w.chats = chatsOf().filter((x) => x.shop_id !== s.shop_id || x.user_id !== u.id || msgsOf().some((y) => y.shop_id === x.shop_id && y.user_id === x.user_id)) })
    },
    uploadPhoto: (_s, b) => c.file(b),
    async photo(p) { return p },
    async removePhoto() {},
    async place(slug, id, items, d) {
      const u = who(); if (!u) throw new Error('Avval telefon raqamingizni yozing')
      const old = W().orders.find((o) => o.id === id); if (old) { if (old.user_id !== u.id) throw new Error("Ruxsat yo'q"); return { order: forMe(old), again: true } }
      const s = open(slug), f = s.conf; if (s.closed) throw new Error("Do'kon vaqtincha yopiq" + (s.close_note ? '. ' + s.close_note : ''))
      const m = W().customers.find((x) => x.shop_id === s.shop_id && x.user_id === u.id); if (!m) throw new Error("Avval ismingizni yozib, ro'yxatdan o'ting")
      if (bar(m)) throw new Error(`Do'kon sizdan buyurtma olmayapti. Sababi: ${bar(m)}. Savol bo'lsa, do'konga qo'ng'iroq qiling${s.phone ? ': ' + s.phone : ''}`)
      if (f.photo === 'must' && !m.photo) throw new Error("Bu do'kon profil rasmini so'raydi. Profilga rasm qo'ying")
      const n = W().orders.filter((o) => o.shop_id === s.shop_id && (o.user_id === u.id || (!m.verified && o.phone === m.phone)) && !over(o.status)).length
      if (n >= f.max_pending) throw new Error(`Sizda ${n} ta ochiq buyurtma bor. Avval ular tugasin`)
      if (W().orders.filter((o) => o.user_id === u.id && Date.parse(o.created_at) > Date.now() - 600000).length >= 5) throw new Error("Juda ko'p buyurtma berildi. 10 daqiqadan keyin urinib ko'ring")
      if (d.pay === 'online') throw new Error("Onlayn to'lov hali ulanmagan")
      if (!f[d.pay]) throw new Error("To'lov turini tanlang")
      const dl = d.kind === 'delivery'; if (dl && !d.address?.trim()) throw new Error('Yetkazish manzilini yozing')
      return c.tx(() => {
        const q = calc(storeOf(s.shop_id)!, items, d); if (!q.ok || q.total !== d.expect || q.dep !== (d.expect_dep ?? q.dep)) return { changed: true, quote: q }
        const st = storeOf(s.shop_id)!, no = st.next_no++
        const o: WebOrder = { id, shop_id: s.shop_id, number: no, user_id: u.id, status: 'new', name: [m.first_name, m.last_name].filter(Boolean).join(' '), phone: m.phone, kind: dl ? 'delivery' : 'pickup', address: dl ? clean(d.address, 300) : null, lat: dl ? d.lat ?? null : null, lng: dl ? d.lng ?? null : null, zone: dl ? clean(d.zone, 80) : null, slot: clean(d.slot, 60), comment: clean(d.comment, 500),
          pay: d.pay, pay_status: 'unpaid', items_total: q.items_total, off: q.off, fee: q.fee, total: q.total, dep: q.dep, dep_status: q.dep > 0 ? 'unpaid' : 'none', agreed: d.agree ? now() : null, eta: null, reason: null, ended_by: null, created_at: now(), done_at: null, need_call: f.confirm === 'always' || (f.confirm === 'new' && !trust(s.shop_id, u.id)), no_show: false, sale_id: null, events: [],
          items: q.items.map((i, k) => ({ id: k, product_id: i.id, name: i.name, unit: i.unit!, photo: i.photo?.startsWith('data:') ? null : i.photo ?? null, qty: i.qty, price: i.price!, list: i.list!, total: i.total! })) }
        for (const i of q.items) { const p = c.db().products.find((x) => x.id === i.id)!; p.reserved = r3((p.reserved ?? 0) + i.qty) }
        event(o, 'new', 'Mijoz'); W().orders.push(o); c.act(s.shop_id, 'onlayn', `Onlayn buyurtma #${no}: ${o.name}`, o.total)
        return { order: forMe(o) }
      })
    },
    async orders(slug) { const u = who(), s = bySlug(slug); if (!u || !s) return []; sweep(s.shop_id); return W().orders.filter((o) => o.shop_id === s.shop_id && o.user_id === u.id).map(forMe).reverse() },
    async cancel(id, reason) {
      const o = W().orders.find((x) => x.id === id); if (!o || o.user_id !== who()?.id) throw new Error('Buyurtma topilmadi')
      if (o.status === 'canceled') return forMe(o)
      if (o.pay_status === 'paid' || o.dep_status === 'paid' || (W().msgs ?? []).some((m) => m.order_id === o.id && m.check === 'wait')) throw new Error("To'lov yuborgansiz. Bekor qilish uchun do'konga yozing")
      const r = storeOf(o.shop_id)!.conf.cancel
      if (r === 'never' || !(o.status === 'new' || (r === 'accepted' && o.status === 'accepted'))) throw new Error("Bu bosqichda buyurtmani faqat do'kon bekor qiladi. Do'konga qo'ng'iroq qiling")
      return c.tx(() => { const x = W().orders.find((y) => y.id === id)!; x.status = 'canceled'; x.ended_by = 'mijoz'; x.reason = clean(reason, 200); release(x); event(x, 'canceled', 'Mijoz', reason); return forMe(x) })
    },
    async chat(slug, after, before) { const u = who(), s = bySlug(slug); return u && s ? page(s.shop_id, u.id, false, after, before) : { msgs: [], seen: 0, checks: {} } },
    async chatNew(slug) { const u = who(), s = bySlug(slug); if (!u || !s) return 0; const r = roomOf(s.shop_id, u.id); return alive(s.shop_id, u.id, false).filter((m) => m.side !== 'c' && m.n > (r?.c_seen ?? 0)).length },
    async say(slug, id, d) {
      const u = who(), s = bySlug(slug); if (!u) throw new Error('Avval telefon raqamingizni yozing'); if (!s) throw new Error("Do'kon topilmadi")
      const m = W().customers.find((x) => x.shop_id === s.shop_id && x.user_id === u.id); if (!m) throw new Error("Avval ismingizni yozib, ro'yxatdan o'ting")
      if (bar(m) && !W().orders.some((o) => o.shop_id === s.shop_id && o.user_id === u.id && (!over(o.status) || ((o.pay_status === 'paid' || o.dep_status === 'paid') && o.status !== 'done')))) throw new Error(`Do'kon sizdan xabar olmayapti. Sababi: ${bar(m)}`)
      return c.tx(() => show(post(s.shop_id, u.id, id, 'c', null, d), false))
    },
    async chatCut(slug, ids, all) { const u = who(), s = bySlug(slug); if (!u || !s) throw new Error("Ruxsat yo'q"); cut(s.shop_id, u.id, ids, all, 'c') },
    async chatClear(slug, to) { const u = who(), s = bySlug(slug); if (u && s) c.tx(() => { const r = roomOf(s.shop_id, u.id); if (r) { r.c_from = Math.max(r.c_from ?? 0, to); r.c_seen = Math.max(r.c_seen, to) } }) },
    chatUpload: (_s, b) => c.file(b),
    async chatPhoto(p) { return p },
  }

  const admin = (s: string): WebAdmin => { mustMember(s); const p = pay(), x = storeOf(s)
    return structuredClone({ price: p.web_price, trial_days: p.web_trial, rate: p.rate, state: x ? state(x) : 'none', pending: waiting(s), store: x ?? null, payments: owner(s) ? (c.db().requests ?? []).filter((r) => r.shop_id === s && r.kind === 'web').map((r) => ({ id: r.id, months: r.amount, sum: r.sum ?? 0, status: r.status, reason: r.reason ?? null, at: r.created_at })) : [] }) }
  const FROM: Partial<Record<WebStatus, WebStatus[]>> = { accepted: ['new'], rejected: ['new'], preparing: ['accepted'], ready: ['accepted', 'preparing'], delivering: ['ready'], canceled: ['accepted', 'preparing', 'ready', 'delivering'] }
  const time = /^([01]\d|2[0-3]):[0-5]\d$/

  const own: OwnerWeb = {
    async admin(s) { return admin(s) },
    async start(s, name) {
      mustOwner(s, "Onlayn do'konni faqat do'kon egasi yoqadi"); const h = c.db().shops.find((x) => x.id === s)!
      if (h.blocked || h.paid_until < tashkentToday()) throw new Error('Avval asosiy tarif muddatini uzaytiring')
      if (storeOf(s)) return admin(s)
      c.tx(() => {
        let b = slugify(name.trim() || h.name), n = 1; if (b.length < 3) b = 'dokon-' + b; let v = b; while (bySlug(v) || v === 'namuna') v = b + '-' + ++n
        const d = pay().web_trial, sh = c.db().shops.find((x) => x.id === s)!
        W().stores.push({ shop_id: s, slug: v, name: (name.trim() || h.name).slice(0, 80), logo: sh.settings?.logo ?? null, banner: null, about: null, phone: sh.phone, address: sh.address, lat: null, lng: null, color: '#4F46E5', welcome: 'Xush kelibsiz!', hours: {}, social: {}, conf: { ...CONF }, banners: [], closed: false, close_note: null, trial_from: now(), trial_until: later(d), paid_until: null, canceled_at: null, suspended: false, suspend_note: null, next_no: 1001, created_at: now() })
        log(s, 'Sinov boshlandi', d + ' kun'); c.act(s, 'onlayn', `Onlayn do'kon yoqildi: ${d} kun bepul sinov`)
      })
      return admin(s)
    },
    async save(s, p: StorePatch) {
      mustOwner(s, "Buni faqat do'kon egasi o'zgartiradi"); need(s)
      c.tx(() => {
        const x = need(s)
        if (p.slug !== undefined) { const v = p.slug.trim().toLowerCase(); if (!/^[a-z0-9](-?[a-z0-9])+$/.test(v) || v.length < 3 || v.length > 40) throw new Error("Havola faqat lotin harfi, raqam va chiziqchadan iborat bo'lsin, kamida 3 ta belgi"); if (v === 'namuna' || W().stores.some((o) => o.slug === v && o.shop_id !== s)) throw new Error('Bu havola band. Boshqasini yozing'); x.slug = v }
        if (p.name !== undefined) { if (!p.name.trim()) throw new Error("Do'kon nomini yozing"); x.name = p.name.trim().slice(0, 80) }
        if (p.logo !== undefined) x.logo = goodUrl(p.logo); if (p.banner !== undefined) x.banner = goodUrl(p.banner)
        if (p.about !== undefined) x.about = clean(p.about, 1000); if (p.phone !== undefined) x.phone = clean(p.phone, 30); if (p.address !== undefined) x.address = clean(p.address, 300)
        if (p.lat !== undefined) { x.lat = p.lat; x.lng = p.lng ?? null }
        if (p.color !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(p.color)) throw new Error("Rang noto'g'ri"); x.color = p.color }
        if (p.welcome !== undefined) x.welcome = clean(p.welcome, 60) ?? 'Xush kelibsiz!'
        if (p.closed !== undefined) { x.closed = p.closed; x.close_note = clean(p.close_note, 200) }
        if (p.hours) { for (const h of Object.values(p.hours)) if (!time.test(h[0]) || !time.test(h[1]) || h[0] >= h[1]) throw new Error("Ish vaqti noto'g'ri: ochilish yopilishdan oldin bo'lsin"); x.hours = p.hours }
        if (p.social) x.social = Object.fromEntries(Object.entries(p.social).map(([k, v]) => [k, goodUrl(v)]).filter(([, v]) => v))
        if (p.banners) { if (p.banners.length > 12) throw new Error("Ko'pi bilan 12 ta reklama"); x.banners = p.banners.map((b) => ({ ...b, photo: goodUrl(b.photo), title: b.title.slice(0, 80), text: b.text.slice(0, 140), items: b.items?.slice(0, 12) })) }
        if (p.conf) {
          const f: WebConf = { ...CONF, ...x.conf, ...p.conf }
          for (const k of ['fee', 'free_from', 'min_order', 'max_km', 'prep_min', 'max_pending', 'expire_hours', 'dep_pct', 'dep_from'] as const) if (!(f[k] >= 0 && f[k] <= 1e9)) throw new Error("Son noto'g'ri")
          f.max_pending = Math.max(1, f.max_pending); f.expire_hours = Math.min(720, Math.max(1, f.expire_hours)); f.dep_pct = Math.min(100, Math.max(5, f.dep_pct))
          if (f.zones.length > 40) throw new Error("Ko'pi bilan 40 ta hudud"); if (f.zones.some((z) => !z.name.trim() || !(z.fee >= 0))) throw new Error('Hudud nomi va narxini yozing')
          if (!f.pickup && !f.delivery) throw new Error("Olib ketish yoki yetkazishdan kamida bittasi yoqiq bo'lsin"); f.card_no = f.card_no.replace(/\D/g, '').slice(0, 19); f.card_name = f.card_name.trim().slice(0, 60); if ((f.transfer || f.dep_for !== 'off') && (f.card_no.length !== 16 || !f.card_name)) throw new Error("Karta raqami 16 xonali bo'lsin va egasining ismi yozilsin")
          if (!f.cash && !f.card && !f.transfer) throw new Error("Kamida bitta to'lov turi yoqiq bo'lsin")
          x.conf = f
        }
      })
      return admin(s)
    },
    async items(s) { mustMember(s); return structuredClone(W().items.filter((w) => w.shop_id === s)) },
    async publish(s, ids, on) { mustOwner(s); need(s); return c.tx(() => { let n = 0; for (const id of ids) { const p = c.db().products.find((x) => x.id === id && x.shop_id === s && !x.archived); if (!p || (on && !(p.sell_price > 0))) continue
      const w = W().items.find((x) => x.product_id === id); if (w) { w.on_sale = on; if (on) w.published_at ??= now() } else W().items.push({ product_id: id, shop_id: s, on_sale: on, price: null, off_price: null, off_until: null, about: null, photos: [], featured: false, max_qty: null, published_at: on ? now() : null }); n++ } return n }) },
    async itemSave(s, id, d) {
      mustOwner(s); c.tx(() => {
        const p = c.db().products.find((x) => x.id === id && x.shop_id === s && !x.archived); if (!p) throw new Error('Mahsulot topilmadi')
        if ([d.price, d.off_price, d.max_qty].some((v) => v != null && !(v > 0))) throw new Error("Narx va son noldan katta bo'lsin")
        if (d.off_price != null && d.off_price >= (d.price ?? p.sell_price)) throw new Error("Chegirmali narx asosiy narxdan arzon bo'lsin")
        if (d.photos.length > 8) throw new Error("Ko'pi bilan 8 ta rasm")
        const v = { ...d, about: clean(d.about, 2000), photos: d.photos.map((u) => goodUrl(u)!) }, w = W().items.find((x) => x.product_id === id)
        if (w) Object.assign(w, v, { published_at: w.published_at ?? now() }); else W().items.push({ ...v, product_id: id, shop_id: s, published_at: now() })
      })
    },
    async poll(s) {
      mustMember(s); if (!storeOf(s)) return null; sweep(s)
      const l = W().orders.filter((o) => o.shop_id === s && !over(o.status)), n = l.filter((o) => o.status === 'new'), o = n[n.length - 1]
      const ms = (W().msgs ?? []).filter((m) => m.shop_id === s && m.side === 'c' && !m.s_hide && m.n > Math.max(roomOf(s, m.user_id)?.s_seen ?? 0, roomOf(s, m.user_id)?.s_from ?? 0)), m = ms.at(-1), u = W().customers.find((x) => x.shop_id === s && x.user_id === m?.user_id)
      return { chat: new Set(ms.map((x) => x.user_id)).size, msg: m ? { n: m.n, user_id: m.user_id, name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : 'Mijoz', body: m.body?.slice(0, 140) ?? null, photo: !!m.photo, check: m.check === 'wait', at: m.at } : null, new: n.length, open: l.length, last: o ? { id: o.id, number: o.number, name: o.name, total: o.total, kind: o.kind, at: o.created_at, items: o.items.length } : null }
    },
    async orders(s, isOpen, before) { mustMember(s); sweep(s); return W().orders.filter((o) => o.shop_id === s && over(o.status) !== isOpen && (!before || o.created_at < before)).reverse().slice(0, isOpen ? 500 : 50).map(forShop) },
    async step(id, to, d = {}) {
      const o = orderOf(id); if (o.status === to) return forShop(o)
      if (!FROM[to]?.includes(o.status) || (to === 'delivering' && o.kind !== 'delivery')) throw new Error("Buyurtma holati allaqachon o'zgargan. Ro'yxatni yangilang")
      if (to === 'accepted' && o.need_call && !d.called) throw new Error("Avval mijozga qo'ng'iroq qilib, buyurtmani tasdiqlating")
      if (to === 'accepted' && o.dep_status === 'unpaid') throw new Error("Oldindan to'lov hali tushmagan. Pul tushganini belgilang yoki «Oldindan to'lovsiz qabul qilish»ni tanlang")
      const end = to === 'rejected' || to === 'canceled'; if (end && !d.reason?.trim()) throw new Error("Sababini yozing: mijoz uni ko'radi")
      return c.tx(() => { const x = orderOf(id); x.status = to; if (end) { x.reason = clean(d.reason, 200); x.ended_by = 'dokon'; x.no_show = to === 'canceled' && !!d.no_show; release(x) }
        if (d.eta_min) x.eta = new Date(Date.now() + Math.min(20160, d.eta_min) * 60000).toISOString(); event(x, to, c.name() ?? "Do'kon", end ? d.reason : null); return forShop(x) })
    },
    async done(id, method, due) {
      const o0 = orderOf(id); if (o0.status === 'done') return forShop(o0)
      if (o0.pay_status === 'paid' || (o0.dep_status === 'paid' && o0.dep >= o0.total)) method = 'card'
      if (o0.status !== 'ready' && o0.status !== 'delivering') throw new Error('Avval buyurtmani tayyor deb belgilang')
      if (method === 'debt') mustOwner(o0.shop_id, "Onlayn buyurtmani qarzga faqat do'kon egasi beradi")
      return c.tx(() => {
        const o = orderOf(id), db = c.db(), m = W().customers.find((x) => x.shop_id === o.shop_id && x.user_id === o.user_id), d9 = (p: string | null) => (p ?? '').replace(/\D/g, '').slice(-9)
        let k = db.contacts.find((x) => x.shop_id === o.shop_id && x.kind === 'customer' && (x.id === m?.contact_id || d9(x.phone) === d9(o.phone)))
        if (!k) { k = { id: crypto.randomUUID(), shop_id: o.shop_id, kind: 'customer', name: o.name, phone: o.phone, balance: 0, address: o.address }; db.contacts.push(k) }
        if (m) m.contact_id = k.id
        release(o)
        // Oldindan to'langan qismi kartaga, qolgani hozir olingan usulda yoziladi: avval tovarga, ortgani yetkazishga
        const dep = o.dep_status === 'paid' ? o.dep : 0, di = Math.min(dep, o.items_total), ri = o.items_total - di, rf = o.fee - (dep - di), pays = { cash: 0, card: di, debt: 0 }; pays[method] += ri
        c.sell(o.shop_id, o.items.map((i) => { const p = db.products.find((x) => x.id === i.product_id); if (!p) throw new Error('Mahsulot topilmadi: ' + i.name); return { product: p, qty: i.qty, price: i.price } }), di === 0 || method === 'card' ? method : ri === 0 ? 'card' : 'mix', k.id, { id: o.id, pays, due: method === 'debt' ? due || later(30).slice(0, 10) : null, note: 'Onlayn buyurtma #' + o.number })
        if (o.fee > 0) { const s = db.sales.find((x) => x.id === o.id)!; s.items.push({ name: 'Yetkazib berish', unit: 'dona', qty: 1, price: o.fee, total: o.fee, buy: 0 }); s.total += o.fee; s.pays![method] += rf; s.pays!.card += o.fee - rf; if (method === 'debt') k.balance += rf; s.pay_method = Object.values(s.pays!).filter((v) => v > 0).length > 1 ? 'mix' : s.pays!.card > 0 ? 'card' : s.pays!.debt > 0 ? 'debt' : 'cash'; c.act(o.shop_id, 'onlayn', 'Yetkazib berish haqi, buyurtma #' + o.number, o.fee) }
        o.status = 'done'; o.done_at = now(); o.sale_id = o.id; o.pay_status = method === 'debt' ? 'debt' : 'paid'; event(o, 'done', c.name() ?? "Do'kon"); return forShop(o)
      })
    },
    async customers(s) { mustMember(s); return W().customers.filter((x) => x.shop_id === s).map((x): WebCustomer => { const l = W().orders.filter((o) => o.shop_id === s && (o.user_id === x.user_id || o.phone === x.phone)), dn = l.filter((o) => o.status === 'done')
      return { user_id: x.user_id, first_name: x.first_name, last_name: x.last_name, phone: x.phone, photo: x.photo, address: x.address, note: x.note, blocked: !!bar(x), block_reason: bar(x), created_at: x.created_at, last_seen: x.last_seen, verified: x.verified, orders: l.length, done: dn.length, canceled: l.filter((o) => o.status === 'canceled').length, no_show: l.filter((o) => o.no_show).length, spent: dn.reduce((a, o) => a + o.total, 0) } }).sort((a, b) => b.last_seen.localeCompare(a.last_seen)) },
    async customerSet(s, uid, note, blocked, reason) { mustOwner(s); if (blocked && !reason.trim()) throw new Error("Cheklash sababini yozing: mijoz uni ko'radi"); c.tx(() => { const m = W().customers.find((x) => x.shop_id === s && x.user_id === uid); if (!m) throw new Error('Mijoz topilmadi'); m.note = clean(note, 500); m.blocked = blocked; m.block_reason = blocked ? clean(reason, 200) : null
      if (!blocked && !m.verified) for (const x of W().customers) if (x.shop_id === s && x.phone === m.phone) { x.blocked = false; x.block_reason = null } }) },
    async photo(p) { return p },
    async chats(s) {
      mustMember(s)
      return (W().chats ?? []).filter((r) => r.shop_id === s).flatMap((r) => {
        const l = talk(s, r.user_id), m = alive(s, r.user_id, true).at(-1), u = W().customers.find((x) => x.shop_id === s && x.user_id === r.user_id), o = W().orders.filter((x) => x.shop_id === s && x.user_id === r.user_id).at(-1); if (!m) return []
        return [{ user_id: r.user_id, n: l.at(-1)!.n, name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : o?.name ?? 'Mijoz', phone: u?.phone ?? o?.phone ?? null, photo: u?.photo ?? null, blocked: !!u?.blocked, at: m.at, last: { side: m.side, body: m.body, photo: !!m.photo, check: m.check, seen: m.n <= r.c_seen }, new: newOf(s, r.user_id), wait: l.some((x) => x.check === 'wait') }]
      }).sort((a, b) => b.at.localeCompare(a.at))
    },
    async chatOpen(s, id, after, before) {
      mustMember(s); const u = W().customers.find((x) => x.shop_id === s && x.user_id === id), os = W().orders.filter((x) => x.shop_id === s && x.user_id === id).reverse(), o = os[0]; if (!u && !o) throw new Error('Mijoz topilmadi')
      return { ...page(s, id, true, after, before), user: { user_id: id, name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : o.name, phone: u?.phone ?? o.phone, photo: u?.photo ?? null, blocked: !!u && !!bar(u), gone: !u, seen: u?.last_seen ?? null, verified: !!u?.verified }, orders: os.slice(0, 6).map((x) => ({ id: x.id, number: x.number, total: x.total, status: x.status, pay: x.pay, pay_status: x.pay_status, dep_status: x.dep_status, due: due(x), at: x.created_at })) }
    },
    async chatSend(s, u, id, d) { mustMember(s); if (!W().customers.some((x) => x.shop_id === s && x.user_id === u)) throw new Error("Mijoz hisobini o'chirgan, unga yozib bo'lmaydi"); return c.tx(() => show(post(s, u, id, 's', c.name() ?? "Do'kon", d), true)) },
    async chatCut(s, u, ids, all) { mustMember(s); cut(s, u, ids, all, 's') },
    async chatClear(s, u, to) { mustMember(s); if (talk(s, u).some((m) => m.check === 'wait')) throw new Error("Avval to'lov chekini tekshiring, keyin o'chirasiz"); c.tx(() => { const r = roomOf(s, u); if (r) { r.s_from = Math.max(r.s_from ?? 0, to); r.s_seen = Math.max(r.s_seen, to) } }) },
    chatUpload: (_s, _u, b) => c.file(b),
    async chatPhoto(p) { return p },
    async paySet(id, to, note) {
      const o0 = orderOf(id), nt = clean(note, 200), dep = o0.dep_status !== 'none', st = dep ? o0.dep_status : o0.pay_status, v = dep ? o0.dep : o0.total; let t = ''
      if (to === 'paid') { if (st === 'paid') return forShop(o0); if (st !== 'unpaid' || o0.status === 'done') throw new Error("Bu buyurtma to'lovi yopilgan"); t = `${dep ? "Oldindan to'lov" : "To'lov"} qabul qilindi: ${money(v)} so'm` }
      else if (to === 'no') { if (!(W().msgs ?? []).some((m) => m.order_id === id && m.check === 'wait')) throw new Error("Tekshiriladigan chek yo'q"); t = 'Chek tasdiqlanmadi' + (nt ? ': ' + nt : '. Pul hali tushmagan') }
      else if (to === 'unpaid') { if (st !== 'paid' || o0.status === 'done') throw new Error("Bu to'lovni bekor qilib bo'lmaydi"); t = "To'lov tasdig'i bekor qilindi" + (nt ? ': ' + nt : '') }
      else if (to === 'kept') { if (o0.dep_status !== 'paid' || o0.status !== 'canceled') throw new Error("Faqat mijoz olmagan buyurtmaning oldindan to'lovi ushlab qolinadi"); mustOwner(o0.shop_id); t = `Oldindan to'lov qaytarilmaydi: ${money(v)} so'm${nt ? '. ' + nt : ''}` }
      else if (to === 'waive') { if (o0.dep_status !== 'unpaid' || over(o0.status)) throw new Error("Kutilayotgan oldindan to'lov yo'q"); t = "Do'kon oldindan to'lovsiz qabul qildi" }
      else { if (st !== 'paid' || (o0.status !== 'canceled' && o0.status !== 'rejected')) throw new Error("Faqat bekor bo'lgan buyurtma puli qaytariladi"); t = `Pul qaytarildi: ${money(v)} so'm` }
      return c.tx(() => {
        const o = orderOf(id); if (to === 'waive') { o.dep = 0; o.dep_status = 'none' } else if (to === 'paid' || to === 'unpaid' || to === 'refunded') { if (dep) o.dep_status = to; else o.pay_status = to } else if (to === 'kept') o.dep_status = to
        if (to === 'paid' || to === 'no' || to === 'waive') for (const m of msgsOf()) if (m.order_id === id && m.check === 'wait') m.check = to === 'paid' ? 'ok' : 'no'
        c.act(o.shop_id, 'onlayn', `Buyurtma #${o.number}. ${t}`, v)
        if (o.user_id && W().customers.some((x) => x.shop_id === o.shop_id && x.user_id === o.user_id)) post(o.shop_id, o.user_id, crypto.randomUUID(), 'x', c.name() ?? "Do'kon", { body: t, order: id })
        return forShop(o)
      })
    },
    async stats(s, from, to) {
      mustOwner(s, "Statistikani faqat do'kon egasi ko'radi")
      const f = from.toISOString(), t = to.toISOString(), all = W().orders.filter((o) => o.shop_id === s), o = all.filter((x) => x.created_at >= f && x.created_at < t), last = tk(new Date(to.getTime() - 1000).toISOString())
      const d = all.filter((x) => x.status === 'done' && x.done_at! >= f && x.done_at! < t).map((x) => { const q = c.db().sales.find((y) => y.id === x.sale_id); return { ...x, net: q?.returned_at ? 0 : q?.total ?? x.total, sale: q } })
      const v = W().visits.filter((x) => x.shop_id === s && x.day >= tk(f) && x.day <= last), top = new Map<string, { name: string; unit: string; qty: number; sum: number }>()
      for (const x of d) if (x.net > 0) for (const i of x.sale?.items ?? []) if (i.qty > 0 && i.product_id) { const k = top.get(i.name) ?? { name: i.name, unit: i.unit, qty: 0, sum: 0 }; k.qty = r3(k.qty + i.qty); k.sum += i.total; top.set(i.name, k) }
      const days = []; for (let k = Date.parse(tk(f)); k <= Date.parse(last < tashkentToday() ? last : tashkentToday()); k += 86400000) { const day = new Date(k).toISOString().slice(0, 10); days.push({ day, orders: o.filter((x) => tk(x.created_at) === day).length, revenue: d.filter((x) => tk(x.done_at!) === day).reduce((a, x) => a + x.net, 0), visitors: v.filter((x) => x.day === day).length }) }
      return { visitors: new Set(v.map((x) => x.visitor)).size, orders: o.length, buyers: new Set(o.map((x) => x.user_id)).size, done: d.length, canceled: o.filter((x) => x.status === 'canceled' || x.status === 'rejected').length, revenue: d.reduce((a, x) => a + x.net, 0), delivery: d.reduce((a, x) => a + (x.net > 0 ? x.fee : 0), 0),
        returning: new Set(d.filter((x) => all.some((y) => y.user_id === x.user_id && y.status === 'done' && y.done_at! < x.done_at!)).map((x) => x.user_id)).size, top: [...top.values()].sort((a, b) => b.sum - a.sum).slice(0, 10), days }
    },
    async subRequest(s, n, photo) {
      mustOwner(s, "To'lovni faqat do'kon egasi yuboradi"); need(s); if (![1, 3, 6, 12].includes(n)) throw new Error("Noto'g'ri tanlov")
      if (waiting(s)) throw new Error('Chek allaqachon yuborilgan. Admin javobini kuting'); if (sum(n) <= 0) throw new Error("Narx hali belgilanmagan. Admin bilan bog'laning")
      const url = await c.file(photo); c.tx(() => { (c.db().requests ??= []).unshift({ id: crypto.randomUUID(), shop_id: s, kind: 'web', amount: n, sum: sum(n), photo: url, note: null, status: 'pending', created_at: now() }) })
    },
    async subCancel(s, x) { mustOwner(s); c.tx(() => { need(s).canceled_at = x ? now() : null; log(s, x ? "Ega obunani to'xtatdi" : 'Ega obunani davom ettirdi') }); return admin(s) },
    async adminList() {
      if (!c.admin()) throw new Error('Faqat admin'); const p = pay(), rs = (c.db().requests ?? []).filter((r) => r.kind === 'web'), nm = (id: string) => c.db().shops.find((s) => s.id === id)?.name ?? '', m0 = tashkentToday().slice(0, 7)
      return structuredClone({ price: p.web_price, trial: p.web_trial, shops: c.db().shops.length, month: rs.filter((r) => r.status === 'approved' && r.decided_at && tk(r.decided_at).startsWith(m0)).reduce((a, r) => a + (r.sum ?? 0), 0),
        stores: W().stores.map((s): AdminStore => ({ shop_id: s.shop_id, slug: s.slug, name: s.name, shop: nm(s.shop_id), phone: c.db().members.find((m) => m.shop_id === s.shop_id && m.role === 'owner')?.phone ?? null, state: state(s), closed: s.closed, canceled: !!s.canceled_at, trial_from: s.trial_from, trial_until: s.trial_until, paid_until: s.paid_until, suspend_note: s.suspend_note, orders: W().orders.filter((o) => o.shop_id === s.shop_id).length, paid: rs.filter((r) => r.shop_id === s.shop_id && r.status === 'approved').reduce((a, r) => a + (r.sum ?? 0), 0) })).reverse(),
        payments: rs.map((r) => ({ id: r.id, shop: nm(r.shop_id), months: r.amount, sum: r.sum ?? 0, status: r.status, at: r.created_at })), log: W().log.slice(0, 200) })
    },
    async adminAct(s, a, d) {
      if (!c.admin()) throw new Error('Faqat admin'); if (!storeOf(s)) throw new Error("Onlayn do'kon topilmadi")
      c.tx(() => {
        const x = need(s); let note = clean(d.note, 200); const m = d.months ?? 0, k = d.days ?? 0
        if (a === 'extend') {
          if (m + k <= 0 || m > 36 || k > 365) throw new Error('Muddatni tanlang')
          extend(x, m, k); let got = 0
          if (d.paid) { got = d.sum ?? sum(m); if (!(got > 0) || !m) throw new Error("To'langan summa va oyni yozing"); (c.db().requests ??= []).unshift({ id: crypto.randomUUID(), shop_id: s, kind: 'web', amount: m, sum: got, note: null, reason: note, status: 'approved', created_at: now(), decided_at: now() }) }
          note = [m && m + ' oy', k && k + ' kun', got ? money(got) + " so'm olindi" : "to'lovsiz", note].filter(Boolean).join(', ')
        } else if (a === 'suspend') { if (!note) throw new Error('Sababini yozing'); x.suspended = true; x.suspend_note = note } else { x.suspended = false; x.suspend_note = null }
        log(s, a === 'extend' ? 'Muddat uzaytirildi' : a === 'suspend' ? "To'xtatildi" : 'Qayta yoqildi', note)
      })
    },
    async adminPrice(p, t) { if (!c.admin()) throw new Error('Faqat admin'); if (!(p > 0 && p <= 100000) || !(t >= 1 && t <= 90)) throw new Error("Narx yoki sinov kuni noto'g'ri"); c.tx(() => { c.db().pay = { p1: 15, p2: 25, p3: 40, rate: 0, ...c.db().pay, web_price: p, web_trial: t }; log(null, "Narx o'zgardi", `${p} $ / oy, sinov ${t} kun`) }) },
  }

  return { owner: own, shop,
    decide(r, ok, reason) { const s = storeOf(r.shop_id); if (ok && s) extend(s, r.amount); log(r.shop_id, ok ? "To'lov tasdiqlandi" : "To'lov rad etildi", `${r.amount} oy, ${money(r.sum ?? 0)} so'm${reason?.trim() ? '. ' + reason.trim() : ''}`) },
    keep: (s) => W().items.filter((w) => w.shop_id === s),
    /** Nusxadan tiklash: onlayn sozlama nusxadan, u bo'lmasa hozirgisi. Buyurtma va obuna o'zgarmaydi, band son qayta sanaladi */
    back(s, saved) {
      const has = new Set(c.db().products.filter((p) => p.shop_id === s).map((p) => p.id)), cur = W().items.filter((w) => w.shop_id === s), l = new Map([...cur, ...(Array.isArray(saved) ? saved as typeof cur : [])].filter((w) => has.has(w.product_id)).map((w) => [w.product_id, { ...w, shop_id: s }]))
      W().items = [...W().items.filter((w) => w.shop_id !== s), ...l.values()]
      for (const p of c.db().products) if (p.shop_id === s) p.reserved = r3(W().orders.filter((o) => o.shop_id === s && !over(o.status)).flatMap((o) => o.items).filter((i) => i.product_id === p.id).reduce((a, i) => a + i.qty, 0))
    },
  }
}

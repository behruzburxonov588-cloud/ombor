// Namuna rejimidagi filiallar. Qoidalar supabase/v4.sql bilan bir xil, ma'lumot shu brauzerda.
import type { Contact, Member, Product, Sale, Shift, ShiftStats, Shop, StockLog, Expense, ShopRequest } from '../lib/types'
import { money, phoneDigits, qty as fq } from '../lib/format'
import { r3 } from '../lib/cart'
import { paysOf } from '../lib/pay'
import { planOf, tashkentToday } from '../lib/plan'
import type { WebDb } from '../shop/web-local'
import { canDo, DENY, jobName, MOVE, onWay, PERMS, type Alert, type BackupRow, type Branch, type Limits, type Move, type MoveItem, type NetApi, type Perm, type StockNet, type SupportRow } from './types'

type LProd = Product & { shop_id: string; archived?: boolean }
type LSale = Omit<Sale, 'items'> & { shop_id: string; contact_id: string | null; items: { product_id?: string; name: string; unit: string; qty: number; total: number; buy?: number }[] }
type LMove = Omit<Move, 'from_name' | 'to_name' | 'can_send' | 'can_receive' | 'items'> & { items: (MoveItem & { buy: number; exp: string | null })[] }
export interface Batch { shop_id: string; product_id: string; expires_on: string; qty: number }
export interface NetDb { moves?: LMove[]; no?: Record<string, number>; support?: (SupportRow & { shop_id: string; user_id: string })[]; limits?: Limits; own?: Record<string, Limits> }
interface Db {
  users: { id: string; name: string; phone: string }[]; shops: Shop[]; members: (Member & { shop_id: string })[]; products: LProd[]; contacts: (Contact & { shop_id: string })[]; sales: LSale[]
  payments: { id: string; shop_id: string; contact_id: string; amount: number; method: string; at: string; kind: 'pay' | 'refund' | 'cancel'; note?: string | null }[]
  logs?: (StockLog & { shop_id: string; product_id: string })[]; expenses?: (Expense & { shop_id: string })[]; costs?: Record<string, number>; shifts?: (Omit<Shift, 'stats'> & { shop_id: string; stats?: ShiftStats })[]
  requests?: ShopRequest[]; web?: WebDb; net?: NetDb; batches?: Batch[]
}
export interface NetCore {
  db(): Db; tx<T>(fn: () => T): T; uid(): string | null; name(): string; admin(): boolean; box: Pick<Storage, 'getItem' | 'setItem'>
  act(shopId: string, kind: string, text: string, amount?: number | null): void
  log(shopId: string, p: LProd, kind: StockLog['kind'], d: number, price: number | null, note: string | null): void
  move(p: LProd, d: number): void
  backup(shopId: string): Promise<Record<string, unknown>>
}
const now = () => new Date().toISOString(), uid = () => crypto.randomUUID()
const tk = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10)
const days = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
const full = (p: Product) => p.name + (p.size ? ' ' + p.size : '') + (p.color ? ', ' + p.color : '')
const tel = (p: string | null | undefined) => phoneDigits(p ?? '').slice(-9)

/** Muddatli partiyalar: kamayganda avval muddati yaqini ketadi */
export function batchTake(db: Db, p: LProd, d: number) {
  const mine = () => (db.batches ?? []).filter((b) => b.product_id === p.id && b.qty > 0).sort((a, b) => a.expires_on.localeCompare(b.expires_on))
  if (!mine().length && p.expires_on && p.stock - d > 0) (db.batches ??= []).push({ shop_id: p.shop_id, product_id: p.id, expires_on: p.expires_on, qty: r3(p.stock - d) })
  if (d >= 0) return
  let left = -d; const l = mine(); if (!l.length) return
  for (const b of l) { if (left <= 0) break; const t = Math.min(left, b.qty); b.qty = r3(b.qty - t); left = r3(left - t) }
  p.expires_on = mine()[0]?.expires_on ?? null
}
export function batchPut(db: Db, p: LProd, exp: string | null | undefined, q: number) {
  if (!exp || q <= 0) return
  ;(db.batches ??= []).push({ shop_id: p.shop_id, product_id: p.id, expires_on: exp, qty: q })
  p.expires_on = db.batches!.filter((b) => b.product_id === p.id && b.qty > 0).reduce<string | null>((a, b) => (!a || b.expires_on < a ? b.expires_on : a), null)
}

export function localNet(c: NetCore): NetApi & { need(shopId: string, k: Perm): void; can(shopId: string, k: Perm): boolean; limit(shopId: string): number } {
  const N = () => (c.db().net ??= {}), shop = (id: string) => { const s = c.db().shops.find((x) => x.id === id); if (!s) throw new Error("Do'kon topilmadi"); return s }
  const root = (id: string) => { const s = shop(id); return s.parent_id ?? s.id }, inNet = (r: string) => c.db().shops.filter((s) => s.id === r || s.parent_id === r)
  const mem = (s: string) => c.db().members.find((m) => m.shop_id === s && m.user_id === c.uid() && m.active)
  const can = (s: string, k: Perm) => canDo(mem(s), k), member = (s: string) => !!mem(s), owner = (s: string) => mem(s)?.role === 'owner'
  const need = (s: string, k: Perm) => { if (!can(s, k)) throw new Error(DENY[k]) }, mustMember = (s: string) => { if (!member(s)) throw new Error("Ruxsat yo'q") }
  const limOf = (s: string, own: 'branches' | 'staff', ver: 'b' | 's') => N().own?.[root(s)]?.[own] ?? N().limits?.[(ver + planOf(shop(root(s)))) as 'b1'] ?? null
  const limit = (s: string) => limOf(s, 'branches', 'b') ?? (planOf(shop(root(s))) >= 3 ? 20 : 0)
  const needNet = (s: string) => { if (limit(s) <= 0 && planOf(shop(s)) < 3) throw new Error('Filiallar 3-versiyada ishlaydi') }
  const twin = (p: LProd, to: string) => { const l = c.db().products.filter((x) => x.shop_id === to && !x.archived && x.unit === p.unit); return (p.barcode && l.find((x) => x.barcode === p.barcode)) || l.find((x) => x.name.toLowerCase() === p.name.toLowerCase() && (x.size ?? null) === (p.size ?? null) && (x.color ?? null) === (p.color ?? null)) }
  const moveOf = (id: string) => { const t = (N().moves ?? []).find((x) => x.id === id); if (!t) throw new Error("O'tkazma topilmadi"); return t }
  const view = (t: LMove): Move => { const buy = can(t.from_shop, 'buy') || can(t.to_shop, 'buy'); return { ...t, total: buy ? t.total : null, from_name: shop(t.from_shop).name, to_name: shop(t.to_shop).name, can_send: can(t.from_shop, 'transfer'), can_receive: can(t.to_shop, 'transfer'), items: t.items.map(({ buy: _b, exp: _e, ...i }) => i) } }
  const save = (s: Shop, d: Parameters<NetApi['branchSave']>[1]) => {
    if (d.name !== undefined && !d.name.trim()) throw new Error('Filial nomini yozing')
    if (d.manager_id && !c.db().members.some((m) => m.shop_id === s.id && m.user_id === d.manager_id && m.active)) throw new Error("Mas'ul xodim shu filialda ishlashi kerak")
    const { logo, copy: _c, ...x } = d; for (const [k, v] of Object.entries(x)) (s as unknown as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() || null : v
    if (logo !== undefined) s.settings = { ...(s.settings ?? {}), logo: logo || null }
  }
  const copy = (a: string, b: string, ids?: string[] | null) => { let n = 0; for (const p of c.db().products.filter((x) => x.shop_id === a && !x.archived && (!ids || ids.includes(x.id)))) if (!twin(p, b)) { c.db().products.push({ ...p, id: uid(), shop_id: b, stock: 0, reserved: 0, expires_on: null, supplier_id: null }); n++ } return n }
  const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((a, x) => a + f(x), 0)
  const BK = (s: string) => 'ombor-pro-zaxira-' + s, saved = (s: string): { day: string; at: string; data: Record<string, unknown> }[] => { try { return JSON.parse(c.box.getItem(BK(s)) || '[]') } catch { return [] } }
  const row = (r: SupportRow): SupportRow => ({ id: r.id, body: r.body, answer: r.answer, answered_at: r.answered_at, created_at: r.created_at })
  const len = (d: Record<string, unknown>, k: string) => (Array.isArray(d[k]) ? d[k] as Record<string, unknown>[] : [])

  return {
    need, can, limit,
    async branches(s) {
      mustMember(s); const wide = can(s, 'transfer')
      return { limit: limit(s), rows: inNet(root(s)).filter((h) => member(h.id) || wide).map((h): Branch => ({ id: h.id, main: !h.parent_id, name: h.name, kind: h.kind ?? 'dokon', photo_url: h.photo_url ?? null, logo: h.settings?.logo ?? null, phone: h.phone, address: h.address, lat: h.lat ?? null, lng: h.lng ?? null, hours: h.hours ?? null, opened_on: h.opened_on ?? null,
        closed: !!h.closed, close_note: h.close_note ?? null, archived_at: h.archived_at ?? null, manager_id: h.manager_id ?? null, manager: c.db().members.find((m) => m.shop_id === h.id && m.user_id === h.manager_id)?.full_name ?? null, mine: member(h.id), owner: owner(h.id) })).sort((a, b) => Number(b.main) - Number(a.main)) }
    },
    async branchAdd(s, d) { return c.tx(() => {
      const h = shop(s), u = c.db().users.find((x) => x.id === c.uid())
      if (!u || !owner(s)) throw new Error("Filialni faqat do'kon egasi ochadi"); if (h.parent_id) throw new Error("Filial bosh do'kondan ochiladi"); needNet(s)
      if (inNet(s).filter((x) => x.parent_id && !x.archived_at).length >= limit(s)) throw new Error(`Filial chegarasi: ${limit(s)} ta. Ko'paytirish uchun admin bilan bog'laning`)
      if (!d.name.trim()) throw new Error('Filial nomini yozing')
      const b: Shop = { ...h, id: uid(), name: d.name.trim(), address: null, phone: null, device_limit: 3, parent_id: h.id, settings: { ...(h.settings ?? {}) }, kind: 'dokon', photo_url: null, lat: null, lng: null, hours: null, opened_on: null, closed: false, archived_at: null, manager_id: null }
      c.db().shops.push(b); c.db().members.push({ shop_id: b.id, user_id: u.id, role: 'owner', full_name: u.name, phone: u.phone, active: true })
      save(b, { ...d, manager_id: undefined }); if (d.copy) copy(s, b.id); c.act(s, 'filial', 'Yangi filial: ' + b.name); return b.id
    }) },
    async branchSave(s, d) { c.tx(() => { need(s, 'settings'); save(shop(s), d); c.act(s, 'filial', "Filial ma'lumoti o'zgardi") }) },
    async branchState(s, to, note) { c.tx(() => {
      const h = shop(s), db = c.db(); if (!owner(s)) throw new Error("Buni faqat do'kon egasi qiladi")
      if (to === 'archive' && !h.parent_id) throw new Error("Asosiy filialni arxivlab bo'lmaydi")
      if ((to === 'close' || to === 'archive') && (db.shifts ?? []).some((x) => x.shop_id === s && !x.closed_at)) throw new Error('Avval ochiq smenani yoping')
      if (to === 'close') { h.closed = true; h.close_note = note?.trim() || null } else if (to === 'open') { h.closed = false; h.close_note = null }
      else if (to === 'archive') {
        if ((N().moves ?? []).some((t) => !t.closed && t.status !== 'draft' && [t.from_shop, t.to_shop].includes(s))) throw new Error("Yo'ldagi o'tkazma bor. Avval uni qabul qiling yoki bekor qiling")
        if (db.web?.orders.some((o) => o.shop_id === s && !['done', 'canceled', 'rejected'].includes(o.status))) throw new Error('Ochiq onlayn buyurtma bor. Avval uni yakunlang')
        h.archived_at = now()
      } else { if (inNet(root(s)).filter((x) => x.parent_id && !x.archived_at).length >= limit(s)) throw new Error("Filial chegarasi to'lgan"); h.archived_at = null }
      c.act(s, 'filial', { close: 'Filial vaqtincha yopildi', open: 'Filial ochildi', archive: 'Filial arxivlandi', restore: 'Filial arxivdan qaytdi' }[to] + (note?.trim() ? ': ' + note.trim() : ''))
    }) },
    async board(s, from, to) {
      mustMember(s); const db = c.db(), f = from.toISOString(), t = to.toISOString(), td = tashkentToday(), inR = (x: string) => x >= f && x < t
      const shops = inNet(root(s)).filter((h) => !h.archived_at && can(h.id, 'report')).map((h) => {
        const ok = can(h.id, 'profit'), all = db.sales.filter((x) => x.shop_id === h.id && !x.returned_at), ss = all.filter((x) => inR(x.created_at)), tt = all.filter((x) => tk(x.created_at) === td), ps = db.products.filter((p) => p.shop_id === h.id && !p.archived)
        const exp = (g: (iso: string) => boolean) => sum((db.expenses ?? []).filter((e) => e.shop_id === h.id && g(e.created_at)), (e) => e.amount), loss = (g: (iso: string) => boolean) => Math.round(sum((db.logs ?? []).filter((l) => l.shop_id === h.id && l.kind === 'chiqim' && g(l.created_at)), (l) => -l.delta * (l.price ?? 0)))
        const cost = (l: LSale[]) => Math.round(sum(l, (x) => db.costs?.[x.id] ?? 0)), pay = (k: 'cash' | 'card' | 'debt') => sum(ss, (x) => paysOf(x)[k]), isT = (iso: string) => tk(iso) === td, web = db.web?.orders.filter((o) => o.shop_id === h.id) ?? []
        const by = new Map<string, number>(); for (const x of all) by.set(tk(x.created_at), (by.get(tk(x.created_at)) ?? 0) + x.total)
        return { id: h.id, name: h.name, main: !h.parent_id, profit_ok: ok, revenue: sum(ss, (x) => x.total), checks: ss.length, cash: pay('cash'), card: pay('card'), debt: pay('debt'), off: sum(ss, (x) => x.discount ?? 0), cost: ok ? cost(ss) : null, expenses: ok ? exp(inR) : null, loss: ok ? loss(inR) : null,
          t_revenue: sum(tt, (x) => x.total), t_checks: tt.length, t_net: ok ? sum(tt, (x) => x.total) - cost(tt) - exp(isT) - loss(isT) : null, stock_value: ok ? Math.round(sum(ps, (p) => Math.max(0, p.stock) * p.buy_price)) : 0, low: ps.filter((p) => p.stock <= p.min_stock).length,
          debts: sum(db.contacts.filter((x) => x.shop_id === h.id && x.kind === 'customer' && x.balance > 0), (x) => x.balance), staff: db.members.filter((m) => m.shop_id === h.id && m.active).length, web_today: web.filter((o) => isT(o.created_at)).length, web_open: web.filter((o) => !['done', 'canceled', 'rejected'].includes(o.status)).length,
          shift_open: (db.shifts ?? []).some((x) => x.shop_id === h.id && !x.closed_at), trend: Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.parse(td) - (13 - i) * 86400000).toISOString().slice(0, 10); return { day: d, v: by.get(d) ?? 0 } }) }
      }).sort((a, b) => Number(b.main) - Number(a.main) || b.revenue - a.revenue)
      return { shops, transit: Math.round(sum((N().moves ?? []).filter((m) => !m.closed && m.status !== 'draft' && root(m.from_shop) === root(s) && can(m.from_shop, 'profit')), (m) => sum(m.items, (i) => onWay(i) * i.buy))) }
    },
    async stock(s) {
      mustMember(s); const g = new Map<string, StockNet>(), mv = (N().moves ?? []).filter((m) => !m.closed && m.status !== 'draft')
      for (const h of inNet(root(s)).filter((x) => !x.archived_at && member(x.id))) for (const p of c.db().products.filter((x) => x.shop_id === h.id && !x.archived)) {
        const k = (p.barcode ?? `${p.name.toLowerCase()}|${p.size ?? ''}|${p.color ?? ''}`) + '|' + p.unit, r = g.get(k) ?? { key: k, name: full(p), unit: p.unit, photo: p.photo_url, barcode: p.barcode, total: 0, way: 0, rows: [] }
        r.total = r3(r.total + Math.max(0, p.stock)); r.photo ??= p.photo_url; r.rows.push({ shop: h.id, id: p.id, stock: p.stock, reserved: p.reserved ?? 0, min: p.min_stock, sell: p.sell_price, exp: p.expires_on ?? null }); g.set(k, r)
      }
      for (const r of g.values()) r.way = r3(sum(mv, (m) => sum(m.items.filter((i) => r.rows.some((x) => x.id === i.product_id)), onWay)))
      return [...g.values()].sort((a, b) => a.name.localeCompare(b.name))
    },
    async copyCatalog(a, b, ids) { return c.tx(() => { if (!can(a, 'stock') || !can(b, 'price')) throw new Error("Ruxsat yo'q"); if (a === b || root(a) !== root(b)) throw new Error("Faqat o'z filiallaringiz orasida"); return copy(a, b, ids) }) },
    async priceIn(s, pid, sell, whole, shops) { return c.tx(() => {
      const p = c.db().products.find((x) => x.id === pid && x.shop_id === s); if (!p) throw new Error('Mahsulot topilmadi'); if (!(sell >= 0) || (whole ?? 0) < 0) throw new Error("Narx noto'g'ri"); let n = 0
      for (const b of shops) { if (!can(b, 'price') || root(b) !== root(s)) throw new Error("Bu filial narxini o'zgartirish ruxsati yo'q"); const t = b === s ? p : twin(p, b); if (!t) continue; if (t.sell_price !== sell) c.act(b, 'narx', `${t.name}: sotuv narxi ${money(t.sell_price)} → ${money(sell)}`, sell); t.sell_price = sell; if (whole != null) t.wholesale_price = whole; n++ }
      return n
    }) },

    async moves(s) { need(s, 'transfer'); return (N().moves ?? []).filter((t) => t.from_shop === s || (t.to_shop === s && t.status !== 'draft')).sort((a, b) => Number(a.closed) - Number(b.closed) || b.created_at.localeCompare(a.created_at)).slice(0, 200).map(view) },
    async moveSave(id, from, to, items, note, send) { return c.tx(() => {
      need(from, 'transfer'); const old = (N().moves ?? []).find((x) => x.id === id); if (old && old.from_shop !== from) throw new Error("Ruxsat yo'q"); if (old && old.status !== 'draft') return view(old)
      if (from === to || root(from) !== root(to)) throw new Error("Faqat o'z filiallaringiz orasida ko'chiriladi"); needNet(from)
      if (shop(from).archived_at || shop(to).archived_at) throw new Error("Arxivdagi filialga o'tkazma qilib bo'lmaydi"); if (!items.length) throw new Error('Tovar tanlanmagan')
      const no = N().no ??= {}, r = root(from), number = old?.number ?? (no[r] = (no[r] ?? 0) + 1), q = new Map<string, number>(); for (const i of items) q.set(i.product_id, r3((q.get(i.product_id) ?? 0) + i.qty))
      const rows = [...q].map(([pid, n]) => {
        const p = c.db().products.find((x) => x.id === pid && x.shop_id === from && !x.archived); if (!p) throw new Error('Mahsulot topilmadi'); if (!(n > 0) || (['dona', 'juft'].includes(p.unit) && n !== Math.trunc(n))) throw new Error("Soni noto'g'ri: " + p.name)
        const exp = p.expires_on ?? null; if (send) { const free = r3(p.stock - (p.reserved ?? 0)); if (n > free) throw new Error(`${p.name} yetarli emas. Omborda: ${fq(Math.max(0, free))}`); c.move(p, -n); c.log(from, p, 'kochdi', -n, p.buy_price, `O'tkazma #${number}: ${shop(to).name} ga`) }
        return { id: uid(), product_id: p.id, name: full(p), unit: p.unit, barcode: p.barcode, qty: n, got: 0, damaged: 0, missing: 0, back: 0, buy: p.buy_price, exp }
      })
      const t: LMove = { id, number, from_shop: from, to_shop: to, status: send ? 'sent' : 'draft', closed: false, note: note?.trim() || null, total: Math.round(sum(rows, (i) => i.qty * i.buy)), created_at: old?.created_at ?? now(), created_name: old?.created_name ?? c.name(), sent_at: send ? now() : null, sent_name: send ? c.name() : null, road_at: null, received_at: null, received_name: null, canceled_at: null, canceled_name: null, cancel_note: null, items: rows }
      N().moves = [t, ...(N().moves ?? []).filter((x) => x.id !== id)]
      if (send) { c.act(from, 'otkazma', `O'tkazma #${number} jo'natildi: ${shop(to).name}`, t.total); c.act(to, 'otkazma', `O'tkazma #${number} yo'lda: ${shop(from).name}`, t.total) }
      return view(t)
    }) },
    async moveRoad(id) { return c.tx(() => { const t = moveOf(id); need(t.from_shop, 'transfer'); if (t.status === 'sent') { t.status = 'road'; t.road_at = now() } return view(t) }) },
    async moveReceive(id, rows, note) { return c.tx(() => {
      const t = moveOf(id), db = c.db(), from = shop(t.from_shop).name; if (!can(t.to_shop, 'transfer')) throw new Error('Buni faqat qabul qiluvchi filial xodimi tasdiqlaydi'); if (t.closed || !['sent', 'road', 'part'].includes(t.status)) throw new Error("Bu o'tkazma allaqachon yakunlangan")
      let n = 0, lost = 0
      for (const r of rows) {
        const i = t.items.find((x) => x.id === r.id); if (!i) throw new Error('Qator topilmadi'); const all = r3(r.got + r.damaged + r.missing); if (Math.min(r.got, r.damaged, r.missing) < 0 || all > onWay(i)) throw new Error(i.name + ": jo'natilgandan ko'p yozilgan"); if (!all) continue; n++
        const src = db.products.find((x) => x.id === i.product_id); let p = src ? twin(src, t.to_shop) : db.products.find((x) => x.shop_id === t.to_shop && !x.archived && !!i.barcode && x.barcode === i.barcode)
        if (!p) { if (!src) throw new Error('Tovar topilmadi: ' + i.name); p = { ...src, id: uid(), shop_id: t.to_shop, stock: 0, reserved: 0, expires_on: null, supplier_id: null, archived: false }; db.products.push(p) }
        if (i.buy > 0) p.buy_price = i.buy; const say = `O'tkazma #${t.number}: ${from} dan`
        c.move(p, all); c.log(t.to_shop, p, 'kochdi', all, i.buy, say); batchPut(db, p, i.exp, r.got)
        // Kelmagan va buzilgani darhol zarar (chiqim) yoziladi: pul hisobi yo'qolib qolmaydi
        if (r.damaged + r.missing > 0) { const d = r3(r.damaged + r.missing), exp = p.expires_on, keep = (db.batches ?? []).map((b) => b.qty); p.stock = r3(p.stock - d); c.log(t.to_shop, p, 'chiqim', -d, i.buy, [r.damaged ? "Yo'lda buzilgan: " + fq(r.damaged) : '', r.missing ? 'Yetib kelmagan: ' + fq(r.missing) : ''].filter(Boolean).join(', ') + ` (o'tkazma #${t.number})`); (db.batches ?? []).forEach((b, k) => { b.qty = keep[k] ?? b.qty }); p.expires_on = exp; lost += d * i.buy }
        i.got = r3(i.got + r.got); i.damaged = r3(i.damaged + r.damaged); i.missing = r3(i.missing + r.missing)
      }
      if (!n) throw new Error('Kelgan tovar sonini yozing')
      t.closed = t.items.every((i) => onWay(i) <= 0); t.status = t.items.some((i) => i.got < i.qty) ? 'part' : 'done'; t.received_at = now(); t.received_name = c.name(); if (note?.trim()) t.note = [t.note, note.trim()].filter(Boolean).join('\n')
      c.act(t.to_shop, 'otkazma', `O'tkazma #${t.number} ${MOVE[t.status][0].toLowerCase()}: ${from}` + (lost ? ', zarar ' + money(lost) : ''), t.total); return view(t)
    }) },
    async moveCancel(id, note) { return c.tx(() => {
      const t = moveOf(id); need(t.from_shop, 'transfer'); if (t.closed) return view(t)
      if (t.status !== 'draft') {
        if (!note.trim()) throw new Error('Bekor qilish sababini yozing')
        for (const i of t.items) { const q = onWay(i); if (q <= 0) continue; const p = c.db().products.find((x) => x.id === i.product_id); if (!p) throw new Error('Tovar topilmadi: ' + i.name); p.archived = false; c.move(p, q); c.log(t.from_shop, p, 'kochdi', q, null, `O'tkazma #${t.number} bekor qilindi`); batchPut(c.db(), p, i.exp, q); i.back = r3(i.back + q) }
      }
      t.status = t.status === 'part' ? 'part' : 'canceled'; t.closed = true; t.canceled_at = now(); t.canceled_name = c.name(); t.cancel_note = note.trim() || null
      c.act(t.from_shop, 'otkazma', `O'tkazma #${t.number} bekor qilindi` + (note.trim() ? ': ' + note.trim() : '')); return view(t)
    }) },

    async staff(s) {
      need(s, 'staff'); const net = inNet(root(s)).filter((h) => !h.archived_at && can(h.id, 'staff')), by = new Map<string, Awaited<ReturnType<NetApi['staff']>>[number]>()
      for (const h of net) for (const m of c.db().members.filter((x) => x.shop_id === h.id)) { const r = by.get(m.user_id) ?? { user_id: m.user_id, name: m.full_name, phone: m.phone, role: 'seller' as const, branches: [] }; if (m.role === 'owner') r.role = 'owner'; r.branches.push({ shop: h.id, name: h.name, role: m.role, job: m.job ?? null, perms: m.perms ?? {}, active: m.active }); by.set(m.user_id, r) }
      return [...by.values()].sort((a, b) => a.role.localeCompare(b.role) || (a.name ?? '').localeCompare(b.name ?? ''))
    },
    async staffSave(s, x) { c.tx(() => {
      const db = c.db(), net = inNet(root(s)), ids = net.map((h) => h.id), mine = (u: string) => db.members.filter((m) => m.user_id === u && ids.includes(m.shop_id)); need(s, 'staff')
      const u = x.user ? mine(x.user)[0] && { id: x.user, name: mine(x.user)[0].full_name, phone: mine(x.user)[0].phone } : db.users.find((y) => phoneDigits(y.phone) === phoneDigits(x.phone))
      if (!u) throw new Error(x.user ? 'Xodim topilmadi' : "Bu raqam bilan ro'yxatdan o'tgan odam topilmadi. Xodim avval o'z telefonida ro'yxatdan o'tsin")
      if (u.id === c.uid()) throw new Error("O'z ruxsatingizni o'zgartira olmaysiz"); if (!x.shops.length) throw new Error('Kamida bitta filialni tanlang'); if (mine(u.id).some((m) => m.role === 'owner')) throw new Error("Biznes egasining ruxsati o'zgartirilmaydi")
      for (const b of x.shops) {
        if (!ids.includes(b) || !can(b, 'staff')) throw new Error("Bu filialga xodim biriktirish ruxsati yo'q"); if (!owner(b)) for (const [k] of PERMS) if (canDo({ role: 'seller', job: x.job, perms: x.perms }, k) && !can(b, k)) throw new Error("O'zingizda yo'q ruxsatni bera olmaysiz")
        const m = db.members.find((y) => y.shop_id === b && y.user_id === u.id), v = { job: x.job, perms: x.perms, active: true }; if (m) Object.assign(m, v); else db.members.push({ shop_id: b, user_id: u.id, role: 'seller', full_name: u.name ?? null, phone: u.phone, ...v })
        c.act(b, 'xodim', `Xodim: ${u.name ?? ''}, ${jobName('seller', x.job)}`)
      }
      for (const m of mine(u.id)) if (!x.shops.includes(m.shop_id) && can(m.shop_id, 'staff')) m.active = false
      const lim = limOf(s, 'staff', 's'); if (lim != null && new Set(db.members.filter((m) => ids.includes(m.shop_id) && m.active && m.role !== 'owner').map((m) => m.user_id)).size > lim) throw new Error(`Xodim chegarasi: ${lim} ta`)
    }) },
    async staffOff(s, u) { c.tx(() => { need(s, 'staff'); if (u === c.uid()) throw new Error("O'zingizni o'chira olmaysiz"); let nm = ''; for (const h of inNet(root(s))) for (const m of c.db().members) if (m.shop_id === h.id && m.user_id === u && m.role !== 'owner' && can(h.id, 'staff')) { m.active = false; nm = m.full_name ?? '' } c.act(s, 'xodim', "Xodim o'chirildi: " + nm) }) },

    async customers(s, arch) {
      mustMember(s); const td = tashkentToday()
      return c.db().contacts.filter((x) => x.shop_id === s && x.kind === 'customer' && !!x.archived === !!arch).map((x) => { const ss = c.db().sales.filter((y) => y.shop_id === s && y.contact_id === x.id && !y.returned_at), at = ss.map((y) => y.created_at).sort(), last = at.at(-1) ?? null
        return { id: x.id, name: x.name, phone: x.phone, photo_url: x.photo_url ?? null, address: x.address ?? null, note: x.note ?? null, visits: ss.length, spent: sum(ss, (y) => y.total), last_at: last, last: last ? days(td, tk(last)) : 999, since: at[0] ? tk(at[0]) : td, debt: x.balance, bonus: x.bonus ?? 0 } }).sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name))
    },
    async customer(s, id) {
      mustMember(s); const db = c.db(), x = db.contacts.find((y) => y.id === id && y.shop_id === s && y.kind === 'customer'); if (!x) throw new Error('Mijoz topilmadi')
      const of = (cid: string) => db.sales.filter((y) => y.contact_id === cid).sort((a, b) => b.created_at.localeCompare(a.created_at)), fav = new Map<string, { name: string; unit: string; qty: number; total: number; times: number }>()
      for (const y of of(id)) if (!y.returned_at) for (const i of y.items) if (i.qty > 0) { const k = i.name + '|' + i.unit, f = fav.get(k) ?? { name: i.name, unit: i.unit, qty: 0, total: 0, times: 0 }; f.qty = r3(f.qty + i.qty); f.total += i.total; f.times++; fav.set(k, f) }
      return { fav: [...fav.values()].sort((a, b) => b.times - a.times || b.total - a.total).slice(0, 6), sales: of(id).slice(0, 30).map((y) => ({ id: y.id, number: y.number, total: y.total, pay_method: y.pay_method, pay_debt: paysOf(y).debt, created_at: y.created_at, returned_at: y.returned_at ?? null, goods: y.items.map((i) => i.name).join(', ') })),
        pays: can(s, 'debt') ? db.payments.filter((p) => p.contact_id === id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30).map((p) => ({ id: p.id, amount: p.amount, method: p.method, kind: p.kind, note: p.note ?? null, created_at: p.at })) : [],
        branches: inNet(root(s)).filter((h) => member(h.id)).flatMap((h) => db.contacts.filter((y) => y.shop_id === h.id && y.kind === 'customer' && (y.id === id || (tel(x.phone).length === 9 && tel(y.phone) === tel(x.phone)))).map((y) => { const l = of(y.id).filter((z) => !z.returned_at); return { shop: h.id, name: h.name, id: y.id, debt: y.balance, spent: sum(l, (z) => z.total), visits: l.length, last_at: l[0]?.created_at ?? null } })) }
    },
    async customerFind(s, phone) {
      const t = tel(phone); if (t.length !== 9 || !member(s)) return null
      const x = c.db().contacts.find((y) => y.shop_id !== s && y.kind === 'customer' && !y.archived && tel(y.phone) === t && member(y.shop_id) && root(y.shop_id) === root(s))
      return x ? { name: x.name, phone: x.phone, address: x.address ?? null, note: x.note ?? null, photo_url: x.photo_url ?? null, shop: shop(x.shop_id).name, debt: x.balance } : null
    },
    async customerArchive(s, id, on) { c.tx(() => { need(s, 'debt'); const x = c.db().contacts.find((y) => y.id === id && y.shop_id === s); if (!x) throw new Error('Mijoz topilmadi'); if (on && x.balance) throw new Error(`Mijozda ${money(x.balance)} so'm qarz bor. Avval qarzni yoping`); x.archived = on; c.act(s, 'mijoz', (on ? 'Mijoz arxivlandi: ' : 'Mijoz arxivdan qaytdi: ') + x.name) }) },

    async alerts(s) {
      mustMember(s); const db = c.db(), h = shop(s), td = tashkentToday(), out: Alert[] = [], win = Math.min(90, Math.max(1, h.settings?.alerts?.days ?? 30)), ps = db.products.filter((p) => p.shop_id === s && !p.archived)
      for (const p of ps.filter((x) => x.stock <= x.min_stock).sort((a, b) => Number(b.stock <= 0) - Number(a.stock <= 0) || a.stock - b.stock).slice(0, 100)) out.push({ k: p.stock <= 0 ? 'out' : 'low', id: p.id, t: p.name + (p.size ? ' ' + p.size : ''), n: p.stock, u: p.unit, min: p.min_stock })
      const ex: Alert[] = []; for (const p of ps) { if (p.stock <= 0) continue; const b = (db.batches ?? []).filter((x) => x.product_id === p.id && x.qty > 0), l = b.length ? b : p.expires_on ? [{ expires_on: p.expires_on, qty: p.stock }] : []; for (const x of l) if (days(x.expires_on, td) <= win) ex.push({ k: 'exp', id: p.id, t: p.name + (p.size ? ' ' + p.size : ''), n: x.qty, u: p.unit, d: days(x.expires_on, td), at: x.expires_on }) }
      out.push(...ex.sort((a, b) => a.d! - b.d!).slice(0, 100))
      if (can(s, 'transfer')) for (const t of (N().moves ?? []).filter((x) => x.to_shop === s && !x.closed && x.status !== 'draft')) out.push({ k: 'way', id: t.id, t: shop(t.from_shop).name, n: t.number ?? 0, at: t.sent_at ?? t.created_at })
      if (can(s, 'report')) for (const f of (db.shifts ?? []).filter((x) => x.shop_id === s && x.closed_at && Date.parse(x.closed_at) > Date.now() - 7 * 86400000 && x.counted !== x.expected)) out.push({ k: 'kassa', id: f.id, t: f.closed_name ?? '', n: (f.counted ?? 0) - (f.expected ?? 0), at: f.closed_at! })
      for (const o of (db.web?.orders ?? []).filter((x) => x.shop_id === s && x.status === 'new')) out.push({ k: 'web', id: o.id, t: o.name, n: o.number, at: o.created_at })
      if (owner(s) && days(h.paid_until, td) <= 7) out.push({ k: 'tarif', t: 'Tarif', d: days(h.paid_until, td), at: h.paid_until })
      return out
    },
    async backupAuto(s) {
      if (!owner(s) || saved(s).some((b) => b.day === tashkentToday())) return false
      const data = { ...(await c.backup(s)), dastur: 'Ombor Pro', sana: now() }, l = [{ day: tashkentToday(), at: now(), data }, ...saved(s)].slice(0, 3) // brauzer xotirasi kichik: demoda 3 kunlik
      try { c.box.setItem(BK(s), JSON.stringify(l)); return true } catch { return false }
    },
    async backups(s) { return owner(s) ? saved(s).map((b): BackupRow => ({ day: b.day, at: b.at, size: JSON.stringify(b.data).length, info: { products: len(b.data, 'products').length, sales: len(b.data, 'sales').length, contacts: len(b.data, 'contacts').length } })) : [] },
    async backupGet(s, day) { const b = owner(s) && saved(s).find((x) => x.day === day); if (!b) throw new Error('Nusxa topilmadi'); return b.data },
    async backupCheck(s, d) {
      const db = c.db(), of = <T extends { shop_id: string }>(l?: T[]) => (l ?? []).filter((x) => x.shop_id === s), n = (l: Record<string, unknown>[], k: string) => sum(l, (x) => Number(x[k]) || 0)
      const cnt: [string, number, number][] = [['products', of(db.products).length, len(d, 'products').length], ['contacts', of(db.contacts).length, len(d, 'contacts').length], ['sales', of(db.sales).length, len(d, 'sales').length], ['debt_payments', of(db.payments).length, len(d, 'debt_payments').length], ['expenses', of(db.expenses).length, len(d, 'expenses').length], ['shifts', of(db.shifts).length, len(d, 'shifts').length],
        ['stock', r3(sum(of(db.products), (x) => x.stock)), r3(n(len(d, 'products'), 'stock'))], ['balance', sum(of(db.contacts), (x) => x.balance), n(len(d, 'contacts'), 'balance')], ['total', sum(of(db.sales), (x) => x.total), n(len(d, 'sales'), 'total')]]
      return cnt.map(([t, baza, nusxa]) => ({ t, baza, nusxa, ok: baza === nusxa }))
    },
    async saleTime() { /* demoda savdo darhol yoziladi */ },
    async supportSend(s, t) { c.tx(() => { mustMember(s); if (t.trim().length < 3) throw new Error('Savolingizni yozing'); const m = mem(s)!; (N().support ??= []).unshift({ id: uid(), shop_id: s, user_id: m.user_id, who: m.full_name, phone: m.phone, body: t.trim().slice(0, 2000), answer: null, answered_at: null, created_at: now() }) }) },
    async supportMine(s) { return (N().support ?? []).filter((x) => x.shop_id === s && x.user_id === c.uid()).slice(0, 20).map(row) },
    async adminSupport(id, answer) {
      if (!c.admin()) throw new Error('Faqat admin')
      if (id) c.tx(() => { if (!answer?.trim()) throw new Error('Javobni yozing'); const x = N().support?.find((y) => y.id === id); if (x) { x.answer = answer.trim(); x.answered_at = now() } })
      return (N().support ?? []).map((x) => ({ ...row(x), who: x.who, phone: x.phone, shop: c.db().shops.find((y) => y.id === x.shop_id)?.name ?? '' })).sort((a, b) => Number(!!a.answer) - Number(!!b.answer))
    },
    async adminBoard() {
      if (!c.admin()) throw new Error('Faqat admin'); const db = c.db(), td = tashkentToday(), r = db.shops.filter((x) => !x.parent_id), st = db.web?.stores ?? [], on = (x: string | null | undefined) => !!x && Date.parse(x) > Date.now(), rev = new Map<string, { web: number; tarif: number }>()
      for (const q of db.requests ?? []) if (q.status === 'approved' && (q.sum ?? 0) > 0 && q.decided_at) { const m = tk(q.decided_at).slice(0, 7), x = rev.get(m) ?? { web: 0, tarif: 0 }; x[q.kind === 'web' ? 'web' : 'tarif'] += q.sum!; rev.set(m, x) }
      return { businesses: r.length, active: r.filter((x) => !x.blocked && x.paid_until >= td).length, branches: db.shops.filter((x) => x.parent_id && !x.archived_at).length, trial: r.filter((x) => x.trial_from && days(td, x.trial_from) <= 20).length, soon: r.filter((x) => x.paid_until >= td && days(x.paid_until, td) <= 7).length, expired: r.filter((x) => x.paid_until < td).length,
        web: st.filter((x) => !x.suspended && on(x.paid_until)).length, web_trial: st.filter((x) => !x.suspended && !on(x.paid_until) && on(x.trial_until)).length, support: (N().support ?? []).filter((x) => !x.answer).length, limits: N().limits ?? {}, own: N().own ?? {},
        revenue: [...rev].map(([m, x]) => ({ m, ...x })).sort((a, b) => a.m.localeCompare(b.m)), log: (db.web?.log ?? []).slice(0, 100) }
    },
    async adminLimits(s, l) { c.tx(() => {
      if (!c.admin()) throw new Error('Faqat admin'); const d = Object.fromEntries(Object.entries(l).filter(([, v]) => v != null)) as Limits; if (Object.values(d).some((v) => !(v! >= 0 && v! <= 1000))) throw new Error('Chegara 0 dan 1000 gacha')
      if (s) (N().own ??= {})[s] = d; else N().limits = d
      ;(c.db().web ??= { stores: [], items: [], customers: [], orders: [], visits: [], log: [] }).log.unshift({ id: uid(), shop_id: s, shop: s ? shop(s).name : null, what: "Chegara o'zgardi", note: JSON.stringify(d), at: now(), who: c.name() })
    }) },
  }
}

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { CartRow, MeState, PublicStore, ShopApi, ShopItem, WebOrder } from './types'
import { kindOf, shopCats } from '../lib/kinds'
import { lost } from './err'
import type { Shown } from './fast'

export interface Note { id: number; text: string; bad?: boolean; act?: { label: string; run: () => void; quiet?: boolean } }
export interface ShopCtx {
  api: ShopApi; slug: string; store: PublicStore; items: ShopItem[] | null; byId: Map<string, ShopItem>; cats: { id: string; label: string; list: ShopItem[] }[]
  needLogin: boolean; err: string | null; reload: () => Promise<void>
  cart: CartRow[]; count: number; qtyOf: (id: string) => number; setQty: (id: string, q: number) => void; setCart: (c: CartRow[]) => void
  favs: string[]; toggleFav: (id: string) => void; recent: string[]; see: (id: string) => void
  me: MeState | null; setMe: (m: MeState) => void; askLogin: (why?: string) => Promise<boolean>; login: { why?: string; end: (ok: boolean) => void } | null
  orders: WebOrder[] | null; loadOrders: () => Promise<void>; putOrder: (o: WebOrder) => void
  /** Do'kondan kelgan o'qilmagan xabarlar */
  chatNew: number; setChatNew: (n: number) => void
  say: (text: string, o?: { bad?: boolean; act?: Note['act'] }) => void; note: Note | null
}
const Ctx = createContext<ShopCtx>(null as unknown as ShopCtx)
export const useStore = () => useContext(Ctx)
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* xotira to'la bo'lsa ham savat ishlayveradi */ } }

export function StoreProvider({ api, slug, data, err, reload, children }: { api: ShopApi; slug: string; data: Shown; err: string | null; reload: () => Promise<void>; children: ReactNode }) {
  const { store, items, need: needLogin } = data
  // Savat, sevimlilar va ko'rilganlar har do'konda alohida
  const K = { cart: 'ombor-savat-' + store.id, fav: 'ombor-sevimli-' + store.id, seen: 'ombor-korilgan-' + store.id }
  const [cart, setC] = useState<CartRow[]>(() => read<CartRow[]>(K.cart, []).filter((r) => r.id && r.qty > 0)), [favs, setFavs] = useState<string[]>(() => read(K.fav, [])), [recent, setRecent] = useState<string[]>(() => read(K.seen, []))
  const [me, setMe] = useState<MeState | null>(null), [orders, setOrders] = useState<WebOrder[] | null>(null), [login, setLogin] = useState<ShopCtx['login']>(null), [note, setNote] = useState<Note | null>(null)
  const [chatNew, setChatNew] = useState(0), timer = useRef(0)
  const say = useCallback<ShopCtx['say']>((text, o) => { const id = Date.now() + Math.random(); setNote({ id, text, ...o }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setNote(null), o?.act ? 5000 : o?.bad ? 5000 : 2600) }, [])
  const loadOrders = useCallback(async () => { setOrders(await api.orders(slug)) }, [api, slug])
  // Aloqa uzilgani uchun kirgan mijoz mehmonga aylanib qolmaydi: javob kelguncha qayta so'raladi
  useEffect(() => {
    let on = true, t = 0
    const ask = () => { clearTimeout(t); api.me(slug).then((m) => { if (!on) return; removeEventListener('online', ask); setMe(m); if (m.me) { loadOrders().catch(() => {}); if (needLogin) void reload() } }).catch((e) => { if (!on) return; if (lost(e)) t = window.setTimeout(ask, 4000); else setMe({ phone: null, me: null }) }) }
    ask(); addEventListener('online', ask)
    return () => { on = false; clearTimeout(t); removeEventListener('online', ask) }
  }, [api, slug, loadOrders])
  // Boshqa oynada savat o'zgarsa, bu yerda ham yangilanadi
  useEffect(() => {
    const st = (e: StorageEvent) => { if (e.key === K.cart) setC(read(K.cart, [])) }
    addEventListener('storage', st); return () => removeEventListener('storage', st)
  }, [K.cart])
  // Yo'ldagi buyurtma holati har sahifada o'zi yangilanadi
  const going = !!orders?.some((o) => !['done', 'canceled', 'rejected'].includes(o.status))
  useEffect(() => { if (!going) return; const f = () => { if (document.visibilityState === 'visible') loadOrders().catch(() => {}) }, t = setInterval(f, 20000); document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) } }, [going, loadOrders])
  // Yangi javob 20 soniyada bir tekshiriladi. Suhbat ochiq bo'lsa, uni suhbatning o'zi so'raydi
  const uid = me?.me?.user_id, had = useRef(0)
  useEffect(() => {
    if (!uid) { setChatNew(0); return }
    const f = () => { if (document.visibilityState !== 'visible' || document.documentElement.classList.contains('chatting')) { had.current = 0; return } api.chatNew(slug).then((n) => { setChatNew(n); if (n > had.current) dispatchEvent(new Event('ombor-javob')); had.current = n }).catch(() => {}) }
    f(); const t = setInterval(f, 20000), st = (e: StorageEvent) => { if (e.key?.startsWith('ombor-pro-demo')) f() }
    document.addEventListener('visibilitychange', f); addEventListener('storage', st); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('storage', st) }
  }, [api, slug, uid])
  const setCart = useCallback((c: CartRow[]) => { setC(c); write(K.cart, c) }, [K.cart])
  const setQty = useCallback((id: string, q: number) => setC((c) => { const n = q <= 0 ? c.filter((r) => r.id !== id) : c.some((r) => r.id === id) ? c.map((r) => (r.id === id ? { id, qty: q } : r)) : [...c, { id, qty: q }]; write(K.cart, n); return n }), [K.cart])
  const toggleFav = useCallback((id: string) => setFavs((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [id, ...f]; write(K.fav, n); return n }), [K.fav])
  const see = useCallback((id: string) => setRecent((f) => { const n = [id, ...f.filter((x) => x !== id)].slice(0, 20); write(K.seen, n); return n }), [K.seen])
  const askLogin = useCallback((why?: string) => new Promise<boolean>((res) => setLogin({ why, end: (ok) => { setLogin(null); res(ok) } })), [])
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items])
  const cats = useMemo(() => {
    const all = shopCats(kindOf(store.shop_type), store.cats).map((c) => ({ id: c.id, label: c.label, list: (items ?? []).filter((i) => i.cat === c.id) })), known = new Set(all.map((c) => c.id)), rest = (items ?? []).filter((i) => !i.cat || !known.has(i.cat))
    const l = all.filter((c) => c.list.length); return rest.length && l.length ? [...l, { id: 'boshqa', label: 'Boshqalar', list: rest }] : l
  }, [items, store])
  const putOrder = useCallback((o: WebOrder) => setOrders((l) => [o, ...(l ?? []).filter((x) => x.id !== o.id)].sort((a, b) => b.created_at.localeCompare(a.created_at))), [])
  const v: ShopCtx = { api, slug, store, items, byId, cats, needLogin, err, reload, cart, count: cart.length, qtyOf: (id) => cart.find((r) => r.id === id)?.qty ?? 0, setQty, setCart, favs, toggleFav, recent, see, me, setMe, askLogin, login, orders, loadOrders, putOrder, chatNew, setChatNew, say, note }
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

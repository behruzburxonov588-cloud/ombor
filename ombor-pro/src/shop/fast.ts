// Do'konni tez ochish: do'kon va tovarlar bitta so'rovda keladi, oxirgi ko'rinishi shu telefonda saqlanadi.
// Og'ir kutubxona (supabase-js) faqat mijoz kirganda yoki buyurtma berganda yuklanadi.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'
import { steady } from '../lib/net'
import type { PublicStore, ShopApi, ShopItem } from './types'

export interface Shown { ver: string; store: PublicStore; items: ShopItem[] | null; need: boolean }
type Reply = { ver: string; same?: boolean; store: PublicStore | null; items?: ShopItem[]; need_login?: boolean }
declare global { interface Window { __erta?: { slug: string; p: Promise<Response> } | null } }

const remote = (slug: string) => slug !== 'namuna' && !!SUPABASE_URL && !!SUPABASE_ANON_KEY
const made = new Map<string, ShopApi>()
/** Haqiqiy manba birinchi kerak bo'lganda yuklanadi, sahifa uni kutib turmaydi */
function lazy(demo: boolean, load: () => Promise<ShopApi>): ShopApi {
  let p: Promise<ShopApi> | null = null
  const get = () => (p ??= load().catch((e) => { p = null; throw e })), fns = new Map<string, unknown>()
  return new Proxy({} as ShopApi, { get: (_, k) => {
    if (k === 'demo') return demo
    if (typeof k !== 'string' || k === 'then') return undefined
    let f = fns.get(k); if (!f) fns.set(k, (f = (...a: unknown[]) => get().then((m) => (m[k as 'store'] as (...x: unknown[]) => unknown)(...a)))); return f
  } })
}
export function apiFor(slug: string): ShopApi {
  const k = slug === 'namuna' ? 'n' : remote(slug) ? 'r' : 'l'
  let a = made.get(k)
  if (!a) made.set(k, (a = k === 'n' ? lazy(true, () => import('./namuna').then((m) => m.namunaApi())) : k === 'r' ? lazy(false, () => import('./web-remote').then((m) => m.shopRemote(SUPABASE_URL, SUPABASE_ANON_KEY))) : lazy(true, () => import('../lib/api-local').then((m) => m.createLocalApi().shopWeb))))
  return a
}
/** Kirgan mijozning kaliti shu brauzerda bormi */
const signed = () => { try { return !!localStorage.getItem('ombor-xaridor') } catch { return false } }

async function ask(slug: string, ver: string): Promise<Reply> {
  const e = window.__erta; window.__erta = null
  if (e?.slug === slug) { try { const r = await e.p; if (r.ok) return await r.json() as Reply } catch { /* oddiy yo'l bilan qayta so'raladi */ } }
  // Forma ko'rinishidagi so'rov: brauzer ruxsat so'rab yana bir marta borib kelmaydi
  const r = await steady(`${SUPABASE_URL}/rest/v1/rpc/web_open?apikey=${SUPABASE_ANON_KEY}`, { method: 'POST', body: new URLSearchParams(ver ? { p_slug: slug, p_ver: ver } : { p_slug: slug }) }), j = await r.json().catch(() => null)
  if (!r.ok) throw new Error((j as { message?: string } | null)?.message ?? 'network')
  return j as Reply
}
/** null: bunday do'kon yo'q. Hech narsa o'zgarmagan bo'lsa, eski ma'lumotning o'zi qaytadi */
export async function look(slug: string, was: Shown | null): Promise<Shown | null> {
  const api = apiFor(slug); let d: Shown
  if (remote(slug)) {
    const r = await ask(slug, was?.ver ?? '')
    if (r.same && was && !was.need) { if (was.items) return was }
    else if (!r.same && !r.store) return null
    d = r.same && was ? { ...was } : { ver: r.ver, store: r.store!, items: r.items ?? [], need: !!r.need_login }
    // Faqat ro'yxatdan o'tganlarga ochiq do'kon: tovarlar mijozning o'z kaliti bilan so'raladi
    if (d.need && signed()) { const c = await api.catalog(slug); d.items = c.items; d.ver = c.need_login ? d.ver : 'kirgan'; d.need = !!c.need_login }
  } else {
    const store = await api.store(slug); if (!store) return null
    const c = store.state === 'off' ? { items: [], need_login: false } : await api.catalog(slug)
    d = { ver: '', store, items: c.items, need: !!c.need_login }
  }
  return was && JSON.stringify([was.store, was.items, was.need]) === JSON.stringify([d.store, d.items, d.need]) ? was : d
}

const key = (slug: string) => 'ombor-nusxa-' + slug
/** Oxirgi marta ko'rilgan do'kon: kutmasdan chiqadi, yangisi orqasidan keladi */
export function kept(slug: string): Shown | null {
  if (!remote(slug)) return null
  try { const x = JSON.parse(localStorage.getItem(key(slug)) ?? 'null') as (Shown & { at: number }) | null; return x && x.store?.id && x.store.state !== 'off' && Date.now() - x.at < 7 * 86400000 ? { ver: x.ver, store: x.store, items: x.items, need: x.need } : null } catch { return null }
}
export function keep(slug: string, d: Shown | null) {
  if (!remote(slug)) return
  // Faqat ro'yxatdan o'tganlarga ko'rinadigan tovarlar telefonda qoldirilmaydi
  try { if (!d || d.ver === 'kirgan') localStorage.removeItem(key(slug)); else localStorage.setItem(key(slug), JSON.stringify({ ...d, at: Date.now() })) } catch { /* xotira to'la bo'lsa, saqlamasa ham ishlaydi */ }
}

// Mijoz bir marta kirsa, hisobi yo'qolmasin. Kirish brauzer xotirasida turadi, lekin iPhone uni bir haftada tozalaydi.
// Shuning uchun hisobning zaxira kaliti do'kon manzilining cookie'sida ham turadi (joylash/worker.js › /_hisob).
// O'sha kalit bilan hisob boshqa telefonda ham ochiladi: havolaning # dan keyingi qismida, u serverga yuborilmaydi.
import { onShopSite, PANEL_URL, SHOP_URL } from '../config'

const KEY = 'ombor-xaridor-kalit', OUT = '-', MOVED = 'ombor-kochdi', RE = /^[0-9a-f-]{36}\.Aa1-[0-9a-f]{32}$/
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* yozilmasa cookie qoladi */ } }

export const valid = (k: string) => RE.test(k)
export const idOf = (email?: string | null) => /^x-([0-9a-f-]{36})@xaridor\.ombor\.pro$/.exec(email ?? '')?.[1] ?? null
export const makeKey = (id: string = crypto.randomUUID()) => `${id}.Aa1-${[...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')}`
export const cred = (k: string) => { const [id, password] = k.split('.'); return { email: `x-${id}@xaridor.ombor.pro`, password } }

const ask = (body?: string) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 5000); return fetch('/_hisob', { method: body === undefined ? 'GET' : 'POST', body, headers: { 'x-ombor': '1' }, cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(t)) }
export const localKey = () => { const k = get(KEY); return k && valid(k) ? k : null }
/** Aloqa yo'q bo'lsa xato beradi: kirgan mijoz adashib mehmonga aylanmasin */
export async function readKey(): Promise<string | null> {
  const k = get(KEY); if (k === OUT) return null
  if (k && valid(k)) return k
  if (!onShopSite()) return null
  let r: Response; try { r = await ask() } catch { throw new Error('network') }
  if (r.status >= 500) throw new Error('network')
  const x = (await r.json().catch(() => null) as { k?: string } | null)?.k
  if (x && valid(x)) { set(KEY, x); return x }
  return null
}
/** null: mijoz o'zi chiqdi, kalit ikkala joydan ham o'chadi */
export async function writeKey(k: string | null) { set(KEY, k ?? OUT); if (onShopSite()) await ask(k ?? '').catch(() => {}) }

/** Do'kon alohida manzilga ko'chgan: eski manzilda ochilgan hisob va savat bir marta yangisiga o'tadi */
export function moveOld(): Promise<boolean> {
  if (!onShopSite() || !PANEL_URL || PANEL_URL === SHOP_URL || get(MOVED)) return Promise.resolve(false)
  return new Promise((ok) => {
    const f = document.createElement('iframe'); let got = false
    const end = () => { clearTimeout(t); removeEventListener('message', on); f.remove(); ok(got) }
    const on = (e: MessageEvent) => {
      if (e.origin !== PANEL_URL || e.source !== f.contentWindow) return
      if (e.data?.ombor === 'bitdi') return end()
      if (e.data?.ombor !== 'kochdi') return
      for (const [k, v] of Object.entries(e.data.d as Record<string, string>)) if (/^ombor-(xaridor(-kalit)?$|savat-|sevimli-|korilgan-)/.test(k) && (get(k) ?? '[]') === '[]') { set(k, v); if (k === 'ombor-xaridor') got = get(k) === v; dispatchEvent(new StorageEvent('storage', { key: k })) }
      set(MOVED, '1'); f.contentWindow?.postMessage('oldim', PANEL_URL)
    }
    const t = setTimeout(end, 4000)
    addEventListener('message', on); f.hidden = true; f.title = ''; f.src = PANEL_URL + '/shop/_kochir'; document.body.appendChild(f)
  })
}

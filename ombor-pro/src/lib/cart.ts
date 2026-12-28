import { useSyncExternalStore } from 'react'
import type { CartLine, CustomerStat, Off } from './types'

// Bitta umumiy savat: sahifa almashsa ham joyida turadi.
// Kilolik va donalik tovarlar aralash bitta chekda sotiladi. Sahifa yangilansa ham saqlanadi.
// Har filialning savati alohida: filial almashsa, tovar boshqa filial nomidan sotilib ketmaydi, qaytilganda joyida turadi.
let KEY = ''
let lines: CartLine[] = []
const subs = new Set<() => void>()
function set(next: CartLine[]) {
  lines = next
  if (KEY) try { sessionStorage.setItem(KEY, JSON.stringify(next)) } catch { /* xotira to'lsa ham ishlayveradi */ }
  subs.forEach((f) => f())
}
/** Savatni shu filialnikiga almashtiradi */
export function cartFor(shopId: string) {
  const k = 'ombor-savat-' + shopId; if (k === KEY) return
  KEY = k
  try { const old = sessionStorage.getItem('ombor-savat'); if (old) { sessionStorage.setItem(k, old); sessionStorage.removeItem('ombor-savat') } const v = JSON.parse(sessionStorage.getItem(k) || '[]'); lines = Array.isArray(v) ? v : [] } catch { lines = [] }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function useCart() {
  const cur = useSyncExternalStore(subscribe, () => lines)
  return [cur, (v: CartLine[] | ((c: CartLine[]) => CartLine[])) => set(typeof v === 'function' ? v(lines) : v)] as const
}

// ---------- Kutib turgan savatlar ----------
// Mijoz pul olib kelguncha yoki narsa eslaguncha savat chetga qo'yiladi, navbat to'xtamaydi.
// Brauzer yopilsa ham saqlanadi, har do'konniki alohida.
export interface Held { id: string; at: number; lines: CartLine[]; chq: Off; cust: CustomerStat | null; sale: { key: string; id: string } }
const heldKey = (shopId: string) => 'ombor-kutmoqda-' + shopId
const heldCache = new Map<string, { raw: string; list: Held[] }>()
function readHeld(shopId: string): Held[] {
  const raw = localStorage.getItem(heldKey(shopId)) ?? '[]', c = heldCache.get(shopId)
  if (c?.raw === raw) return c.list
  let list: Held[] = []
  try { const v = JSON.parse(raw); if (Array.isArray(v)) list = v.filter((x) => Array.isArray(x?.lines) && x.lines.length) } catch { /* buzuq yozuv: bo'sh ro'yxat */ }
  heldCache.set(shopId, { raw, list }); return list
}
const heldSubs = new Set<() => void>()
export function useHeld(shopId: string) {
  const list = useSyncExternalStore((f) => {
    heldSubs.add(f); window.addEventListener('storage', f)
    return () => { heldSubs.delete(f); window.removeEventListener('storage', f) }
  }, () => readHeld(shopId))
  // Boshqa oynada o'zgargan bo'lishi mumkin, shuning uchun har safar qaytadan o'qiladi
  const change = (f: (l: Held[]) => Held[]) => { localStorage.setItem(heldKey(shopId), JSON.stringify(f(readHeld(shopId)))); heldSubs.forEach((x) => x()) }
  return [list, change, () => readHeld(shopId)] as const
}

/** Savatda shu tovardan jami nechta bor (kilolik tovar bir necha qatorda bo'lishi mumkin) */
export const inLines = (l: CartLine[], id: string) => r3(l.reduce((a, x) => a + (x.product.id === id ? x.qty : 0), 0))
/** Hozirgi savat: skaner juda tez o'qiganda ham eskirmagan holati kerak */
export const cartNow = () => lines
export const r3 = (n: number) => Math.round(n * 1000) / 1000

/** Qator summasi: bazadagi kabi aniq yaxlitlanadi (kilolik tovarda 0,001 gacha) */
export const lineSum = (l: Pick<CartLine, 'qty' | 'price'>) => Math.round((Math.round(l.qty * 1000) * l.price) / 1000)

export const offSum = (o: Off | undefined, base: number) =>
  !o || base <= 0 ? 0 : Math.min(base, o.pct ? Math.round((base * o.pct) / 100 / 100) * 100 : o.sum ?? 0)

/** Chek chegirmasi va bonusni qatorlarga bo'ladi: jami aynan `total` ga teng chiqadi */
export function spread(bases: number[], total: number): number[] {
  const all = bases.reduce((a, b) => a + b, 0)
  if (all <= 0) return bases.map(() => 0)
  const out = bases.map((b) => Math.floor((b * total) / all))
  let left = total - out.reduce((a, b) => a + b, 0)
  for (let i = 0; left > 0; i = (i + 1) % out.length) if (out[i] < bases[i]) { out[i]++; left-- }
  return out
}

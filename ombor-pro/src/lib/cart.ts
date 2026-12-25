import { useSyncExternalStore } from 'react'
import type { CartLine, Off } from './types'

// Bitta umumiy savat: "Sotish" va "Tarozi" sahifalari bir xil savatni ko'radi.
// Kilolik va donalik tovarlar aralash bitta chekda sotiladi. Sahifa yangilansa ham saqlanadi.
const KEY = 'ombor-savat'
let lines: CartLine[] = (() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]') } catch { return [] } })()
const subs = new Set<() => void>()
function set(next: CartLine[]) {
  lines = next
  try { sessionStorage.setItem(KEY, JSON.stringify(next)) } catch { /* xotira to'lsa ham ishlayveradi */ }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function useCart() {
  const cur = useSyncExternalStore(subscribe, () => lines)
  return [cur, (v: CartLine[] | ((c: CartLine[]) => CartLine[])) => set(typeof v === 'function' ? v(lines) : v)] as const
}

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

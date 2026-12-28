// Internet uzilganda kassa to'xtamaydi: naqd va karta savdosi shu kompyuterda navbatga yoziladi.
// Har savdoning o'z raqami (uuid) bor. Baza bitta raqamni ikki marta yozmaydi, shuning uchun qayta yuborish xavfsiz.
import { useSyncExternalStore } from 'react'
import { api, errText, lost } from './api'
import type { CartLine, PayMethod } from './types'

type Extra = Parameters<typeof api.sell>[5]
export interface Waiting { id: string; shop: string; user: string; at: string; lines: CartLine[]; method: PayMethod; contact: string | null; given: number | null; extra: Extra; total: number; sent?: boolean; err?: string }
const KEY = 'ombor-navbat', subs = new Set<() => void>(), NONE: Waiting[] = []
let raw: string | null = null, list: Waiting[] = NONE, busy = false
function read(): Waiting[] {
  const x = localStorage.getItem(KEY)
  if (x !== raw) { raw = x; try { list = x ? JSON.parse(x) as Waiting[] : NONE } catch { list = NONE } }
  return list
}
function write(l: Waiting[]) { if (l.length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); subs.forEach((f) => f()) }
const sub = (f: () => void) => { subs.add(f); addEventListener('storage', f); return () => { subs.delete(f); removeEventListener('storage', f) } }
export const useWaiting = (shopId: string, userId: string) => useSyncExternalStore(sub, read).filter((x) => x.shop === shopId && x.user === userId)

/** Xotiraga yozilmasa xato chiqadi: kassir savdo saqlanmaganini biladi */
export function keepSale(w: Waiting) {
  const l = read(); if (l.some((x) => x.id === w.id)) return
  try { write([...l, { ...w, lines: w.lines.map((r) => ({ ...r, product: { ...r.product, photo_url: null } })) }]) } catch { throw new Error("Internet yo'q va brauzer xotirasi to'lgan. Savdo saqlanmadi") }
}
export const dropSale = (id: string) => write(read().filter((x) => x.id !== id))
const patch = (id: string, p: Partial<Waiting>) => write(read().map((x) => (x.id === id ? { ...x, ...p } : x)))
/** Navbatdagi savdolarda ketgan tovar soni: qoldiq shu kompyuterda ham to'g'ri ko'rinadi */
export function waitingQty(shopId: string) {
  const m = new Map<string, number>()
  for (const w of read()) if (w.shop === shopId && !w.sent) for (const l of w.lines) m.set(l.product.id, (m.get(l.product.id) ?? 0) + l.qty)
  return m
}
/** Navbatni tartib bilan yuboradi. Baza qabul qilmagan savdo o'chmaydi, sababi bilan turadi */
export async function sendWaiting(userId: string, again?: string): Promise<{ ok: number; bad: number }> {
  let ok = 0, bad = 0
  if (busy || (api.mode !== 'demo' && !navigator.onLine)) return { ok, bad }
  busy = true
  try {
    for (const w of [...read()]) {
      if (w.user !== userId || (w.err && w.id !== again) || (again && w.id !== again)) continue
      try {
        if (!w.sent) { await api.sell(w.shop, w.lines, w.method, w.contact, w.given, { ...w.extra, id: w.id }); patch(w.id, { sent: true, err: undefined }) }
        // Savdo internet kelgan paytga emas, haqiqiy vaqtiga yoziladi
        await api.net.saleTime(w.id, w.at); dropSale(w.id); ok++
      } catch (e) { if (lost(e)) break; if (read().find((x) => x.id === w.id)?.sent) { dropSale(w.id); ok++ } else { patch(w.id, { err: errText(e) }); bad++ } }
    }
  } finally { busy = false }
  return { ok, bad }
}

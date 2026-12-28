import { api } from './api'
import type { Contact, ContactKind, DebtBook, DebtCredit, Installment } from './types'
import { planOf } from './installment'
import { tashkentToday } from './plan'

/** Qarzning qolgan bo'lagi: qaysi chekdan, qachon qaytarilishi kerak */
export interface OpenDebt extends DebtCredit { left: number }
export type DebtState = 'late' | 'today' | 'part' | 'active' | 'closed' | 'none'
export interface Debtor {
  c: Contact; open: OpenDebt[]; plans: Installment[]
  late: number; today: number; next: { due: string; amount: number } | null
  /** Ochiq qarzlar bo'yicha olingan jami va undan to'langani */
  taken: number; pct: number; state: DebtState; last: { at: string; amount: number } | null
  /** Barcha filiallar ko'rinishida: qarz qaysi filialda */
  shop?: { id: string; name: string }
}

/** To'lov eng eski qarzdan boshlab yopadi, shuning uchun qolgan summa eng yangi yozuvlarga tegishli */
export function debtorOf(c: Contact, credits: DebtCredit[], plans: Installment[], last: Debtor['last'], today = tashkentToday()): Debtor {
  let rest = Math.max(0, c.balance), late = 0, now = 0, taken = 0, next: Debtor['next'] = null
  const soon = (due: string, amount: number) => { if (amount > 0 && due > today && (!next || due < next.due)) next = { due, amount } }
  for (const p of plans) {
    const x = planOf(p, today); rest -= x.left; taken += p.total
    late += x.late
    for (const r of x.rows) if (r.left > 0) { if (r.due === today) now += r.left; else soon(r.due, r.left) }
  }
  const open: OpenDebt[] = []
  for (const k of credits.filter((x) => !x.inst).sort((a, b) => b.at.localeCompare(a.at))) {
    if (rest <= 0) break
    const left = Math.min(k.amount, rest); rest -= left; taken += k.amount; open.push({ ...k, left })
    if (!k.due_on) continue
    if (k.due_on < today) late += left; else if (k.due_on === today) now += left; else soon(k.due_on, left)
  }
  if (rest > 0) taken += rest // bazada yozuvi yo'q eski qoldiq
  const pct = taken > 0 ? Math.min(100, Math.max(0, Math.round((1 - Math.max(0, c.balance) / taken) * 100))) : 100
  const state: DebtState = c.balance <= 0 ? (last ? 'closed' : 'none') : late > 0 ? 'late' : now > 0 ? 'today' : pct > 0 ? 'part' : 'active'
  return { c, open: open.reverse(), plans, late, today: now, next, taken, pct, state, last }
}

export interface DebtData { list: Debtor[]; paidToday: number; total: number; count: number; late: number; lateCount: number; today: number }
export function debtData(contacts: Contact[], book: DebtBook, plans: Installment[]): DebtData {
  const by = <T extends { contact_id: string }>(l: T[]) => { const m = new Map<string, T[]>(); for (const x of l) { const a = m.get(x.contact_id); if (a) a.push(x); else m.set(x.contact_id, [x]) } return m }
  const cr = by(book.credits), pl = by(plans), la = new Map(book.last.map((x) => [x.contact_id, x]))
  const list = contacts.map((c) => debtorOf(c, cr.get(c.id) ?? [], pl.get(c.id) ?? [], la.get(c.id) ?? null))
  const sum = (f: (d: Debtor) => number) => list.reduce((a, d) => a + f(d), 0)
  return { list, paidToday: book.paid_today, total: sum((d) => Math.max(0, d.c.balance)), count: list.filter((d) => d.c.balance > 0).length, late: sum((d) => d.late), lateCount: list.filter((d) => d.late > 0).length, today: sum((d) => d.today) }
}
export async function loadDebts(shopId: string, kind: ContactKind): Promise<DebtData> {
  const [cs, book, plans] = await Promise.all([api.contacts(shopId, kind), api.debtBook(shopId, kind), kind === 'customer' ? api.installments(shopId) : Promise.resolve([])])
  return debtData(cs, book, plans)
}
/** Bir nechta filial: raqamlar qo'shiladi, har bir qarz o'z filialida qoladi */
export async function loadDebtsAll(shops: { id: string; name: string }[], kind: ContactKind): Promise<DebtData> {
  const l = await Promise.all(shops.map(async (s) => { const d = await loadDebts(s.id, kind); return { ...d, list: d.list.map((x) => ({ ...x, shop: { id: s.id, name: s.name } })) } }))
  return l.reduce((a, d) => ({ list: [...a.list, ...d.list], paidToday: a.paidToday + d.paidToday, total: a.total + d.total, count: a.count + d.count, late: a.late + d.late, lateCount: a.lateCount + d.lateCount, today: a.today + d.today }), { list: [], paidToday: 0, total: 0, count: 0, late: 0, lateCount: 0, today: 0 })
}
export const STATE: Record<DebtState, [string, string]> = { late: ["Muddati o'tgan", 'bad'], today: ["Bugun to'lashi kerak", 'warn'], part: ["Qisman to'langan", 'info'], active: ['Faol', 'info'], closed: ["To'liq yopilgan", 'ok'], none: ["Qarzi yo'q", 'ok'] }

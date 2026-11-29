import type { Installment } from './types'

// Muddatli to'lov jadvali: har oy qancha, qachon, to'langanmi
export interface PlanRow { n: number; due: string; amount: number; state: 'paid' | 'part' | 'late' | 'wait'; left: number }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function addMonthsIso(s: string, n: number) {
  const [y, m, d] = s.split('-').map(Number)
  const last = new Date(y, m - 1 + n + 1, 0).getDate()
  return iso(new Date(y, m - 1 + n, Math.min(d, last)))
}
export const dmy = (s: string) => { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}` }

export function planOf(p: Installment, today = iso(new Date())) {
  const rest = p.total - p.down
  const rows: PlanRow[] = []
  let acc = 0
  for (let i = 0; i < p.months; i++) {
    const amount = Math.max(0, i === p.months - 1 ? rest - acc : Math.min(p.monthly, rest - acc))
    const before = acc; acc += amount
    const due = addMonthsIso(p.start_date, i)
    const covered = Math.max(0, Math.min(amount, p.paid - before))
    const state: PlanRow['state'] = covered >= amount ? 'paid' : due < today ? 'late' : covered > 0 ? 'part' : 'wait'
    rows.push({ n: i + 1, due, amount, state, left: amount - covered })
  }
  const late = rows.filter((r) => r.state === 'late').reduce((a, r) => a + r.left, 0)
  const next = rows.find((r) => r.state !== 'paid') ?? null
  const paidMonths = rows.filter((r) => r.state === 'paid').length
  return { rows, rest, late, next, paidMonths, left: Math.max(0, rest - p.paid), pct: rest > 0 ? Math.min(100, Math.round((p.paid / rest) * 100)) : 100 }
}

import { tashkentToday } from '../lib/plan'
import { DatePick } from './DateField'

export const addDays = (n: number, from = tashkentToday()) => new Date(Date.parse(from) + n * 86400000).toISOString().slice(0, 10)
const QUICK: [number, string][] = [[7, '1 hafta'], [14, '2 hafta'], [30, '1 oy'], [0, 'Muddatsiz']]

/** Qarzni qaytarish kuni: tez tanlash yoki kalendar */
export function DueField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="lb">Qachon qaytaradi?
      <div className="seg due-q">{QUICK.map(([n, t]) => { const v = n ? addDays(n) : null; return <button key={n} type="button" className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button> })}</div>
      <DatePick label="Qaytarish kuni" min={tashkentToday()} empty value={value ?? ''} onChange={(v) => onChange(v || null)} />
    </div>
  )
}

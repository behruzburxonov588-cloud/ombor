import { useMemo, useState } from 'react'

export type Per = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'custom'
const PERS: [Per, string][] = [['today', 'Bugun'], ['yesterday', 'Kecha'], ['week', '7 kun'], ['month', 'Shu oy'], ['year', 'Shu yil'], ['custom', 'Boshqa sana']]
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dm = (s: string) => s.split('-').reverse().join('.')

/** Davr: [from, to) va tanlash qatori */
export function usePeriod(init: Per = 'today') {
  const [per, setPer] = useState<Per>(init)
  const [own, setOwn] = useState(() => { const t = new Date(); return { a: iso(new Date(t.getFullYear(), t.getMonth(), 1)), b: iso(t) } })
  const v = useMemo(() => {
    const t = new Date(), y = t.getFullYear(), m = t.getMonth(), d = t.getDate(), day = (n: number) => new Date(y, m, d + n)
    let from = day(0), to = day(1)
    if (per === 'yesterday') { from = day(-1); to = day(0) } else if (per === 'week') from = day(-6)
    else if (per === 'month') from = new Date(y, m, 1); else if (per === 'year') from = new Date(y, 0, 1)
    else if (per === 'custom') { const [a, b] = own.a <= own.b ? [own.a, own.b] : [own.b, own.a]; from = new Date(a + 'T00:00:00'); to = new Date(b + 'T00:00:00'); to.setDate(to.getDate() + 1) }
    const last = new Date(to); last.setDate(last.getDate() - 1)
    const a = iso(from), b = iso(last)
    return { from, to, a, b, text: a === b ? dm(a) : `${dm(a)} – ${dm(b)}` }
  }, [per, own])
  const bar = (
    <div className="per">
      <div className="seg-chips" role="group" aria-label="Davr">{PERS.map(([k, l]) => <button key={k} className={'chip' + (per === k ? ' on' : '')} aria-pressed={per === k} onClick={() => setPer(k)}>{l}</button>)}</div>
      {per === 'custom' && <div className="per-own"><input className="fld num" type="date" aria-label="Boshlanish kuni" max={iso(new Date())} value={own.a} onChange={(e) => e.target.value && setOwn({ ...own, a: e.target.value })} /><span>–</span><input className="fld num" type="date" aria-label="Tugash kuni" max={iso(new Date())} value={own.b} onChange={(e) => e.target.value && setOwn({ ...own, b: e.target.value })} /></div>}
    </div>)
  return { per, ...v, bar }
}
/** Bo'sh kunlar ham ko'rinishi uchun davrdagi hamma kun */
export function daysOf(a: string, b: string) { const out: string[] = []; for (let t = Date.parse(a); t <= Date.parse(b) && out.length < 800; t += 86400000) out.push(new Date(t).toISOString().slice(0, 10)); return out }

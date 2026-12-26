import { useRef, useState } from 'react'
import { Icon } from './Icon'

/** Chala yoki xato yozilgan sana: saqlashdan oldin tekshiriladi */
export const BAD_DATE = 'xato'
const show = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) ? v.split('-').reverse().join('.') : ''
function toIso(t: string): string {
  if (!t) return ''
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(t); if (!m) return BAD_DATE
  const iso = `${m[3]}-${m[2]}-${m[1]}`, d = new Date(iso + 'T00:00:00Z')
  return +m[3] >= 2000 && !isNaN(+d) && d.toISOString().slice(0, 10) === iso ? iso : BAD_DATE
}
const dots = (d: string) => [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('.')

/** Faqat to'g'ri sana qaytaradi. Chala yozilsa, chiqib ketganda oldingi sana qaytadi: ko'ringan sana = ishlatilgan sana */
export function DatePick({ value, onChange, label, min, max, empty }: { value: string; onChange: (v: string) => void; label: string; min?: string; max?: string; empty?: boolean }) {
  const [st, setSt] = useState({ p: value, v: value }), now = useRef(value)
  if (value !== st.p) { setSt({ p: value, v: value }); now.current = value }
  const good = (v: string) => v ? v !== BAD_DATE && (!min || v >= min) && (!max || v <= max) : !!empty
  return <span className="dt-w" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && !good(now.current)) { now.current = value; setSt({ p: value, v: value }) } }}>
    <DateField label={label} value={st.v} onChange={(v) => { now.current = v; setSt((s) => ({ ...s, v })); if (good(v) && v !== value) onChange(v) }} />
  </span>
}

/** Sana har doim kun.oy.yil ko'rinishida, brauzer tiliga bog'liq emas. Qiymat: yyyy-mm-dd, '' yoki BAD_DATE */
export function DateField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [st, setSt] = useState({ v: value, t: show(value) }), [left, setLeft] = useState(false), cal = useRef<HTMLInputElement>(null)
  if (value !== st.v) setSt({ v: value, t: show(value) }) // forma tozalanganda yoki boshqa tovar ochilganda
  const put = (t: string) => { const v = toIso(t); setSt({ v, t }); onChange(v) }
  function type(raw: string) {
    const iso = show(raw.trim()); if (iso) return put(iso) // nusxalab qo'yilgan 2027-12-31
    // «1.» yozilsa 01 bo'ladi
    const s = /\D$/.test(raw) ? raw.replace(/(^|\D)(\d)\D$/, '$10$2') : raw
    put(dots(s.replace(/\D/g, '')))
  }
  function leave() {
    setLeft(true)
    const m = /^(\d\d\.\d\d)\.(\d\d)$/.exec(st.t); if (m) put(`${m[1]}.20${m[2]}`) // 31.12.27
  }
  const bad = left && st.v === BAD_DATE
  return (
    <span className="dt-f">
      <input className={'fld num' + (bad ? ' bad' : '')} inputMode="numeric" autoComplete="off" placeholder="kun.oy.yil" maxLength={10} aria-label={label} aria-invalid={bad} value={st.t} onFocus={() => setLeft(false)} onBlur={leave} onChange={(e) => type(e.target.value)} />
      <button type="button" aria-label="Kalendardan tanlash" onClick={(e) => { e.preventDefault(); const c = cal.current; try { c?.showPicker() } catch { c?.focus() } }}><Icon name="calendar" size={18} /></button>
      <input ref={cal} type="date" tabIndex={-1} aria-hidden value={st.v === BAD_DATE ? '' : st.v} onChange={(e) => put(show(e.target.value))} />
      {bad && <small role="alert">Sanani to'liq yozing, masalan 31.12.2027</small>}
    </span>
  )
}

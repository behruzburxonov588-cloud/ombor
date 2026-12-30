import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'
import { calm } from '../lib/motion'

// Telefonning oddiy qora ro'yxati o'rniga: sayt uslubidagi tanlash oynasi.
// Telefonda pastdan chiqadi, kompyuterda tugma ostida ochiladi. Ko'p bo'lsa qidiruv bor.
export interface PickOpt { value: string; label: string; hint?: string; tone?: 'red' | 'muted' }

export function Picker({ value, onChange, options, placeholder = 'Tanlang…', title, ariaLabel, empty }: {
  value: string; onChange: (v: string) => void; options: PickOpt[]; placeholder?: string; title?: string; ariaLabel?: string; empty?: string
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const cur = options.find((o) => o.value === value)
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return s ? options.filter((o) => (o.label + ' ' + (o.hint ?? '')).toLowerCase().includes(s)) : options }, [q, options])
  useEffect(() => {
    if (!open) return
    // Ro'yxat ekran pastida qirqilib qolmasin
    pop.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [open])
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); btn.current?.focus() }

  return (
    <span className="pk">
      <button ref={btn} type="button" className={'fld pk-btn' + (cur ? '' : ' ph')} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => setOpen(!open)}>
        <span>{cur ? cur.label : placeholder}{cur?.hint ? <small> · {cur.hint}</small> : null}</span>
        <Icon name="chev" size={18} />
      </button>
      {open && (
        <>
          <div className="pk-bg" onClick={() => setOpen(false)} />
          <div ref={pop} className="pk-pop" role="listbox" aria-label={title ?? ariaLabel}>
            <div className="pk-head"><b>{title ?? placeholder}</b><button type="button" className="qb" aria-label="Yopish" onClick={() => setOpen(false)}><Icon name="x" size={16} /></button></div>
            {options.length > 7 && <div className="pk-search"><Icon name="search" size={18} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Qidirish" aria-label="Ro'yxatdan qidirish" /></div>}
            <div className="pk-list">
              {!list.length && <div className="pk-empty">{empty ?? 'Hech narsa topilmadi'}</div>}
              {list.map((o) => (
                <button type="button" key={o.value} role="option" aria-selected={o.value === value} className={'pk-opt' + (o.value === value ? ' on' : '') + (o.tone ? ' ' + o.tone : '')} onClick={() => pick(o.value)}>
                  <span><b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</span>
                  {o.value === value && <Icon name="check" size={18} />}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </span>
  )
}

/** Kam variantli tanlov uchun: tugmalar qatori (masalan birlik: dona / to'plam) */
export function Chips({ value, onChange, options, ariaLabel }: { value: string; onChange: (v: string) => void; options: PickOpt[]; ariaLabel?: string }) {
  return (
    <span className="pk-chips" role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => <button type="button" key={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </span>
  )
}

import './opt.css'
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

const One = createContext<{ now: string; set: (id: string) => void } | null>(null)

/** Shart bo'lmagan maydon: kichik tugma bo'lib turadi, bosilsa tagida ochiladi. Yozilgani tugmaning o'zida ko'rinadi. Birdaniga bittasi ochiq turadi */
export function Opt({ ic, t, s, v, show, children }: { ic: string; t: string; s?: string; v?: string | null; show?: boolean; children: ReactNode }) {
  const id = useId(), g = useContext(One)!, open = g.now === id, [seen, setSeen] = useState(!!show), body = useRef<HTMLDivElement>(null), set = g.set
  useEffect(() => { if (show) { setSeen(true); set(id) } }, [show, id, set])
  // Ochilgani pastki tugmalar ostida qolib ketmasin
  useEffect(() => { if (!open) return; const x = setTimeout(() => body.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 270); return () => clearTimeout(x) }, [open])
  return <div className={'opt' + (open ? ' on' : '') + (v ? ' set' : '')}>
    <button type="button" className="opt-h" aria-expanded={open} onClick={() => { if (open) return set(''); if (seen) return set(id); setSeen(true); let done = false; const go = () => { if (!done) { done = true; set(id) } }; requestAnimationFrame(go); setTimeout(go, 60) }}>
      <i><Icon name={ic} size={18} /></i><span className="opt-t"><b>{t}</b>{v && <em className="num">{v}</em>}</span>
    </button>
    {seen && <div className="opt-w" ref={body} inert={!open}><div className="opt-i"><div className="opt-b">{s && <p className="opt-s">{s}</p>}{children}</div></div></div>}
  </div>
}
export function Opts({ t, children }: { t?: string; children: ReactNode }) {
  const [now, set] = useState('')
  return <section className="opts">{t && <h3>{t}</h3>}<One.Provider value={{ now, set }}><div className="opts-l">{children}</div></One.Provider></section>
}

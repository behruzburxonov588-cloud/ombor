import { useRef, useState } from 'react'
import type { Product } from '../lib/types'
import { money, parseNum, qty } from '../lib/format'
import { connectScale, serialSupported, useScale } from '../lib/scale'
import { useKind } from '../lib/kind'
import { Icon } from './Icon'

const KG = [0.5, 1, 1.5, 2, 3, 5], SUM = [5000, 10000, 15000, 20000, 30000, 50000]
const r3 = (n: number) => Math.round(n * 1000) / 1000

/** Kilolab sotiladigan tovar: tayyor tugma, kilosi yoki summasi. Tarozi yoqilgan bo'lsa, og'irlik o'zi keladi */
export function WeighDialog({ p, max, onClose, onAdd }: { p: Product; max: number; onClose: () => void; onAdd: (kg: number) => void }) {
  const on = useKind().scale, scale = useScale(on)
  const [txt, setTxt] = useState('')
  const [mode, setMode] = useState<'kg' | 'sum'>('kg')
  const inp = useRef<HTMLInputElement>(null)
  const pick = (m: 'kg' | 'sum') => { setMode(m); setTxt(''); inp.current?.focus() }
  const live = scale.connected && scale.weight > 0 && !txt
  const toKg = (v: number) => mode === 'kg' ? v : p.sell_price ? r3(v / p.sell_price) : 0
  const kg = r3(live ? scale.weight : toKg(parseNum(txt)))
  const over = kg > max, ok = kg > 0 && !over && (!live || scale.stable)
  const go = () => { if (ok) onAdd(kg) }
  return (
    <div className="modal-wrap" onClick={onClose}>
      <div className="modal wg" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} role="dialog" aria-label={p.name}>
        <div className="wg-h"><div><h2>{p.name}</h2><div className="muted num">{money(p.sell_price)} so'm / kg · omborda {qty(max, 'kg')} bor</div></div><button className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={16} /></button></div>
        {on && (scale.connected
          ? <div className="wg-live"><Icon name="scale" /><span>Tarozida</span><b className="num">{qty(scale.weight, 'kg')}</b><small>{scale.weight <= 0 ? "Tovarni qo'ying" : scale.stable ? 'Tayyor' : 'Kuting…'}</small></div>
          : serialSupported() && <button className="btn sec" onClick={() => void connectScale()}><Icon name="scale" />Tarozini ulash</button>)}
        <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button className={mode === 'kg' ? 'on' : ''} onClick={() => pick('kg')}>Necha kilo</button>
          <button className={mode === 'sum' ? 'on' : ''} onClick={() => pick('sum')}>Necha pullik</button>
        </div>
        <div className="wg-q">{(mode === 'kg' ? KG : SUM).map((v) => <button key={v} className="num" disabled={toKg(v) > max} onClick={() => { const k = toKg(v); if (k > 0) onAdd(k) }}><b>{mode === 'kg' ? qty(v) + ' kg' : money(v)}</b><small>{mode === 'kg' ? money(v * p.sell_price) + " so'm" : qty(toKg(v), 'kg')}</small></button>)}</div>
        <input ref={inp} className="fld num wg-in" autoFocus inputMode="decimal" value={txt} aria-label={mode === 'kg' ? 'Necha kilo' : 'Necha pullik'} onChange={(e) => setTxt(e.target.value.replace(/[^\d.,\s]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder={mode === 'kg' ? 'yoki yozing: 1,25' : 'yoki yozing: 12 000'} />
        {over && <div className="banner err"><Icon name="alert" /><span>Omborda faqat {qty(max, 'kg')} bor</span></div>}
        <button className="btn ok big wide wg-go" disabled={!ok} onClick={go}><span>Savatga qo'shish</span>{kg > 0 && <b className="num">{qty(kg, 'kg')} · {money(kg * p.sell_price)} so'm</b>}</button>
      </div>
    </div>
  )
}

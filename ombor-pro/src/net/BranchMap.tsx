import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { formatPhone, phoneDigits } from '../lib/format'
import { fit, MAP_BY, useSlippy, wayTo } from '../lib/slippy'
import { KINDS, type Branch } from './types'
import '../shop/map.css'

/** Hamma filial bitta xaritada. Xarita yuklanmasa ham pastdagi ro'yxat ishlayveradi */
export function BranchMap({ rows, onOpen, onFix }: { rows: Branch[]; onOpen: (b: Branch) => void; onFix?: (b: Branch) => void }) {
  const on = rows.filter((b): b is Branch & { lat: number; lng: number } => b.lat != null && b.lng != null), off = rows.filter((b) => b.lat == null)
  const box = useRef<HTMLDivElement>(null), m = useSlippy(fit(on, 640, 420), 3), [sel, setSel] = useState<string | null>(on.length === 1 ? on[0].id : null), cur = on.find((b) => b.id === sel)
  const all = () => { const r = box.current?.getBoundingClientRect(), f = fit(on, r?.width ?? 640, r?.height ?? 420); m.setC(f.c); m.setZ(f.z) }
  useEffect(all, [on.map((b) => `${b.lat},${b.lng}`).join('|')])
  return <>
    <div className="mapp br-map">
      <div className="mapp-v" ref={box} role="application" aria-label="Filiallar xaritasi. Strelkalar bilan suriladi" tabIndex={0} {...m.hand}>
        {m.tiles.map((t) => <img key={t.k} src={t.u} alt="" draggable={false} style={{ transform: `translate(${t.l}px, ${t.t}px)` }} onError={() => m.setBad(true)} onLoad={() => m.setBad(false)} />)}
        {on.map((b) => { const p = m.at(b); return <button key={b.id} type="button" className={'br-pin' + (b.closed ? ' off' : '') + (sel === b.id ? ' on' : '')} style={{ transform: `translate(${p.left}px, ${p.top}px)` }} aria-label={b.name} aria-pressed={sel === b.id} onClick={() => { setSel(b.id); m.setC({ lat: b.lat, lng: b.lng }) }}><span><Icon name={b.kind === 'ombor' || b.kind === 'markaz' ? 'box' : 'home'} size={18} /><b>{b.name}</b></span></button> })}
        {m.bad && <p>Xarita yuklanmadi. Filiallar ro'yxati pastda.</p>}
        <a className="mapp-c" href={MAP_BY[1]} target="_blank" rel="noreferrer">{MAP_BY[0]}</a>
      </div>
      <div className="mapp-z"><button type="button" aria-label="Yaqinlashtirish" onClick={() => m.zoom(1)}><Icon name="plus" /></button><button type="button" aria-label="Uzoqlashtirish" onClick={() => m.zoom(-1)}><Icon name="minus" /></button>{on.length > 1 && <button type="button" aria-label="Hammasini ko'rsatish" onClick={all}><Icon name="grid" /></button>}</div>
      {cur && <div className="br-mc" role="status">
        <div><b>{cur.name}</b><small>{KINDS[cur.kind]}{cur.closed ? ', vaqtincha yopiq' : cur.hours ? `, ${cur.hours}` : ''}</small>{cur.address && <small>{cur.address}</small>}</div>
        <div className="br-ma"><a className="btn sec" href={wayTo(cur)} target="_blank" rel="noreferrer"><Icon name="send" size={18} />Yo'l ko'rsatish</a>{cur.phone && <a className="btn sec" href={'tel:+' + phoneDigits(cur.phone)}><Icon name="phone" size={18} />{formatPhone(cur.phone)}</a>}<button type="button" className="btn" onClick={() => onOpen(cur)}>Batafsil</button></div>
        <button type="button" className="qb" aria-label="Yopish" onClick={() => setSel(null)}><Icon name="x" size={16} /></button>
      </div>}
    </div>
    {off.length > 0 && <section className="card pad br-off"><b>Xaritada belgilanmagan</b>{off.map((b) => <div key={b.id}><span>{b.name}{b.address && <small>{b.address}</small>}</span>{onFix && b.owner && <button type="button" className="btn sec" onClick={() => onFix(b)}><Icon name="pin" size={18} />Joyini belgilash</button>}</div>)}</section>}
  </>
}

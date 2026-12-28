import { useState } from 'react'
import { Icon } from '../components/Icon'
import { MAP_BY, TASHKENT, useSlippy, type Pt } from '../lib/slippy'
import './map.css'

/** Xaritani surib, o'rtadagi belgini kerakli joyga keltiradi */
export function MapPick({ at, near, onPick, say }: { at: Pt | null; near?: Pt | null; onPick: (p: Pt) => void; say: (t: string) => void }) {
  const m = useSlippy({ c: at ?? near ?? TASHKENT, z: at ? 17 : near ? 14 : 12 }), [busy, setBusy] = useState(false)
  function here() {
    if (!navigator.geolocation) { say('Bu qurilma joylashuvni bera olmaydi'); return }
    setBusy(true)
    navigator.geolocation.getCurrentPosition((p) => { setBusy(false); m.setC({ lat: p.coords.latitude, lng: p.coords.longitude }); m.setZ(17) }, (e) => { setBusy(false); say(e.code === 1 ? "Joylashuvga ruxsat berilmagan. Xaritani qo'lda suring" : 'Joylashuv topilmadi') }, { enableHighAccuracy: true, timeout: 10000 })
  }
  return <div className="mapp">
    <div className="mapp-v" role="application" aria-label="Xarita. Strelkalar bilan suriladi" tabIndex={0} {...m.hand} onWheel={(e) => { if (Math.abs(e.deltaY) > 20) m.zoom(e.deltaY < 0 ? 1 : -1) }}>
      {m.tiles.map((t) => <img key={t.k} src={t.u} alt="" draggable={false} style={{ transform: `translate(${t.l}px, ${t.t}px)` }} onError={() => m.setBad(true)} onLoad={() => m.setBad(false)} />)}
      {m.bad && <p>Xarita yuklanmadi. Internetni tekshiring yoki manzilni yozib qoldiring.</p>}
      <span className="mapp-pin"><Icon name="pin" size={40} stroke={1.800} /></span>
      <a className="mapp-c" href={MAP_BY[1]} target="_blank" rel="noreferrer">{MAP_BY[0]}</a>
    </div>
    <div className="mapp-z"><button type="button" aria-label="Yaqinlashtirish" onClick={() => m.zoom(1)}><Icon name="plus" /></button><button type="button" aria-label="Uzoqlashtirish" onClick={() => m.zoom(-1)}><Icon name="minus" /></button><button type="button" aria-label="Mening joyim" disabled={busy} onClick={here}><Icon name="target" /></button></div>
    <button type="button" className="btn mapp-ok" onClick={() => onPick({ lat: Math.round(m.c.lat * 1e6) / 1e6, lng: Math.round(m.c.lng * 1e6) / 1e6 })}>Shu joyni tanlash</button>
  </div>
}

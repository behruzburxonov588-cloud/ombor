import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { seasonOf, type SeasonId } from './season'
import { LIGHTS } from './chiroq'
import './bezak.css'

/** Bezaklar 3D qilib chizilgan tayyor rasmlar (public/bezak). Sahifa ochilgandan keyin yuklanadi, tayyor bo'lgach silliq paydo bo'ladi */
const url = (n: string) => `/bezak/${n}.webp`
const FILE: Record<SeasonId, { top: string; art: string; w: number; h: number }> = {
  yangiyil: { top: 'shoda', art: 'archa', w: 572, h: 663 }, qish: { top: 'shodaq', art: 'qorbobo', w: 572, h: 650 }, bahor: { top: 'shodab', art: 'lola', w: 572, h: 650 },
  yoz: { top: 'shoday', art: 'tarvuz', w: 598, h: 546 }, kuz: { top: 'shodak', art: 'qovoq', w: 598, h: 546 },
}
function useReady(src: string) {
  const [ok, setOk] = useState('')
  useEffect(() => { let on = true; const i = new Image(); i.src = src; const go = () => on && setOk(src); (i.decode ? i.decode() : new Promise((r) => { i.onload = r })).then(go).catch(() => {}); return () => { on = false } }, [src])
  return ok === src
}
/** Yonib-o'chadigan chiroqlar shu'lasi: rasmdagi har bir chiroqning ustida. Uchta tayyor qatlam navbat bilan so'nadi, hech narsa qayta chizilmaydi */
const nur = new Map<string, string[]>()
const glow = (of: 'archa' | 'shoda') => {
  let g = nur.get(of)
  if (!g) { const { w, h, r, l } = LIGHTS[of]; nur.set(of, (g = [0, 1, 2].map((k) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><radialGradient id="n"><stop offset="0" stop-color="#FFF6D8"/><stop offset=".22" stop-color="#FFD67A" stop-opacity=".85"/><stop offset="1" stop-color="#FF9A2E" stop-opacity="0"/></radialGradient></defs>${l.filter((_, i) => i % 3 === k).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#n)"/>`).join('')}</svg>`)}")`))) }
  return g
}
const Glow = ({ of }: { of: 'archa' | 'shoda' }) => <span className="bz-l">{glow(of).map((g, i) => <i key={i} style={{ backgroundImage: g }} />)}</span>
/** Ko'rinmay qolgan bezak to'xtab turadi: telefon behuda ishlamaydi */
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => { const e = ref.current; if (!e || !('IntersectionObserver' in window)) return; const o = new IntersectionObserver(([x]) => { e.dataset.seen = x.isIntersecting ? '1' : '0' }); o.observe(e); return () => o.disconnect() }, [])
  return ref
}

/** Tepadagi gulchambar: qishda archa shoxi va sharlar, bahorda gullar, yozda mevalar, kuzda barglar */
export function Garland({ id }: { id: SeasonId }) {
  const f = url(FILE[id].top), ok = useReady(f), ref = useSeen<HTMLDivElement>()
  return <div ref={ref} className={'bz-g' + (ok ? ' on' : '')} aria-hidden>{ok && <div><b style={{ backgroundImage: `url(${f})` }} />{id === 'yangiyil' && <Glow of="shoda" />}</div>}</div>
}
/** Ipda tebranib turadigan shisha sharlar */
export const Baubles = () => <div ref={useSeen<HTMLDivElement>()} className="bz-h" aria-hidden>{['shar1', 'shar3', 'shar2'].map((n) => <i key={n}><img src={url(n)} alt="" width={240} height={336} decoding="async" draggable={false} /></i>)}</div>
/** Fasl buyumi: archa, qorbobo, lolalar, tarvuz yoki qovoq */
export function SeasonArt({ id }: { id: SeasonId }) {
  const { art, w, h } = FILE[id], ok = useReady(url(art)), ref = useSeen<HTMLSpanElement>()
  return <span ref={ref} className={'bz-a ' + id + (ok ? ' on' : '')} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden>{ok && <><img src={url(art)} alt="" draggable={false} />{id === 'yangiyil' && <><Glow of="archa" /><i className="bz-star" /></>}</>}</span>
}
export const Gift = () => <img className="bz-gift" src={url('sovga')} alt="" width={546} height={468} loading="lazy" decoding="async" draggable={false} aria-hidden />

/** Qor uch qatlam: uzoqdagisi mayda va sekin, yaqindagisi yirik va xira. Bahorda gulbarg, kuzda barg aylanib tushadi */
export function Falling({ id }: { id: SeasonId }) {
  const ref = useSeen<HTMLDivElement>()
  if (id === 'yoz') return null
  if (id === 'yangiyil' || id === 'qish') return <div ref={ref} className="bz-f qor" aria-hidden><i /><i /><i /></div>
  return <div ref={ref} className="bz-f barg" aria-hidden>{[6, 21, 37, 52, 68, 83, 94].map((x, i) => <i key={x} style={{ left: x + '%', animationDelay: `${-i * 2.7}s`, animationDuration: `${11 + (i * 5) % 7}s` }}><img src={url(id === 'bahor' ? 'gulbarg' : i % 2 ? 'barg1' : 'barg2')} alt="" style={{ width: 16 + (i * 7) % 13, animationDuration: `${3.4 + (i % 4) * .9}s` }} /></i>)}</div>
}

const seal = (() => { const n = 20, r = 45.2, a = r * Math.sin(Math.PI / n) * 1.04, p = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [(r * Math.cos(t)).toFixed(2), (r * Math.sin(t)).toFixed(2)].join(' ') }); return `M${p[0]}` + [...p.slice(1), p[0]].map((x) => `A${a.toFixed(2)} ${a.toFixed(2)} 0 0 1 ${x}`).join('') + 'Z' })()
/** Tishli muhr: bozordagi narx yorlig'i shakli. Reklamadagi rasm shuning ichida turadi */
export const Seal = ({ children, className = '', style }: { children: React.ReactNode; className?: string; style?: CSSProperties }) => <span ref={useSeen<HTMLSpanElement>()} className={'seal ' + className} style={style}><i aria-hidden><svg viewBox="-50 -50 100 100"><path d={seal} /></svg></i><span>{children}</span></span>

/** Mayda belgi: sarlavha yonida turadi, faslga qarab o'zi almashadi. n=1 shu faslning ikkinchi belgisi */
export const Mini = ({ n = 0 }: { n?: 0 | 1 }) => <i className="bz-m" style={{ backgroundImage: `url(${url(`mini-${seasonOf().id}-${n}`)})` }} aria-hidden />
/** Burchakdagi shoxcha: turgan qutining o'ng yuqori burchagiga yopishadi */
export const Twig = () => { const ref = useSeen<HTMLElement>(); return <i ref={ref} className="bz-tw" style={{ backgroundImage: `url(${url('shox-' + seasonOf().id)})` }} aria-hidden /> }

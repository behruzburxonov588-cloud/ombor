import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money, qty as fq, unitLabel } from '../lib/format'
import { useStore } from './ctx'
import { Facts } from './Home'
import { shopUrl } from './shared'
import type { ShopItem } from './types'
import { Blank, Fav, Pic, Price, Shelf, Skel, Stepper, Top, calm, fly, pics } from './bits'

export function ProductPage() {
  const { id = '' } = useParams(), s = useStore(), p = s.byId.get(id), box = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [zoom, setZoom] = useState(false), base = `/shop/${s.slug}`
  const { see } = s
  useEffect(() => { if (p) see(p.id) }, [p?.id, see])
  const near = useMemo(() => (s.items ?? []).filter((x) => x.id !== id && x.has && x.cat === p?.cat).sort((a, b) => b.pop - a.pop).slice(0, 12), [s.items, id, p?.cat])
  if (!s.items) return <><Top title="" back={base} />{s.err ? <Blank icon="alert" title="Yuklanmadi" text={s.err}><button className="btn" onClick={() => s.reload()}>Qayta urinish</button></Blank> : <Skel n={2} />}</>
  if (!p) return <><Top title="Tovar" back={base} /><Blank icon="box" title="Bu tovar endi sotilmaydi" text="Do'kon uni ro'yxatdan olgan bo'lishi mumkin."><Link className="btn" to={base + '/katalog'}>Katalogga o'tish</Link></Blank></>
  const l = pics(p), shots = l.length ? l : [null], q = s.qtyOf(p.id)
  async function share() {
    const url = `${shopUrl(s.slug)}/t/${p!.id}`
    try { if (navigator.share) await navigator.share({ title: p!.name, url }); else { await navigator.clipboard.writeText(url); s.say('Havola nusxalandi') } } catch (e) { if ((e as Error).name !== 'AbortError') s.say("Havolani nusxalab bo'lmadi", { bad: true }) }
  }
  const go = (n: number) => box.current?.scrollTo({ left: n * box.current.clientWidth, behavior: calm() ? 'auto' : 'smooth' })
  return <div className="prod" data-id={p.id}>
    <Top title="" back={base}><button type="button" className="rb" aria-label="Ulashish" onClick={share}><Icon name="share" size={20} /></button><Fav id={p.id} name={p.name} /></Top>
    <div className="prod-g">
      <div className="gal"><div ref={box} className="gal-s" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{shots.map((u, i) => <button key={i} type="button" aria-label="Rasmni kattalashtirish" onClick={() => setZoom(true)}><Pic src={u} name={p.name} eager={!i} /></button>)}</div>
        {shots.length > 1 && <p>{shots.map((_, i) => <button key={i} type="button" className={i === at ? 'on' : ''} aria-label={`${i + 1}-rasm`} aria-current={i === at} onClick={() => go(i)} />)}</p>}</div>
      <div className="prod-i"><h1>{p.name}</h1><Price p={p} /><Sizes p={p} />
        <p className={'avail' + (p.has ? '' : ' no')}>{!p.has ? 'Hozir qolmagan' : p.left != null ? `Faqat ${fq(p.left, p.unit)} qoldi` : 'Sotuvda bor'}</p>
        {p.about && <p className="txt">{p.about}</p>}
        {p.max != null && <p className="hint">Bitta buyurtmada ko'pi bilan {fq(p.max, p.unit)}.</p>}
        <div className="buy">{!p.has ? <button className="btn wide" disabled>Qolmagan</button> : q ? <><Stepper p={p} big /><Link className="btn wide" to={base + '/savat'}>Savatga o'tish<b key={q}>{money(p.price * q)}</b></Link></> : <button className="btn wide" onClick={() => { fly(box.current); s.setQty(p.id, 1); s.say("Savatga qo'shildi") }}><Icon name="bag" size={20} />Savatga qo'shish{p.unit !== 'dona' && <small>1 {unitLabel(p.unit)}</small>}</button>}</div>
        <Link className="askq" to={`${base}/chat?t=${p.id}`}><Icon name="chat" size={20} />Shu tovar haqida savol berish</Link>
        <Facts />
      </div></div>
    <Shelf title="O'xshash tovarlar" list={near} />
    {zoom && <Zoom src={shots[at]} name={p.name} onClose={() => setZoom(false)} />}
  </div>
}
function Zoom({ src, name, onClose }: { src: string | null; name: string; onClose: () => void }) {
  const [big, setBig] = useState(false), x = useRef<HTMLButtonElement>(null)
  useEffect(() => { const was = document.activeElement as HTMLElement | null; x.current?.focus(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', f); return () => { removeEventListener('keydown', f); was?.focus?.() } }, [onClose])
  return <div className="zoom" role="dialog" aria-modal="true" aria-label={name}><div className={big ? 'big' : ''} onClick={() => setBig(!big)}><Pic src={src} name={name} eager /></div><button ref={x} type="button" className="rb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={22} /></button></div>
}

/** Bitta tovarning hajmlari: 0,5 l, 1 l, 1,5 l. Bosilsa o'sha idish ochiladi */
function Sizes({ p }: { p: ShopItem }) {
  const { items, slug } = useStore(), l = (items ?? []).filter((x) => x.size && x.base && x.base === p.base && x.cat === p.cat)
  if (!p.size || l.length < 2) return null
  return <nav className="szs" aria-label="Hajmi">{l.sort((a, b) => vol(a.size!) - vol(b.size!) || 0).map((x) => <Link key={x.id} replace to={`/shop/${slug}/t/${x.id}`} className={(x.id === p.id ? 'on' : '') + (x.has ? '' : ' off')} aria-current={x.id === p.id || undefined}><b>{x.size}</b><small>{x.has ? money(x.price) : 'Qolmagan'}</small></Link>)}</nav>
}
/** Hajmni solishtirish uchun songa aylantiradi: "500 ml" = 0,5, "1,5 l" = 1,5 */
const vol = (s: string) => parseFloat(s.replace(',', '.')) / (/(^|\d|\s)(ml|g|gr)$/i.test(s.trim()) ? 1000 : 1)

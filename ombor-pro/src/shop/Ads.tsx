import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money, qty as fq } from '../lib/format'
import { useStore } from './ctx'
import { Card, Pic, calm, fly, hasPic, pct } from './bits'
import { lookOf, running, seasonOf, untilText, type Look } from './season'
import { Baubles, Falling, Garland, Gift, Seal, SeasonArt } from './Bezak'
import type { Banner, ShopItem } from './types'

const paint = (l: Look) => ({ '--bg': l.bg, '--ik': l.ink, '--acc': l.acc }) as CSSProperties
const Cost = ({ p }: { p: ShopItem }) => <span className="pp"><b>{money(p.price)} so'm</b>{p.old && <s>{money(p.old)}</s>}</span>
const Left = ({ d }: { d?: string | null }) => { const t = untilText(d); return t ? <span className="ad-u"><Icon name="clock" size={15} stroke={2.2} />{t}</span> : null }

interface Slide { key: string; look: Look; title: string; text: string; to: string; btn: string; photo?: string | null; p?: ShopItem; fan?: ShopItem[]; art?: ReactNode; note?: ReactNode; fest?: boolean }
const useTo = () => { const { slug } = useStore(), base = `/shop/${slug}`; return (b: Banner) => base + (b.product ? `/t/${b.product}` : b.cat ? `/katalog?k=${encodeURIComponent(b.cat)}` : '/katalog') }
/** Eski bannerlarda joyi yozilmagan: birinchisi katta, qolgani kichik */
const placeOf = (b: Banner, i: number) => b.place ?? (i ? 'kichik' : 'katta')

/** Odam tegmaguncha o'zi suriladigan qator. Ko'rinmay turganda va yashirin sahifada to'xtaydi */
function useSlider(n: number, ms: number) {
  const row = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [auto, setAuto] = useState(() => !calm())
  const go = (i: number) => { const r = row.current, c = r?.children[i] as HTMLElement | undefined; if (r && c) r.scrollTo({ left: c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' }) }
  useEffect(() => { if (!auto || n < 2) return; const t = setInterval(() => { const r = row.current; if (document.hidden || !r) return; const b = r.getBoundingClientRect(); if (b.bottom > 80 && b.top < innerHeight) go((at + 1) % n) }, ms); return () => clearInterval(t) }, [auto, at, n, ms])
  const onScroll = () => { const r = row.current; if (!r) return; const m = r.scrollLeft + r.clientWidth / 2; let k = 0, d = Infinity; [...r.children].forEach((c, i) => { const x = Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - m); if (x < d) { d = x; k = i } }); setAt(k) }
  return { row, at: Math.min(at, Math.max(0, n - 1)), go, onScroll, hold: { onPointerDown: () => setAuto(false), onFocus: () => setAuto(false) } }
}
const Dots = ({ n, at, go }: { n: number; at: number; go: (i: number) => void }) => n < 2 ? null : <p className="ban-d">{Array.from({ length: n }, (_, i) => <button key={i} type="button" className={i === at ? 'on' : ''} aria-label={`${i + 1}-reklama`} aria-current={i === at} onClick={() => go(i)} />)}</p>

function useSlides(): Slide[] {
  const s = useStore(), { store, items, byId, slug } = s, to = useTo(), base = `/shop/${slug}`
  return useMemo(() => {
    const out: Slide[] = store.banners.filter((b, i) => placeOf(b, i) === 'katta' && running(b)).map((b, i) => { const p = b.product ? byId.get(b.product) : undefined; return { key: 'e' + i, look: lookOf(b.look), title: b.title, text: b.text, to: to(b), btn: p ? "Tovarni ko'rish" : "Tovarlarni ko'rish", photo: b.photo ?? (p && hasPic(p) ? '' : null), p, note: <Left d={b.until} /> } })
    const c = store.conf, live = (items ?? []).filter((x) => x.has), pics = live.filter(hasPic), fest = c.season === 'off' ? null : seasonOf()
    // Egasi reklama qo'ymagan bo'lsa ham bosh sahifa bo'sh turmaydi. Faqat haqiqiy ma'lumot: narx, chegirma va do'kon sharti
    if (c.ads_auto !== false && out.length < 2) {
      if (fest) out.push({ key: 'fasl', look: lookOf(fest.look), title: fest.title, text: fest.text, to: base + '/katalog', btn: "Tovarlarni ko'rish", art: <SeasonArt id={fest.id} />, note: fest.count && <span className="ad-u"><Icon name="clock" size={15} stroke={2.2} />{fest.count}</span>, fest: true })
      const best = [...live].filter((x) => x.old && hasPic(x) && !store.banners.some((b) => b.product === x.id)).sort((a, b) => pct(b) - pct(a))[0]
      if (best) out.push({ key: 'arzon', look: lookOf('olov'), title: best.name[0].toUpperCase() + best.name.slice(1), text: `${pct(best)}% arzonroq: ${money(best.old! - best.price)} so'm tejaysiz`, to: `${base}/t/${best.id}`, btn: "Tovarni ko'rish", photo: best.photo ?? best.photos[0] ?? '', p: best })
      if (c.delivery && (!c.fee || c.free_from) && !c.zones.length) out.push({ key: 'yetkazish', look: lookOf('tun'), title: 'Bepul yetkazamiz', text: c.fee ? `${money(c.free_from)} so'mdan boshlab bepul` : "Har qanday buyurtma uchun", to: base + '/katalog', btn: 'Buyurtma berish', art: <span className="ad-ic"><Icon name="truck" size={96} stroke={1.300} /></span> })
    }
    if (!out.length) out.push(store.banner ? { key: 'eski', look: lookOf(null), title: '', text: '', to: base + '/katalog', btn: '', photo: store.banner } : { key: 'ozi', look: lookOf(null), title: store.about ? store.welcome : store.name, text: store.about || store.welcome, to: base + '/katalog', btn: "Tovarlarni ko'rish", fan: pics.sort((a, b) => Number(b.featured) - Number(a.featured) || b.pop - a.pop).slice(0, 3) })
    return out.slice(0, 5)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, items, byId, base])
}

/** Bosh sahifa tepasidagi katta reklama. Surilganda butun tepa qism shu reklama rangiga o'tadi */
export function Hero() {
  const s = useStore(), l = useSlides(), { row, at, go, onScroll, hold } = useSlider(l.length, 6500), look = l[at]?.look, box = useRef<HTMLElement>(null), fest = s.store.conf.season === 'off' ? null : seasonOf()
  useEffect(() => {
    const e = box.current?.closest<HTMLElement>('.shop'); if (!e || !look) return
    e.style.setProperty('--sky', look.bg); e.style.setProperty('--ski', look.ink)
    const m = document.querySelector('meta[name="theme-color"]'), sky = e.querySelector('.sky'), t = setTimeout(() => { if (m && sky) m.setAttribute('content', getComputedStyle(sky).backgroundColor) }, 600)
    return () => clearTimeout(t)
  }, [look])
  useEffect(() => () => { document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.store.color) }, [s.store.color])
  return <section ref={box} className={'ads' + (l.length < 2 ? ' one' : '')} aria-label="Reklama" {...hold}>
    {fest && <Falling id={fest.id} />}{fest?.id === 'yangiyil' && <Baubles />}
    <div className="ad-r" ref={row} onScroll={onScroll}>{l.map((x, i) => <Poster key={x.key} x={x} first={!i} on={i === at} />)}</div>
    <Dots n={l.length} at={at} go={go} />
  </section>
}
function Poster({ x, first, on }: { x: Slide; first: boolean; on: boolean }) {
  const s = useStore(), box = useRef<HTMLDivElement>(null), n = x.p ? s.qtyOf(x.p.id) : 0, words = !!(x.title || x.text)
  if (!words) return <Link className="ad wide" to={x.to} style={paint(x.look)} aria-label="Reklamani ochish" draggable={false}><img src={x.photo ?? ''} alt="" draggable={false} /></Link>
  const pic = x.photo != null || x.art || x.fan?.length
  return <div className={'ad' + (first ? ' first' : '') + (pic ? '' : ' plain')} ref={box} style={paint(x.look)} inert={!on}>
    <div className="ad-t">{x.note}<h2 className={x.title.length > 26 || /\S{10}/.test(x.title) ? 'long' : ''}>{x.title}</h2>{x.text && <p>{x.text}</p>}
      {x.p?.has ? n ? <Link className="btn ad-b" to={`/shop/${s.slug}/savat`}><Icon name="check" size={18} />Savatda {fq(n, x.p.unit)}</Link> : <button type="button" className="btn ad-b" onClick={() => { fly(box.current?.querySelector('.seal > span')); s.setQty(x.p!.id, 1) }}>Savatga qo'shish</button> : x.btn && <Link className="btn ad-b" to={x.to}>{x.btn}</Link>}</div>
    {x.fan?.length ? <div className={'ad-p fan n' + x.fan.length} aria-hidden>{x.fan.map((t) => <Seal key={t.id}><Pic src={t.photo ?? t.photos[0]} name={t.name} eager /></Seal>)}</div>
      : x.art ? <div className="ad-p art" aria-hidden>{x.art}</div>
        : pic ? <Link className="ad-p" to={x.to} aria-label={x.title} draggable={false}><Seal>{x.p ? <Pic src={x.photo || (x.p.photo ?? x.p.photos[0])} name={x.p.name} eager={first} /> : <img src={x.photo ?? ''} alt="" draggable={false} />}</Seal>{x.p && <Cost p={x.p} />}</Link> : null}
  </div>
}

/** Kichik reklamalar: keyingisi chetidan ko'rinib turadi */
export function Strip() {
  const { store, byId } = useStore(), to = useTo(), l = store.banners.filter((b, i) => placeOf(b, i) === 'kichik' && running(b)), { row, at, go, onScroll, hold } = useSlider(l.length, 5500)
  if (!l.length) return null
  return <section className={'bans' + (l.length < 2 ? ' one' : '')} aria-label="E'lonlar" {...hold}>
    <div className="ban-r" ref={row} onScroll={onScroll}>{l.map((b, i) => { const p = b.product ? byId.get(b.product) : undefined, words = !!(b.title || b.text), k = b.look ? lookOf(b.look) : [lookOf('bahor'), lookOf('quyosh'), lookOf('gul'), lookOf('qor')][i % 4]
      return <Link key={i} className={'ban' + (words ? '' : ' wide')} style={paint(k)} to={to(b)} aria-label={words ? undefined : "E'lonni ochish"} draggable={false}>{words && <span className="ban-t"><Left d={b.until} /><b>{b.title}</b>{b.text && <small>{b.text}</small>}{p && <Cost p={p} />}</span>}{(b.photo || p) && (words ? <Seal>{p && !b.photo ? <Pic src={p.photo ?? p.photos[0]} name={p.name} /> : <img src={b.photo!} alt="" loading="lazy" draggable={false} />}</Seal> : <img src={b.photo!} alt="" loading="lazy" draggable={false} />)}</Link> })}</div>
    <Dots n={l.length} at={at} go={go} />
  </section>
}

/** Aksiya peshtaxtasi: soyabon tagida tanlangan tovarlar qatori va tugash muddati */
export function Stalls() {
  const { store, byId, items, slug } = useStore(), to = useTo()
  const fest = store.conf.season === 'off' ? null : seasonOf().id
  const l = store.banners.filter((b, i) => placeOf(b, i) === 'panel' && running(b)).map((b) => ({ b, list: (b.items?.length ? b.items.map((id) => byId.get(id)) : (items ?? []).filter((x) => (b.cat ? x.cat === b.cat : x.old))).filter((x): x is ShopItem => !!x && x.has).slice(0, 12) })).filter((x) => x.list.length)
  return <>{l.map(({ b, list }, i) => <section key={i} className={'stall' + (fest && !i ? ' bez' : '')} style={paint(lookOf(b.look))} aria-label={b.title || 'Aksiya'}>
    {fest && !i && <span className="stall-a">{fest === 'yangiyil' ? <Gift /> : <SeasonArt id={fest} />}</span>}<i className="ayvon" aria-hidden />
    <header><Link to={b.cat || b.product ? to(b) : `/shop/${slug}/katalog${b.items?.length ? '' : '?s=off'}`}><h2>{b.title || 'Aksiya'}</h2><Icon name="chev" size={22} stroke={2.6} /></Link><Left d={b.until} />{b.text && <p>{b.text}</p>}</header>
    <div className="row">{list.map((p, k) => <Card key={p.id} p={p} i={k} />)}</div>
  </section>)}</>
}

export const HangLights = () => { const { store } = useStore(); return store.conf.season !== 'off' ? <Garland id={seasonOf().id} /> : null }

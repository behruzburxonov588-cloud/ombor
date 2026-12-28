import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { formatPhone, money } from '../lib/format'
import type { ShopItem } from './types'
import { useStore } from './ctx'
import { HangLights, Hero, Stalls, Strip } from './Ads'
import { running } from './season'
import { Blank, Grid, Pic, Shelf, Skel, pct } from './bits'
import { Mark } from './App'
import { DAYS, mapUrl, openNow } from './shared'
import { Falling, Mini, Twig } from './Bezak'
import { seasonOf } from './season'

export function Home() {
  const s = useStore(), { store, items, slug, byId } = s, base = `/shop/${slug}`, open = openNow(store.hours), find = useRef<HTMLAnchorElement>(null), [past, setPast] = useState(false)
  // Ochilish pardasi ko'tarilguncha bosh sahifa harakatlari kutib turadi
  const [wait, setWait] = useState(() => (document.documentElement.dataset.parda ? '.6s' : '.05s'))
  useEffect(() => { const t = setTimeout(() => setWait('0s'), 3200); return () => clearTimeout(t) }, [])
  // Tepadagi qidiruv ko'rinmay qolsa, uning o'rniga yopishqoq qatori tushadi
  useEffect(() => { const e = find.current; if (!e) return; const o = new IntersectionObserver(([x]) => setPast(!x.isIntersecting && x.boundingClientRect.top < 0)); o.observe(e); return () => o.disconnect() }, [])
  const panel = store.banners.some((b) => b.place === 'panel' && running(b)), few = (items?.length ?? 0) <= 6
  const sets = useMemo(() => {
    const all = items ?? [], l = all.filter((p) => p.has), often = new Map<string, number>()
    for (const o of s.orders ?? []) for (const i of o.items) often.set(i.product_id, (often.get(i.product_id) ?? 0) + 1)
    return { off: l.filter((p) => p.old).sort((a, b) => pct(b) - pct(a)).slice(0, 12), pop: l.filter((p) => p.pop > 0).sort((a, b) => b.pop - a.pop).slice(0, 12), all: [...l].sort((a, b) => Number(b.featured) - Number(a.featured) || b.pop - a.pop).concat(all.filter((p) => !p.has)).slice(0, 20),
      mine: [...often].sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter((p): p is ShopItem => !!p).slice(0, 12) }
  }, [items, s.orders, byId])
  const chat = <Link className="rb chb" to={base + '/chat'} aria-label={s.chatNew ? `Chat, ${s.chatNew} ta yangi xabar` : "Do'konga yozish"}><Icon name="chat" size={22} />{s.chatNew > 0 && <em>{s.chatNew}</em>}</Link>
  return <div className="home" style={{ '--wait': wait } as CSSProperties}>
    <div className="sky">
      <HangLights />
      <header className="hero">
        <div className="hero-t"><Mark s={store} size={42} /><div><h1>{store.name}</h1>{open && <span className={'st' + (open.open ? ' on' : '')}>{open.text}</span>}</div>{chat}</div>
        <div className="hs"><Link ref={find} to={base + '/katalog?q='} className="find"><Icon name="search" size={20} />Nima qidiryapsiz?</Link></div>
      </header>
      <Hero />
    </div>
    <Quick on={past} chat={chat} />
    <Trust />
    {!items ? s.err ? <Blank icon="alert" title="Tovarlar yuklanmadi" text={s.err}><button className="btn" onClick={() => s.reload()}>Qayta urinish</button></Blank> : <div className="shelf"><Skel /></div> : !items.length ? <Blank icon="box" title="Tovarlar tez orada" text="Do'kon hali tovarlarini qo'shmagan." /> : <>
      <Cats />
      <Strip />
      <Stalls />
      {!few && <>{!panel && <Shelf title="Chegirmada" list={sets.off} to={base + '/katalog?s=off'} tone="deal" />}
        <Shelf title="Siz ko'p oladiganlar" list={sets.mine} />
        <Shelf title="Ko'p sotilayotgan" list={sets.pop} to={base + '/katalog?s=pop'} /></>}
      <section className="shelf"><header><h2>Hamma tovarlar<Mini /></h2></header><Grid list={sets.all} /></section>
      {items.length > sets.all.length && <p className="all"><Link className="btn" to={base + '/katalog'}>Hamma {items.length} ta tovarni ko'rish</Link></p>}
    </>}
    <About />
  </div>
}

function Cats() {
  const s = useStore()
  if (s.cats.length < 2) return null
  return <nav className="cats" aria-label="Kategoriyalar">{s.cats.map((c) => { const p = c.list.find((x) => x.photo) ?? c.list[0]; return <Link key={c.id} to={`/shop/${s.slug}/katalog?k=${encodeURIComponent(c.id)}`}><b>{c.label}</b><span><Pic src={p.photo ?? p.photos[0]} name={p.name} /></span></Link> })}</nav>
}

/** Do'kon shartlari: hammasi egasi kiritgan sozlamadan */
function useFacts() {
  const { store } = useStore(), c = store.conf, open = openNow(store.hours), low = c.zones.length ? Math.min(...c.zones.map((z) => z.fee)) : c.fee
  return [
    c.delivery && ['truck', 'Uyga yetkazamiz', (low ? `${money(low)} so'm${c.zones.length > 1 ? 'dan' : ''}` : 'Bepul') + (low && c.free_from ? `, ${money(c.free_from)} dan bepul` : '')],
    c.pickup && ['bag', "O'zingiz olib ketasiz", store.address ?? `${c.prep_min} daqiqada tayyor`],
    c.cash || c.card ? ['cash', "Olganda to'laysiz", c.cash && c.card ? 'Naqd pul yoki karta' : c.cash ? 'Naqd pul' : 'Karta orqali'] : ['send', "Kartaga o'tkazma", 'Chekini chatga yuborasiz'],
    open && ['clock', open.open ? 'Hozir ochiqmiz' : 'Hozir yopiqmiz', open.text.replace(/^(Ochiq|Yopiq), /, '')],
  ].filter(Boolean).map((r) => (r as string[]).map((x) => x.replace(/(\d) (?=\d)/g, '$1\u00a0')))
}
export function Facts() { return <ul className="facts">{useFacts().map(([ic, t, d]) => <li key={t}><Icon name={ic} size={24} stroke={1.8} /><div><b>{t}</b><span>{d}</span></div></li>)}</ul> }
/** Bitta qator ishonch: bosilsa qolgan shartlar ochiladi */
function Trust() {
  const l = useFacts(), [ic, t, d] = l[0]
  return <><details className="trust"><summary><Icon name={ic} size={22} /><span><b>{t}</b> {d}</span><Icon name="chev" size={18} stroke={2.2} /></summary><Facts /></details><div className="wide-f"><Facts /></div></>
}
function Quick({ on, chat }: { on: boolean; chat: React.ReactNode }) {
  const s = useStore()
  return <div className={'quick' + (on ? ' on' : '')} inert={!on}><div><Link to={`/shop/${s.slug}/katalog?q=`} className="find"><Icon name="search" size={20} />Nima qidiryapsiz?</Link>{chat}</div></div>
}

export function About() {
  const { store } = useStore(), c = store.conf, day = (new Date(Date.now() + 5 * 3600000).getUTCDay() || 7) + '', has = Object.keys(store.hours).length > 0
  const soc = Object.entries(store.social)
  return <footer className="about">{store.conf.season !== 'off' && <><Falling id={seasonOf().id} /><Twig /></>}
    <div className="about-n"><h2>{store.name}</h2>{store.about && <p>{store.about}</p>}
      {soc.length > 0 && <p className="soc">{soc.map(([k, u]) => <a key={k} href={u} target="_blank" rel="noreferrer">{k[0].toUpperCase() + k.slice(1)}</a>)}</p>}</div>
    {(store.address || store.phone) && <div><h3>Manzil va aloqa</h3>{store.address && <p>{store.address}</p>}{store.lat != null && store.lng != null && <a href={mapUrl(store.lat, store.lng)} target="_blank" rel="noreferrer">Xaritada ochish</a>}{store.phone && <a href={'tel:' + store.phone}>{formatPhone(store.phone)}</a>}</div>}
    {has && <div><h3>Ish vaqti</h3><dl>{DAYS.map((d, i) => { const h = store.hours[i + 1]; return <div key={d} className={String(i + 1) === day ? 'now' : ''}><dt>{d}</dt><dd>{h ? h.join('–') : 'dam olish'}</dd></div> })}</dl></div>}
    {c.delivery && <div><h3>Yetkazib berish</h3><dl>{c.zones.length ? c.zones.map((z) => <div key={z.name}><dt>{z.name}</dt><dd>{z.fee ? money(z.fee) + " so'm" : 'bepul'}</dd></div>) : <div><dt>Shahar bo'ylab</dt><dd>{c.fee ? money(c.fee) + " so'm" : 'bepul'}</dd></div>}</dl>{c.free_from > 0 && <p>{money(c.free_from)} so'mdan yuqori buyurtma bepul yetkaziladi.</p>}</div>}
  </footer>
}

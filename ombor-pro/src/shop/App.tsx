import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { formatPhone, initials, money } from '../lib/format'
import type { PublicStore } from './types'
import { apiFor, keep, kept, look, type Shown } from './fast'
import { errText } from './err'
import { inkOn, openNow, textOf } from './shared'
import { Falling, Garland } from './Bezak'
import { seasonOf } from './season'
import { StoreProvider, useStore } from './ctx'
import { calm, useSum } from './bits'
import { Home } from './Home'
import { Catalog } from './Catalog'
import { ProductPage } from './Product'
import { Cart, Checkout } from './Cart'
import { OrderPage, Orders } from './Orders'
import { Profile } from './Profile'
import { Login } from './Login'
import { Chat } from './Chat'
import { BranchPick } from './Branch'
import { KeyIn } from './KeyIn'

export function Off({ title, text, logo, children }: { title: string; text?: string; logo?: ReactNode; children?: ReactNode }) {
  return <main className="off-page">{logo ?? <span className="off-ic"><Icon name="bag" size={40} stroke={1.600} /></span>}<h1>{title}</h1>{text && <p>{text}</p>}{children}</main>
}
export const Mark = ({ s, size = 40 }: { s: Pick<PublicStore, 'logo' | 'name'>; size?: number }) => <span className="mark" style={{ width: size, height: size, fontSize: size * .38 }}>{s.logo ? <img src={s.logo} alt="" /> : initials(s.name)}</span>

export function ShopRoot() { const slug = (useParams().slug ?? '').toLowerCase(); return <Opening key={slug} slug={slug} /> }
function Opening({ slug }: { slug: string }) {
  const [st, setSt] = useState<Shown | null>(() => kept(slug)), [err, setErr] = useState<string | null>(null), [gone, setGone] = useState(false), now = useRef(st), run = useRef(0), last = useRef(0)
  const reload = useCallback(async () => {
    const n = ++run.current; last.current = Date.now()
    try { const d = await look(slug, now.current); if (n !== run.current) return; setErr(null); setGone(!d); keep(slug, d); if (d !== now.current) { now.current = d; setSt(d) } } catch (e) { if (n === run.current) setErr(errText(e)) }
  }, [slug])
  // Narx, qoldiq, reklama va bezak o'zi yangilanadi: ochiq sahifada har 20 soniyada, sahifaga qaytilganda va internet kelganda darrov
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > 3000) void reload() }, st = (e: StorageEvent) => { if (e.key?.startsWith('ombor-pro-demo')) void reload() }, on = () => { void reload() }
    void reload(); const t = setInterval(f, 20000)
    document.addEventListener('visibilitychange', f); addEventListener('pageshow', f); addEventListener('focus', f); addEventListener('online', on); addEventListener('storage', st)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('pageshow', f); removeEventListener('focus', f); removeEventListener('online', on); removeEventListener('storage', st) }
  }, [reload])
  const c = st?.store.color
  useEffect(() => {
    if (!st) return
    document.title = st.store.name; document.documentElement.dataset.fasl = st.store.conf.season === 'off' ? 'off' : 'on'; const r = document.documentElement.style; r.setProperty('--brand', st.store.color); r.setProperty('--on', inkOn(st.store.color)); r.setProperty('--bt', textOf(st.store.color))
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', st.store.color); if (st.store.logo) document.querySelector('link[rel="icon"]')?.setAttribute('href', st.store.logo)
  }, [st?.store.name, c, st?.store.logo, st?.store.conf.season])
  if (gone) return <Off title="Do'kon topilmadi" text="Havolada xato bor yoki do'kon manzilini o'zgartirgan. Havolani do'kondan qayta so'rang." />
  if (err && !st) return <Off title="Do'kon ochilmadi" text={err}><button className="btn" onClick={() => { setErr(null); void reload() }}>Qayta urinish</button></Off>
  if (!st) return <div className="wait" role="status" aria-label="Yuklanmoqda"><i /></div>
  if (st.store.state === 'off') return <Off title={st.store.name} logo={<Mark s={st.store} size={84} />} text="Do'kon hozircha onlayn buyurtma olmayapti. Keyinroq qayta kirib ko'ring." />
  return <StoreProvider key={st.store.id} api={apiFor(slug)} slug={slug} data={st} err={err} reload={reload}><Splash s={st.store} /><Shell /></StoreProvider>
}

/** Ochilish: do'konning temir pardasi, ustida peshlavha. Parda ko'tariladi va do'kon ochiladi. Kuniga bir marta, qisqa: xaridni kuttirmaydi */
const shownToday = (id: string) => { try { return localStorage.getItem('ombor-ochildi-' + id) === new Date().toDateString() } catch { return true } }
function Splash({ s }: { s: PublicStore }) {
  const [on, setOn] = useState(() => { const y = !calm() && !shownToday(s.id); if (y) document.documentElement.dataset.parda = '1'; return y })
  useEffect(() => { if (!on) { delete document.documentElement.dataset.parda; return } const t = setTimeout(() => { try { localStorage.setItem('ombor-ochildi-' + s.id, new Date().toDateString()) } catch { /* yozilmasa yana bir marta chiqadi */ } setOn(false) }, 1120); return () => clearTimeout(t) }, [on, s.id])
  const fest = s.conf.season === 'off' ? null : seasonOf().id
  return on ? <div className="splash" onClick={() => setOn(false)} aria-hidden>{fest && <><Garland id={fest} /><Falling id={fest} /></>}<div className="sign"><Mark s={s} size={84} /><b>{s.name}</b><span>{s.welcome}</span></div><i /></div> : null
}

const NAV = [['', 'home', 'Asosiy'], ['katalog', 'grid', 'Katalog'], ['savat', 'bag', 'Savat'], ['buyurtmalar', 'receipt', 'Buyurtmalar'], ['profil', 'user', 'Profil']]
function Dock() {
  const { slug, count, orders, chatNew } = useStore(), sum = useSum(), p = useLocation().pathname.split('/')[3] ?? '', at = NAV.findIndex((n) => n[0] === p), live = (orders ?? []).filter((o) => !['done', 'canceled', 'rejected'].includes(o.status)).length
  if (p === 't' || p === 'rasmiy' || p === 'b' || p === 'chat') return null
  return <nav className="dock" aria-label="Asosiy menyu" style={{ '--at': at } as CSSProperties}><i aria-hidden />{NAV.map(([to, ic, t], i) => <Link key={t} to={`/shop/${slug}${to && '/' + to}`} aria-label={i === 2 && sum ? `Savat, ${money(sum)} so'm` : undefined} className={(i === at ? 'on ' : '') + (i === 2 ? 'bag' : '')} aria-current={i === at ? 'page' : undefined} onClick={() => { if (i === at) scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }) }}>
    <Icon name={ic} size={25} stroke={i === at ? 2.1 : 1.7} /><span>{t}</span>{i === 2 && count > 0 && <em key={count} aria-label={`${count} xil tovar`}>{count}</em>}{i === 3 && live > 0 && <em className="dot" aria-label={`${live} ta ochiq buyurtma`}>{live}</em>}{i === 4 && chatNew > 0 && <em className="dot" aria-label={`${chatNew} ta yangi xabar`}>{chatNew}</em>}</Link>)}</nav>
}

/** Kompyuterdagi yuqori menyu. Qidiruv yozilishi bilan katalogda natija chiqadi */
function Bar() {
  const s = useStore(), go = useNavigate(), loc = useLocation(), p = loc.pathname.split('/')[3] ?? '', base = '/shop/' + s.slug, sum = useSum(), box = useRef<HTMLInputElement>(null), open = openNow(s.store.hours)
  const inCat = p === 'katalog', q = inCat ? new URLSearchParams(loc.search).get('q') ?? '' : '', live = (s.orders ?? []).filter((o) => !['done', 'canceled', 'rejected'].includes(o.status)).length
  const type = (v: string) => { const n = new URLSearchParams(inCat ? loc.search : ''); if (v) n.set('q', v); else n.delete('q'); go(`${base}/katalog?${n}`, { replace: inCat }) }
  const at = (k: string) => (p === k ? { className: 'on', 'aria-current': 'page' as const } : {})
  return <header className="bar"><div>
    <Link to={base} className="bar-n"><Mark s={s.store} size={46} /><span><b>{s.store.name}</b>{open && <small className={'st' + (open.open ? ' on' : '')}>{open.text}</small>}</span></Link>
    <Link to={base + '/katalog'} className={'bar-k' + (inCat ? ' on' : '')} aria-current={inCat ? 'page' : undefined}><Icon name="grid" size={20} />Katalog</Link>
    <label className="sfield"><Icon name="search" size={20} /><input ref={box} type="search" aria-label="Tovar qidirish" placeholder="Nima qidiryapsiz?" value={q} onChange={(e) => type(e.target.value)} />{q && <button type="button" aria-label="Tozalash" onClick={() => { type(''); box.current?.focus() }}><Icon name="x" size={18} /></button>}</label>
    <nav aria-label="Asosiy menyu"><Link to={base + '/buyurtmalar'} {...at('buyurtmalar')}><Icon name="receipt" size={22} /><span>Buyurtmalar</span>{live > 0 && <em>{live}</em>}</Link><Link to={base + '/chat'} {...at('chat')}><Icon name="chat" size={22} /><span>Chat</span>{s.chatNew > 0 && <em aria-label={`${s.chatNew} ta yangi xabar`}>{s.chatNew}</em>}</Link><Link to={base + '/profil'} {...at('profil')}><Icon name="user" size={22} /><span>{s.me?.me?.first_name ?? 'Profil'}</span></Link></nav>
    <Link to={base + '/savat'} className="bag" aria-label={sum ? `Savat, ${money(sum)} so'm` : 'Savat'}><Icon name="bag" size={22} /><span key={sum}>{sum ? money(sum) + " so'm" : 'Savat'}</span>{s.count > 0 && <em key={'n' + s.count}>{s.count}</em>}</Link>
  </div></header>
}

function Shell() {
  const s = useStore(), loc = useLocation(), [net, setNet] = useState(navigator.onLine), first = useRef(true)
  useEffect(() => { const f = () => setNet(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }, [])
  // Orqaga qaytilganda ro'yxat joyida qoladi, yangi sahifa tepasidan ochiladi
  const pos = useRef(new Map<string, number>())
  useEffect(() => { const k = loc.key, y = pos.current.get(k) ?? 0, t = y ? setTimeout(() => scrollTo(0, y), 30) : 0; if (!y && !first.current) scrollTo(0, 0); first.current = false; const f = () => pos.current.set(k, scrollY); addEventListener('scroll', f, { passive: true }); return () => { clearTimeout(t); removeEventListener('scroll', f) } }, [loc.key])
  useEffect(() => {
    if (sessionStorage.getItem('ombor-kirdi-' + s.store.id)) return
    let k = localStorage.getItem('ombor-tashrif'); if (!k) { k = crypto.randomUUID(); try { localStorage.setItem('ombor-tashrif', k) } catch { /* yozilmasa ham bo'ladi */ } }
    sessionStorage.setItem('ombor-kirdi-' + s.store.id, '1'); s.api.visit(s.slug, k).catch(() => {})
  }, [s.api, s.slug, s.store.id])
  const gate = s.needLogin && !s.me?.me, go = useNavigate(), { say, slug } = s
  useEffect(() => { const f = () => say("Do'kondan yangi xabar", { act: { label: "O'qish", quiet: true, run: () => go(`/shop/${slug}/chat`) } }); addEventListener('ombor-javob', f); return () => removeEventListener('ombor-javob', f) }, [say, slug, go])
  return <div className="shop">
    {s.api.demo && <div className="demo">{s.slug === 'namuna' ? "Namuna do'kon, buyurtma hech kimga bormaydi" : 'Namuna rejimi, hammasi shu brauzerda'}</div>}
    {!net && <div className="nonet" role="alert"><Icon name="alert" size={18} />Internet yo'q. Savatingiz saqlangan, ulanish qaytishini kutyapmiz.</div>}
    {s.store.state === 'closed' && <div className="nonet shut"><Icon name="clock" size={18} />Do'kon vaqtincha yopiq{s.store.close_note ? ': ' + s.store.close_note : ''}. Tovarlarni ko'rishingiz mumkin.</div>}
    {!gate && <Bar />}
    {!gate && ['', 'katalog'].includes(loc.pathname.split('/')[3] ?? '') && <BranchPick />}
    {gate ? <Off title={s.store.name} logo={<Mark s={s.store} size={84} />} text="Bu do'kon tovarlarini ko'rish uchun avval ro'yxatdan o'ting."><button className="btn" onClick={() => s.askLogin("Tovarlarni ko'rish uchun").then((ok) => { if (ok) s.reload() })}>Ro'yxatdan o'tish</button>{s.store.phone && <a className="btn ghost" href={'tel:' + s.store.phone}>{formatPhone(s.store.phone)}</a>}</Off>
      : <main key={loc.pathname.split('/').slice(0, 5).join('/')} className="view"><Routes>
        <Route index element={<Home />} /><Route path="katalog" element={<Catalog />} /><Route path="t/:id" element={<ProductPage />} />
        <Route path="savat" element={<Cart />} /><Route path="rasmiy" element={<Checkout />} /><Route path="buyurtmalar" element={<Orders />} /><Route path="b/:id" element={<OrderPage />} /><Route path="profil" element={<Profile />} /><Route path="chat" element={<Chat />} />
        <Route path="*" element={<Navigate to={`/shop/${s.slug}`} replace />} />
      </Routes></main>}
    {!gate && <Dock />}
    <KeyIn />
    {s.login && <Login why={s.login.why} onEnd={s.login.end} />}
    <div className="notes" role="status" aria-live="polite">{s.note?.text && <div key={s.note.id} className={'note' + (s.note.bad ? ' bad' : '')}><span>{s.note.text}</span>{s.note.act && <button onClick={() => { const a = s.note!.act!; a.run(); if (a.quiet) s.say('') ; else s.say('Qaytarildi') }}>{s.note.act.label}</button>}</div>}</div>
  </div>
}

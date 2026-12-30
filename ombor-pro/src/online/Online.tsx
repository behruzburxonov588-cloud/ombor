import './online.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { WebAdmin, WebPoll, WebStats } from '../shop/types'
import { dateOf, money, qty } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { BarChart } from '../components/Chart'
import { usePeriod } from '../components/PeriodBar'
import { useToast } from '../components/Toast'
import { Empty } from '../components/Empty'
import { SUB, leftText, subEnd, subLive as live } from '../shop/shared'
import { PhoneFrame, Share, Switch } from './bits'
import { Goods } from './Goods'
import { Look } from './Look'
import { Reklama } from './Reklama'
import { Rules } from './Rules'
import { People } from './People'
import { useFresh } from '../lib/fresh'
import { Sub } from './Sub'
import { WebBranches } from './Filial'

const TABS = [['', 'Umumiy'], ['tovar', 'Tovarlar'], ['reklama', 'Reklama'], ['korinish', "Do'kon haqida"], ['yetkazish', "Yetkazish va to'lov"]] as const
// Kam kerak bo'ladigan uchtasi Umumiy sahifaning pastida turadi
const REST = [['mijozlar', 'users', 'Mijozlar', 'Kim buyurtma bergan'], ['statistika', 'chart', 'Statistika', "Necha kishi kirdi, nima ko'p sotildi"], ['obuna', 'clock', 'Obuna', "Muddat va to'lov"]] as const
export interface P { a: WebAdmin; setA: (a: WebAdmin) => void }

export function Online() {
  const { shop, role } = useShop(), [q, setQ] = useSearchParams(), tab = q.get('b') ?? '', [a, setA] = useState<WebAdmin | null>(null), [err, setErr] = useState('')
  const load = useCallback(() => { setErr(''); api.web.admin(shop.id).then(setA).catch((e) => setErr(errText(e))) }, [shop.id])
  useEffect(load, [load])
  if (role !== 'owner') return <Navigate to="/savdo/onlayn" replace />
  const rest = REST.find((x) => x[0] === tab), head = <div className="head"><Link className="back" to={rest ? '/onlayn' : '/menyu'} aria-label="Orqaga"><Icon name="back" size={22} /></Link><div><h1>{rest?.[2] ?? "Onlayn do'kon"}</h1>{a?.store && <div className="sub">{a.store.name}</div>}</div>{a?.store && <Link className="btn sp" to="/savdo/onlayn"><Icon name="bag" size={18} />Buyurtmalar</Link>}</div>
  if (!a) return <>{head}{err ? <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={load}>Qayta yuklash</button></div> : <div className="skel" style={{ height: 320 }} />}</>
  if (!a.store) return <>{head}<Start a={a} setA={setA} /></>
  return <>{head}
    {!rest && <nav className="tabs on-tabs" aria-label="Onlayn do'kon bo'limlari">{TABS.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setQ(k ? { b: k } : {}, { replace: true })}>{t}</button>)}</nav>}
    {tab === 'tovar' ? <Goods /> : tab === 'reklama' ? <Reklama a={a} setA={setA} /> : tab === 'korinish' ? <Look a={a} setA={setA} /> : tab === 'yetkazish' ? <Rules a={a} setA={setA} /> : tab === 'mijozlar' ? <People /> : tab === 'statistika' ? <Numbers /> : tab === 'obuna' ? <Sub a={a} setA={setA} reload={load} /> : <Main a={a} setA={setA} />}</>
}

const GIVES: [string, string, string][] = [
  ['globe', "Shaxsiy internet-do'kon", "Telefon va kompyuterda ochiladi, ilova o'rnatish shart emas"], ['box', 'Mahsulotlarni internet orqali sotish', "Ombordagi tovarlar va narxlar o'zi chiqadi"], ['link', "Shaxsiy do'kon havolasi", "Telegram, Instagram yoki QR-kod orqali ulashasiz"], ['bell', 'Onlayn buyurtmalar', "Kassaga ovoz bilan tushadi, tovar o'zi band bo'ladi"],
  ['user', 'Mijozlar kabineti', 'Manzillari, tarixi, bir bosishda qayta buyurtma'], ['truck', 'Yetkazib berish boshqaruvi', 'Hudud, narx va eng kam buyurtma'], ['chart', 'Onlayn savdo statistikasi', 'Kirganlar, buyurtmalar va eng ko\'p sotilganlar'],
]
function Start({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), [name, setName] = useState(shop.name), [busy, setBusy] = useState(false)
  async function go() { if (busy) return; setBusy(true); try { setA(await api.web.start(shop.id, name)); toast(`${a.trial_days} kunlik bepul sinov boshlandi`); window.dispatchEvent(new Event('ombor-web')) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <div className="on-st"><div className="on-st-l"><h2>Do'koningiz internetda ham sotsin</h2><p>Mijoz havolani ochadi, tovar tanlaydi, buyurtma sizning kassangizga tushadi.</p>
      <div className="card pad on-buy"><label className="lb">Do'kon nomi<input className="fld" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn big" disabled={busy || !name.trim()} onClick={go}>{busy ? 'Yoqilmoqda…' : `${a.trial_days} kun bepul sinab ko'rish`}</button>
        <small>Keyin oyiga {a.price} ${a.rate > 0 && <> (≈ {money(Math.round(a.price * a.rate / 100) * 100)} so'm)</>}. Karta so'ralmaydi, pul o'zi yechilmaydi. Yoqmasangiz, Ombor Pro avvalgidek ishlayveradi.</small></div>
      <ul className="on-gv">{GIVES.map(([ic, t, s]) => <li key={t}><Icon name={ic} size={22} /><span><b>{t}</b><small>{s}</small></span></li>)}</ul></div>
    <div className="on-st-r"><PhoneFrame src="/shop/namuna" title="Namuna do'kon" /><p>Bu haqiqiy namuna: bosib, tovar qo'shib ko'ring. <a href="/shop/namuna" target="_blank" rel="noreferrer">Katta ochish</a></p></div></div>
}

/** Obuna holati bir qarashda */
export function SubLine({ a }: { a: WebAdmin }) {
  const end = subEnd(a.store), h = end ? (Date.parse(end) - Date.now()) / 3600000 : 0, bad = !live(a), full = a.state === 'trial' ? a.trial_days * 24 : 720
  return <Link to="/onlayn?b=obuna" className={'on-sub' + (bad ? ' bad' : h < 72 ? ' warn' : '')}><Icon name={bad ? 'alert' : 'clock'} size={22} /><span><b>{SUB[a.state]}{!bad && end ? `, ${leftText(end)}` : ''}</b><small>{a.state === 'suspended' ? a.store?.suspend_note ?? '' : a.pending ? "To'lov chekingiz tekshirilmoqda" : bad ? "Yangi buyurtma qabul qilinmayapti. Ma'lumotlar saqlangan" : `${dateOf(end!)} gacha`}</small></span>{!bad && <i style={{ transform: `scaleX(${Math.max(.02, Math.min(1, h / full))})` }} />}<Icon name="chev" size={18} /></Link>
}

function Main({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), s = a.store!, [n, setN] = useState<number | null>(null), [st, setSt] = useState<WebStats | null>(null), [pl, setPl] = useState<WebPoll | null>(null), [note, setNote] = useState(s.close_note ?? ''), now = useRef(() => {})
  useEffect(() => { const load = () => { const d = new Date(), f = new Date(d.getFullYear(), d.getMonth(), d.getDate()); api.web.items(shop.id).then((l) => setN(l.filter((i) => i.on_sale).length)).catch(() => {}); api.web.stats(shop.id, f, new Date(f.getTime() + 86400000)).then(setSt).catch(() => {}); api.web.poll(shop.id).then(setPl).catch(() => {}) }
    now.current = load; load() }, [shop.id])
  useFresh(() => now.current())
  const close = async (closed: boolean) => { try { setA(await api.web.save(shop.id, { closed, close_note: note })); toast(closed ? "Do'kon vaqtincha yopildi" : "Do'kon ochildi") } catch (e) { toast(errText(e), 'err') } }
  const todo: [boolean, string, string][] = [[!!n, "Internetda sotiladigan tovarlarni tanlang", 'tovar'], [!!s.phone && !!s.address, 'Telefon va manzilni yozing', 'korinish'], [!!s.logo, "Do'kon rasmini qo'ying", 'korinish'], [Object.keys(s.hours).length > 0, 'Ish vaqtini belgilang', 'korinish']], left = todo.filter((x) => !x[0])
  const end = subEnd(a.store), days = end ? (Date.parse(end) - Date.now()) / 86400000 : 0, num = (v?: number) => (st ? v ?? 0 : '…')
  return <div className="on-c">{(!live(a) || days < 7 || a.pending) && <SubLine a={a} />}
    {!!pl?.new && <Link to="/savdo/onlayn" className="hm-al warn"><Icon name="bell" /><span><b>{pl.new} ta yangi buyurtma javob kutyapti</b></span><Icon name="chev" size={18} /></Link>}
    <Share s={s}><Switch on={!s.closed} set={(v) => close(!v)} t={s.closed ? "Do'kon yopiq" : "Do'kon ochiq"} s={s.closed ? "Mijoz tovarlarni ko'radi, lekin buyurtma bera olmaydi" : 'Mijozlar buyurtma bera oladi'} />
      {s.closed && <label className="lb on-cn">Mijozga nima deb yozilsin<input className="fld" maxLength={200} placeholder="Masalan: 3-yanvargacha dam olamiz" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (s.close_note ?? '')) close(true) }} /></label>}</Share>
    {n != null && left.length > 0 && <section className="card on-todo"><div className="sec-h"><h2>Yana shularni qiling</h2></div>{left.map(([, t, b]) => <Link key={t} to={'/onlayn?b=' + b}><i />{t}<Icon name="chev" size={18} /></Link>)}</section>}
    <div className="stats on-day"><Stat icon="users" label="Bugun kirganlar" value={num(st?.visitors)} /><Stat icon="bag" label="Bugungi buyurtmalar" value={num(st?.orders)} sub={pl?.open ? `${pl.open} tasi ochiq` : undefined} /><Stat icon="cash" tone="teal" label="Bugungi onlayn savdo" value={st ? money(st.revenue) : '…'} sub="so'm" /></div>
    <WebBranches />
    <nav className="card on-lnk" aria-label="Boshqa bo'limlar">{REST.map(([b, ic, t, d]) => <Link key={b} to={'/onlayn?b=' + b}><i><Icon name={ic} size={20} /></i><span><b>{t}</b><small>{b === 'obuna' && live(a) && end ? leftText(end) : d}</small></span><Icon name="chev" size={18} /></Link>)}</nav></div>
}

function Numbers() {
  const { shop } = useShop(), p = usePeriod('week'), [d, setD] = useState<WebStats | null>(null), [err, setErr] = useState('')
  useEffect(() => { let on = true; setErr(''); api.web.stats(shop.id, p.from, p.to).then((x) => on && setD(x)).catch((e) => on && setErr(errText(e))); return () => { on = false } }, [shop.id, p.from, p.to])
  const conv = d?.visitors ? Math.round(Math.min(1, d.buyers / d.visitors) * 1000) / 10 : null
  return <div className="on-c">{p.bar}{err && <div className="banner err"><Icon name="alert" />{err}</div>}{!d ? !err && <div className="skel" style={{ height: 260 }} /> : <>
    <div className="stats"><Stat icon="cash" tone="teal" label="Onlayn savdo" value={money(d.revenue)} sub="so'm" /><Stat icon="bag" label="Buyurtmalar" value={d.orders} sub={`${d.done} ta topshirilgan`} /><Stat icon="receipt" label="O'rtacha buyurtma" value={money(d.done ? Math.round(d.revenue / d.done) : 0)} sub="so'm" /><Stat icon="users" label="Kirganlar" value={d.visitors} sub={conv == null ? undefined : `${String(conv).replace('.', ',')}% buyurtma berdi`} />
      <Stat icon="star" label="Qaytib kelgan mijozlar" value={d.returning} /><Stat icon="truck" label="Yetkazishdan tushgan" value={money(d.delivery)} sub="so'm" /><Stat icon="x" tone={d.canceled ? 'red' : 'blue'} label="Bekor va rad etilgan" value={d.canceled} /></div>
    <section className="card pad"><h2>Kunlik onlayn savdo</h2><BarChart name="Kunlik onlayn savdo" data={d.days.map((x) => ({ key: x.day, label: x.day.slice(8) + '.' + x.day.slice(5, 7), full: x.day.split('-').reverse().join('.'), value: x.revenue, sub: `${x.orders} ta buyurtma, ${x.visitors} kishi kirgan` }))} /></section>
    <section className="card"><div className="sec-h"><h2>Eng ko'p sotilganlar</h2></div>{d.top.length ? d.top.map((t, i) => <div className="hm-r" key={t.name}><span className="num hm-t">{i + 1}</span><span className="hm-n"><b>{t.name}</b><small className="num">{qty(t.qty, t.unit)}</small></span><b className="num">{money(t.sum)}</b></div>) : <Empty icon="chart" title="Bu davrda topshirilgan buyurtma yo'q" />}</section></>}</div>
}

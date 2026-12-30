import { Logo } from './Logo'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import { Icon } from './Icon'
import { Garland, SeasonArt } from '../shop/Bezak'
import { seasonOf } from '../shop/season'
import { useShop } from '../session'
import { api } from '../lib/api'
import { USD_TYPES } from '../lib/usd'
import { loadDebts } from '../lib/debt'
import { aiOn, tashkentToday } from '../lib/plan'
import { AiButton } from '../v2/Ai'
import { MeMenu } from './AccountMenu'
import { PrintHost } from './PrintHost'
import { FxPopup, FxRow } from './FxPopup'
import { OrderPop, useWebOrders, useWebState } from '../online/notify'
import { BranchSwitch, useMany } from '../net/Switch'
import { useRail } from './rail'
import { Bell } from '../net/Bell'
import { useAutoBackup } from '../net/AutoBackup'

export function Layout({ children }: { children: ReactNode }) {
  const { shop, role, reload, all, can } = useShop(), many = useMany(), rail = useRail()
  const loc = useLocation(), web = useWebOrders(), ws = useWebState(), fresh = (ws?.new ?? 0) + (ws?.chat ?? 0)
  const [low, setLow] = useState(0)
  useAutoBackup()
  useEffect(() => {
    api.products(shop.id).then((ps) => setLow(ps.filter((p) => p.stock <= p.min_stock).length)).catch(() => {})
  }, [shop.id, loc.pathname])
  // Dollar kursi Markaziy bank bo'yicha o'zi yangilanadi (ilova ochilganda)
  useEffect(() => {
    if (shop.usd_auto === false || !(USD_TYPES.includes(shop.shop_type) || (shop.usd_rate ?? 0) > 0)) return
    api.syncUsd(shop.id).then((x) => { if (x.changed) reload() }).catch(() => {})
  }, [shop.id])
  // Pastki menyudan yoki "orqaga" bilan qaytilganda sahifa qolgan joyidan, boshqa havolada tepasidan ochiladi
  const sec = loc.pathname, how = useNavigationType(), pos = useRef(new Map<string, number>()), cur = useRef(sec), hold = useRef(false)
  const keep = how === 'POP' || (loc.state as { keep?: boolean } | null)?.keep === true
  useEffect(() => {
    const f = () => { if (!hold.current) pos.current.set(cur.current, window.scrollY) }
    window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f)
  }, [])
  useLayoutEffect(() => {
    cur.current = sec
    const y = keep ? pos.current.get(sec) ?? 0 : 0
    window.scrollTo(0, y)
    if (!y) { hold.current = false; return }
    // Ro'yxat hali yuklanayotgan bo'lsa, bo'yi yetguncha kutiladi. Odam o'zi sursa, xalaqit bermaydi
    hold.current = true
    const stop = () => { hold.current = false; clearInterval(t); EV.forEach((e) => window.removeEventListener(e, stop)) }, EV = ['wheel', 'touchstart', 'keydown', 'mousedown'], end = Date.now() + 2500
    const t = window.setInterval(() => { window.scrollTo(0, y); if (Math.abs(window.scrollY - y) < 2 || Date.now() > end) stop() }, 40)
    EV.forEach((e) => window.addEventListener(e, stop, { passive: true }))
    return stop
  }, [sec])
  // Muddati o'tgan qarzlar soni: ochilganda, savdo va to'lovdan keyin yangilanadi
  const [late, setLate] = useState(0)
  useEffect(() => {
    const f = () => { loadDebts(shop.id, 'customer').then((d) => setLate(d.lateCount)).catch(() => {}) }
    f(); const t = window.setInterval(f, 600000)
    window.addEventListener('ombor-sold', f); return () => { window.clearInterval(t); window.removeEventListener('ombor-sold', f) }
  }, [shop.id])
  const p = loc.pathname, at = p === '/' ? 0 : p.startsWith('/mahsulotlar') ? 1 : p.startsWith('/savdo') ? 2 : p.startsWith('/qarzlar') ? 3 : 4
  const NAV: [string, string, string, number?][] = [['/', 'home', 'Asosiy'], ['/mahsulotlar', 'box', 'Ombor', low], ['/savdo', 'register', 'Kassa', fresh], ['/qarzlar', 'handcoin', 'Qarzlar', late], ['/menyu', 'menu', 'Menyu']]
  // Yon menyu ochilganda chiqadigan qisqa yo'llar: faqat har kuni ishlatiladigani va shu odamga ruxsat berilgani
  const QUICK: [string, string, string, boolean][] = [['/mahsulotlar/qabul', 'in', 'Tovar kirimi', can('stock')], ['/savdo/onlayn', 'globe', "Onlayn do'kon", !!ws], ['/savdo/cheklar', 'receipt', 'Cheklar', can('sell') || can('report') || can('return')], ['/hisobot', 'chart', 'Hisobotlar', can('report')]]
  const quick = QUICK.filter((x) => x[3])
  const expired = shop.blocked || shop.paid_until < tashkentToday()
  return (
    <div className="app railed">
      <aside {...rail.on} className={'side rail' + (many ? ' has-br' : '') + (rail.open ? ' open' : '')}>
        <Garland id={seasonOf().id} />
        <div className="brand">
          <Logo size={38} />
          <div><b>Ombor Pro</b>{!many && <small>{shop.name}</small>}</div>
          <Bell />
        </div>
        {many && <BranchSwitch />}
        <nav className="nav nav5" aria-label="Asosiy menyu" style={{ '--at': at } as CSSProperties}>
          <i className="nav-ind" aria-hidden />
          {NAV.map(([to, ic, t, n], i) => <Link key={t} to={to} state={{ keep: true }} onClick={() => { if (loc.pathname === to) window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={(at === i ? 'active' : '') + (i === 2 ? ' mid' : '')} aria-current={at === i ? 'page' : undefined}><span className="nv-i"><Icon name={ic} size={24} stroke={at === i ? 2.2 : 1.9} />{!!n && <span className="badge num" aria-label={i === 2 ? `${n} ta yangi onlayn buyurtma va xabar` : i === 1 ? `${n} ta tovar kam qolgan` : `${n} ta kechikkan qarz`}>{n > 99 ? '99+' : n}</span>}</span><span className="lbl">{t}</span></Link>)}
        </nav>
        {quick.length > 0 && <nav className="rl-q" aria-label="Tez ochish">{quick.map(([to, ic, t]) => <Link key={to} to={to} className={p === to ? 'on' : ''} aria-current={p === to ? 'page' : undefined}><Icon name={ic} size={22} /><span className="lbl">{t}</span></Link>)}</nav>}
        {aiOn(shop) && <button className="ai-side" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><span className="ais-ic"><Icon name="spark" size={17} /></span><span><b>AI yordamchi</b><small>Savol bering</small></span></button>}
        <FxRow className="side-fx" />
        <div className="rl-art"><SeasonArt id={seasonOf().id} /></div>
        <MeMenu />
        {aiOn(shop) && <button className="m-ai" aria-label="AI yordamchi" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><Icon name="spark" size={20} /></button>}
      </aside>
      <main className="main">
        {api.mode === 'demo' && <div className="demo-pill" title="Ma'lumotlar faqat shu brauzerda saqlanadi">Namuna rejimi: ma'lumotlar faqat shu brauzerda</div>}
        {expired && <div className="banner err"><Icon name="alert" />{shop.blocked ? "Do'kon bloklangan." : 'Tarif muddati tugagan.'} Sotuv to'xtatildi. {role === 'owner' ? <Link to="/sozlamalar?b=Tarif%20va%20qurilmalar">Muddatni uzaytirish</Link> : "Do'kon egasiga ayting."}</div>}
        {shop.closed && !all && <div className="banner warn"><Icon name="lock" /><span>Bu filial vaqtincha yopiq{shop.close_note ? `: ${shop.close_note}` : ''}. Savdo va ombor ishi to'xtatilgan.</span>{role === 'owner' && <Link to="/filiallar">Ochish</Link>}</div>}
        <div className="page" key={(all ? 'all' : shop.id) + loc.pathname.split('/')[1]}>{children}</div>
      </main>
      {aiOn(shop) && <AiButton />}
      <FxPopup />
      <PrintHost />
      {web.pop && <OrderPop p={web.pop} hide={web.hide} />}
    </div>
  )
}

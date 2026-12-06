import { Logo } from './Logo'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import { useShop } from '../session'
import { api } from '../lib/api'
import { money } from '../lib/format'
import { USD_TYPES } from '../lib/usd'
import { v2On, aiOn } from '../lib/plan'
import { AiButton } from '../v2/Ai'
import { MeMenu, SideDrawer } from './AccountMenu'
import { FxPopup, FxRow } from './FxPopup'

export function Layout({ children }: { children: ReactNode }) {
  const { shop, role, reload } = useShop()
  const loc = useLocation()
  const [low, setLow] = useState(0)
  const [today, setToday] = useState<{ total: number; count: number } | null>(null)
  useEffect(() => {
    api.products(shop.id).then((ps) => setLow(ps.filter((p) => p.stock <= p.min_stock).length)).catch(() => {})
    api.todayStats(shop.id).then(setToday).catch(() => {})
  }, [shop.id, loc.pathname])
  useEffect(() => {
    const f = () => api.todayStats(shop.id).then(setToday).catch(() => {})
    window.addEventListener('ombor-sold', f); return () => window.removeEventListener('ombor-sold', f)
  }, [shop.id])
  // Dollar kursi Markaziy bank bo'yicha o'zi yangilanadi (ilova ochilganda)
  useEffect(() => {
    if (shop.usd_auto === false || !(USD_TYPES.includes(shop.shop_type) || (shop.usd_rate ?? 0) > 0)) return
    api.syncUsd(shop.id).then((x) => { if (x.changed) reload() }).catch(() => {})
  }, [shop.id])
  // Bo'lim almashganda sahifa tepasidan ochiladi
  const sec = loc.pathname
  useEffect(() => { window.scrollTo(0, 0) }, [sec])
  // Telefonda: sozlamalar va chiqish yon menyuda
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false) }, [sec])
  const expired = shop.blocked || new Date(shop.paid_until) < new Date(new Date().toDateString())
  return (
    <div className="app">
      <aside className="side">
        <button className="m-burger" aria-label="Menyu" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="list" size={22} /></button>
        <div className="brand">
          <Logo size={38} />
          <div><b>Ombor Pro</b><small>{shop.name}</small></div>
        </div>
        <nav className="nav" aria-label="Asosiy menyu">
          <NavLink to="/savdo" className={() => (loc.pathname.startsWith('/savdo') ? 'active' : '')}><Icon name="cart" /><span className="lbl">Savdo</span></NavLink>
          <NavLink to="/mahsulotlar" className={() => (loc.pathname.startsWith('/mahsulotlar') ? 'active' : '')}><Icon name="box" /><span className="lbl"><span className="l-long">Mahsulotlar</span><span className="l-short">Tovarlar</span></span>{low > 0 && <span className="badge">{low}</span>}</NavLink>
          <NavLink to="/tarix"><Icon name="clock" /><span className="lbl">Tarix</span></NavLink>
          {v2On(shop) && <NavLink to="/mijozlar"><Icon name="star" /><span className="lbl">Mijozlar</span></NavLink>}
          <NavLink to="/qarzlar"><Icon name="users" /><span className="lbl">Qarzlar</span></NavLink>
          {role === 'owner' && <NavLink to="/foyda"><Icon name="chart" /><span className="lbl">Foyda</span></NavLink>}
        </nav>
        {aiOn(shop) && <button className="ai-side" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><span className="ais-ic"><Icon name="spark" size={17} /></span><span><b>AI yordamchi</b><small>Savol bering</small></span></button>}
        {today && <div className="today"><small>Bugungi savdo</small><b className="num" key={today.total}>{money(today.total)} <em>so'm</em></b><span className="num">{today.count} ta chek</span></div>}
        <FxRow className="side-fx" />
        <MeMenu />
        {aiOn(shop) && <button className="m-ai" aria-label="AI yordamchi" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><Icon name="spark" size={20} /></button>}
      </aside>
      <main className="main">
        {api.mode === 'demo' && <div className="banner"><Icon name="alert" />Namuna rejimi: ma'lumotlar faqat shu brauzerda saqlanadi. Supabase ulanganda haqiqiy rejim yoqiladi.</div>}
        {expired && <div className="banner err"><Icon name="alert" />{shop.blocked ? "Do'kon bloklangan." : 'Tarif muddati tugagan.'} Sotuv to'xtatildi. Muddatni uzaytirish uchun admin bilan bog'laning.</div>}
        <div className="page" key={loc.pathname.split('/')[1]}>{children}</div>
      </main>
      {aiOn(shop) && <AiButton />}
      <FxPopup />
      {menu && <SideDrawer today={today} onClose={() => setMenu(false)} />}
    </div>
  )
}

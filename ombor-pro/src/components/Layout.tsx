import { Logo } from './Logo'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import { useShop } from '../session'
import { api } from '../lib/api'
import { USD_TYPES } from '../lib/usd'
import { useKind } from '../lib/kind'
import { loadDebts } from '../lib/debt'
import { aiOn, tashkentToday } from '../lib/plan'
import { AiButton } from '../v2/Ai'
import { MeMenu } from './AccountMenu'
import { PrintHost } from './PrintHost'
import { FxPopup, FxRow } from './FxPopup'

export function Layout({ children }: { children: ReactNode }) {
  const { shop, role, reload } = useShop()
  const loc = useLocation(), kind = useKind()
  const [low, setLow] = useState(0)
  useEffect(() => {
    api.products(shop.id).then((ps) => setLow(ps.filter((p) => p.stock <= p.min_stock).length)).catch(() => {})
  }, [shop.id, loc.pathname])
  // Dollar kursi Markaziy bank bo'yicha o'zi yangilanadi (ilova ochilganda)
  useEffect(() => {
    if (shop.usd_auto === false || !(USD_TYPES.includes(shop.shop_type) || (shop.usd_rate ?? 0) > 0)) return
    api.syncUsd(shop.id).then((x) => { if (x.changed) reload() }).catch(() => {})
  }, [shop.id])
  // Bo'lim almashganda sahifa tepasidan ochiladi
  const sec = loc.pathname
  useEffect(() => { window.scrollTo(0, 0) }, [sec])
  // Muddati o'tgan qarzlar soni: ochilganda, savdo va to'lovdan keyin yangilanadi
  const [late, setLate] = useState(0)
  useEffect(() => {
    const f = () => { loadDebts(shop.id, 'customer').then((d) => setLate(d.lateCount)).catch(() => {}) }
    f(); const t = window.setInterval(f, 600000)
    window.addEventListener('ombor-sold', f); return () => { window.clearInterval(t); window.removeEventListener('ombor-sold', f) }
  }, [shop.id])
  const p = loc.pathname, at = p === '/' ? 0 : p.startsWith('/mahsulotlar') ? 1 : p.startsWith('/savdo') ? 2 : p.startsWith('/qarzlar') ? 3 : 4
  const kassa = kind.scale && localStorage.getItem('ombor-start-scale') === '1' ? '/savdo/tarozi' : '/savdo'
  const NAV: [string, string, string, number?][] = [['/', 'home', 'Asosiy'], ['/mahsulotlar', 'box', 'Ombor', low], [kassa, 'register', 'Kassa'], ['/qarzlar', 'handcoin', 'Qarzlar', late], ['/menyu', 'menu', 'Menyu']]
  const expired = shop.blocked || shop.paid_until < tashkentToday()
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <Logo size={38} />
          <div><b>Ombor Pro</b><small>{shop.name}</small></div>
        </div>
        <nav className="nav nav5" aria-label="Asosiy menyu" style={{ '--at': at } as CSSProperties}>
          <i className="nav-ind" aria-hidden />
          {NAV.map(([to, ic, t, n], i) => <Link key={t} to={to} className={(at === i ? 'active' : '') + (i === 2 ? ' mid' : '')} aria-current={at === i ? 'page' : undefined} title={t}><span className="nv-i"><Icon name={ic} size={24} stroke={at === i ? 2.2 : 1.9} />{!!n && <span className="badge num" aria-label={i === 1 ? `${n} ta tovar kam qolgan` : `${n} ta kechikkan qarz`}>{n > 99 ? '99+' : n}</span>}</span><span className="lbl">{t}</span></Link>)}
        </nav>
        {aiOn(shop) && <button className="ai-side" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><span className="ais-ic"><Icon name="spark" size={17} /></span><span><b>AI yordamchi</b><small>Savol bering</small></span></button>}
        <FxRow className="side-fx" />
        <MeMenu />
        {aiOn(shop) && <button className="m-ai" aria-label="AI yordamchi" onClick={() => window.dispatchEvent(new Event('ombor-ai'))}><Icon name="spark" size={20} /></button>}
      </aside>
      <main className="main">
        {api.mode === 'demo' && <div className="demo-pill" title="Ma'lumotlar faqat shu brauzerda saqlanadi">Namuna rejimi: ma'lumotlar faqat shu brauzerda</div>}
        {expired && <div className="banner err"><Icon name="alert" />{shop.blocked ? "Do'kon bloklangan." : 'Tarif muddati tugagan.'} Sotuv to'xtatildi. {role === 'owner' ? <Link to="/sozlamalar?b=Tarif%20va%20qurilmalar">Muddatni uzaytirish</Link> : "Do'kon egasiga ayting."}</div>}
        <div className="page" key={loc.pathname.split('/')[1]}>{children}</div>
      </main>
      {aiOn(shop) && <AiButton />}
      <FxPopup />
      <PrintHost />
    </div>
  )
}

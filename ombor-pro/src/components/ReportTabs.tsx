import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useShop } from '../session'
import { centerTab } from '../lib/motion'
import { v2On } from '../lib/plan'
import type { Perm } from '../net/types'

/** Hamma hisobot bitta joyda: Menyuda bitta qator, ichida shu bo'limlar */
export function ReportTabs() {
  const { shop, can, role } = useShop(), p = useLocation().pathname, nav = useRef<HTMLElement>(null)
  useEffect(() => centerTab(nav.current), [p])
  const l: [string, string, Perm, boolean?][] = [['/hisobot', 'Umumiy', 'report'], ['/foyda', 'Foyda', 'profit'], ['/daromad', 'Tushgan pul', 'report'], ['/tarix', 'Kunlar', 'report'], ['/foyda/xodimlar', 'Xodimlar', 'profit', v2On(shop) && role === 'owner']]
  return <nav ref={nav} className="subnav rp-nav" aria-label="Hisobot bo'limlari">{l.filter((x) => can(x[2]) && x[3] !== false).map(([to, t]) => <Link key={to} to={to} className={p === to ? 'on' : ''} aria-current={p === to ? 'page' : undefined}>{t}</Link>)}</nav>
}

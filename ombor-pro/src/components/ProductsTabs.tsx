import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import { useShop } from '../session'
import { v2On } from '../lib/plan'

const R = '/mahsulotlar'
const TABS: [string, string, string, number?][] = [
  ['', 'Mahsulotlar', 'Mahsulotlar'], ['/qabul', 'Kirim', 'Tovar qabul qilish'], ['/chiqim', 'Chiqim', 'Chiqim'], ['/kategoriyalar', 'Kategoriyalar', 'Kategoriyalar'], ['/qoldiq', "Qoldiq", "Ombor qoldig'i"],
  ['/etiketka', 'Etiketkalar', 'Etiketka chiqarish'], ['/sanash', 'Inventarizatsiya', 'Inventarizatsiya', 2], ['/yetkazib', 'Yetkazib beruvchilar', 'Yetkazib beruvchilar'], ['/kirimlar', 'Kirim tarixi', 'Kirim tarixi'], ['/tahlil', 'Tahlil', 'Tovarlar tahlili'],
]

export function ProductsHeader({ sub }: { sub?: string }) {
  const loc = useLocation(), { shop, role } = useShop(), v2 = v2On(shop), nav = useRef<HTMLElement>(null)
  const cur = loc.pathname.slice(R.length), home = cur === ''
  // Tanlangan bo'lim telefonda ham ko'rinib tursin
  useEffect(() => { const n = nav.current, on = n?.querySelector<HTMLElement>('.on'); if (n && on) n.scrollLeft = on.offsetLeft - n.clientWidth / 2 + on.clientWidth / 2 }, [cur])
  return (
    <div className="head om-h">
      <div><h1>{cur === '/import' ? "Excel'dan kiritish" : TABS.find((t) => t[0] === cur)?.[2] ?? 'Ombor'}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {home && <div className="head-acts">
        {v2 && role === 'owner' && <Link to={R + '/import'} className="btn sec"><Icon name="file" size={18} />Excel'dan</Link>}
        <Link to={R + '/qabul'} className="btn"><Icon name="in" size={18} />Tovar kirimi</Link>
      </div>}
      <nav className="subnav" ref={nav} aria-label="Ombor bo'limlari">{TABS.filter((t) => !t[3] || v2).map(([p, l]) => <Link key={p} to={R + p} className={cur === p ? 'on' : ''} aria-current={cur === p ? 'page' : undefined}>{l}</Link>)}</nav>
    </div>
  )
}

import { Link, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import { useShop } from '../session'
import { v2On } from '../lib/plan'

const TITLE: Record<string, string> = { '/mahsulotlar/qabul': 'Tovar qabul qilish', '/mahsulotlar/import': "Excel'dan kiritish", '/mahsulotlar/sanash': 'Sanash (inventarizatsiya)' }

export function ProductsHeader({ sub }: { sub?: string }) {
  const loc = useLocation()
  const { shop } = useShop()
  const v2 = v2On(shop)
  const t = (p: string, label: string) => <Link to={p} className={loc.pathname === p ? 'on' : ''}>{label}</Link>
  const special = !!TITLE[loc.pathname]
  return (
    <div className="head">
      <div><h1>{TITLE[loc.pathname] ?? 'Mahsulotlar'}</h1>{sub && <div className="sub">{sub}</div>}</div>
      <div className="head-acts">
        <nav className="tabs" aria-label="Mahsulotlar bo'limlari">{t('/mahsulotlar', "Ro'yxat")}{t('/mahsulotlar/tahlil', 'Tahlil')}{t('/mahsulotlar/kirimlar', 'Kirimlar')}{v2 && t('/mahsulotlar/sanash', 'Sanash')}</nav>
        {!special && v2 && <Link to="/mahsulotlar/import" className="btn sec"><Icon name="file" size={18} />Excel'dan</Link>}
        {!special && <Link to="/mahsulotlar/qabul" className="btn ok"><Icon name="plus" size={18} />Tovar qabul qilish</Link>}
      </div>
    </div>
  )
}

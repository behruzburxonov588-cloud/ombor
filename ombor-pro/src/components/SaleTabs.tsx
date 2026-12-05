import { Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useShop } from '../session'
import { money } from '../lib/format'
import { useKind } from '../lib/kind'
import { v2On } from '../lib/plan'
import { USD_TYPES } from '../lib/usd'
import { UsdRate } from './UsdRate'

export function SaleHeader({ refreshKey = 0 }: { refreshKey?: number }) {
  const { shop } = useShop()
  const loc = useLocation()
  const kind = useKind()
  const [st, setSt] = useState({ total: 0, count: 0 })
  const [fx, setFx] = useState(false)
  const usd = USD_TYPES.includes(shop.shop_type) || (shop.usd_rate ?? 0) > 0
  useEffect(() => { if (!fx) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && setFx(false); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [fx])
  useEffect(() => { api.todayStats(shop.id).then(setSt).catch(() => {}) }, [shop.id, refreshKey])
  const t = (p: string, label: string) => <Link to={p} className={loc.pathname === p ? 'on' : ''}>{label}</Link>
  return (
    <div className="head">
      <div><h1>Savdo</h1><div className="sub only-lg">{today()}</div></div>
      <span className="tag info num only-sm" style={{ fontSize: 14, padding: '8px 12px' }}>Bugun {money(st.total)} · {st.count} chek</span>
      {usd && <button className={'fx-pill num sp' + (shop.usd_auto !== true ? ' man' : '')} onClick={() => setFx(true)} aria-label="Dollar kursi" aria-haspopup="dialog">
        <span className="fp-c">$</span><span className="fp-v">{shop.usd_rate ? money(shop.usd_rate) : 'Kurs'}</span>{shop.usd_auto === true && <i className="fp-dot" aria-hidden />}
      </button>}
      {fx && <div className="fx-pop-wrap" onClick={() => setFx(false)}><div className="fx-pop" role="dialog" aria-label="Dollar kursi" onClick={(e) => e.stopPropagation()}><div className="fx-sheet-h"><i aria-hidden /><b>Dollar kursi</b><button className="qb" style={{ border: 0 }} aria-label="Yopish" onClick={() => setFx(false)}>✕</button></div><UsdRate onClose={() => setFx(false)} /></div></div>}
      <nav className={'tabs' + (usd ? '' : ' sp')} aria-label="Savdo bo'limlari">{t('/savdo', 'Sotish')}{kind.scale && t('/savdo/tarozi', 'Tarozi')}{t('/savdo/cheklar', 'Cheklar')}{v2On(shop) && t('/savdo/smena', 'Smena')}</nav>
    </div>
  )
}

const DAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
function today() { const d = new Date(); return `${DAYS[d.getDay()]}, ${d.getDate()}-${MONTHS[d.getMonth()]}` }

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { ProfitReport } from '../lib/types'
import { money, qty } from '../lib/format'
import { useShop } from '../session'
import { Thumb } from '../components/Thumb'
import { usePhotos } from '../lib/photos'
import { Icon } from '../components/Icon'
import { v2On } from '../lib/plan'
import { useFresh } from '../lib/fresh'
import { ProfitTabs } from '../v2/Staff'

type Period = 'today' | 'yesterday' | 'week' | 'month' | 'prev'
const PERIODS: [Period, string][] = [['today', 'Bugun'], ['yesterday', 'Kecha'], ['week', '7 kun'], ['month', 'Shu oy'], ['prev', "O'tgan oy"]]

function range(p: Period): [Date, Date] {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0)
  const add = (d: Date, n: number) => new Date(d.getTime() + n * 86400000)
  if (p === 'today') return [d0, add(d0, 1)]
  if (p === 'yesterday') return [add(d0, -1), d0]
  if (p === 'week') return [add(d0, -6), add(d0, 1)]
  const m0 = new Date(d0.getFullYear(), d0.getMonth(), 1)
  if (p === 'month') return [m0, add(d0, 1)]
  return [new Date(d0.getFullYear(), d0.getMonth() - 1, 1), m0]
}

export function Profit() {
  const { shop } = useShop()
  const photo = usePhotos(shop.id)
  const [period, setPeriod] = useState<Period>('today')
  const [rep, setRep] = useState<ProfitReport | null>(null)
  const [err, setErr] = useState('')
  const [from, to] = useMemo(() => range(period), [period])

  useEffect(() => {
    let off = false; setErr('')
    api.profitReport(shop.id, from, to).then((r) => { if (!off) setRep(r) }).catch((e) => { if (!off) setErr(errText(e)) })
    return () => { off = true }
  }, [shop.id, from, to])

  useFresh(() => { api.profitReport(shop.id, from, to).then(setRep).catch(() => {}) })
  const blind = (rep?.items ?? []).filter((i) => i.revenue > 0 && i.cost <= 0)

  // Xarajat foydadan emas, savdodan ayiriladi: kassada qolgan pul = savdo − xarajat
  const profit = rep?.profit ?? 0
  // Qarzga berilgani hali qo'lga tegmagan, shuning uchun alohida ayiriladi
  const debt = rep?.debt ?? 0, left = (rep?.revenue ?? 0) - debt - (rep?.expenses ?? 0), net = rep?.net ?? 0
  const pl = PERIODS.find((x) => x[0] === period)?.[1].toLowerCase()

  return (
    <>
      <div className="head">
        <Link className="back" to="/menyu" aria-label="Orqaga"><Icon name="back" size={22} /></Link>
        <div><h1>Foyda</h1><div className="muted" style={{ marginTop: 4 }}>Savdo, undan chiqqan xarajatlar va tovardan qolgan foyda</div></div>
        {v2On(shop) && <ProfitTabs on="foyda" />}
        <nav className="tabs sp" aria-label="Davr">{PERIODS.map(([k, l]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}</nav>
      </div>
      {err && <div className="banner err">{err}</div>}

      {blind.length > 0 && <div className="banner"><Icon name="alert" /><span>{blind.length} ta tovarning kelish narxi yozilmagan ({blind.slice(0, 3).map((i) => i.name).join(', ')}{blind.length > 3 ? ' va boshqalar' : ''}). Foyda haqiqiydan katta chiqyapti.</span></div>}

      <div className="pf-grid">
        <section className={'hero-card cash' + (left < 0 ? ' neg' : '')}>
          <div className="hc-top"><div>
            <small>Savdodan qolgan pul · {pl}</small>
            <b className="num" key={left}>{left < 0 ? '−' : ''}{money(Math.abs(left))} <em>so'm</em></b>
          </div></div>
          <div className={'formula num' + (debt > 0 ? ' f4' : '')}>
            <span><small>Savdo</small><b>{money(rep?.revenue ?? 0)}</b><em>{rep?.count ?? 0} ta chek</em></span>
            {debt > 0 && <><i>−</i><span><small>Qarzga</small><b>{money(debt)}</b><em>hali olinmagan</em></span></>}
            <i>−</i>
            <span><small>Xarajatlar</small><b>{money(rep?.expenses ?? 0)}</b><em>ijara, ish haqi…</em></span>
            <i>=</i>
            <span className={'res' + (left < 0 ? ' neg' : '')}><small>{left < 0 ? 'Yetmadi' : 'Qoldi'}</small><b>{left < 0 ? '−' : ''}{money(Math.abs(left))}</b><em>{left < 0 ? "xarajat ko'p bo'ldi" : "qo'lingizda"}</em></span>
          </div>
        </section>

        <section className={'hero-card' + (profit < 0 ? ' neg' : '')}>
          <div className="hc-top">
            <div>
              <small>Tovardan foyda · {pl}</small>
              <b className="num" key={profit}>{profit < 0 ? '−' : profit > 0 ? '+' : ''}{money(Math.abs(profit))} <em>so'm</em></b>
            </div>
            {rep && rep.revenue > 0 && <span className="hc-pct num">{Math.round((profit / rep.revenue) * 100)}% <small>savdodan</small></span>}
          </div>
          {rep && rep.revenue > 0 ? <>
            <div className="split" aria-label="Savdo pulining taqsimoti">
              <i className="c" style={{ width: Math.max(0, (rep.cost / rep.revenue) * 100) + '%' }} /><i className="p" style={{ width: Math.max(0, (profit / rep.revenue) * 100) + '%' }} />
            </div>
            <div className="split-l num">
              <span><i className="c" />Tovar kelish narxi {money(rep.cost)}</span>
              <span><i className="p" />Foyda {money(Math.max(0, profit))}</span>
            </div>
            {(rep.expenses > 0 || rep.loss > 0) && <div className={'pf-net num' + (net < 0 ? ' neg' : '')}><span><b>{blind.length ? "Foyda (to'liq emas)" : 'Sof foyda'}</b><small>foydadan xarajat {money(rep.expenses)}{rep.loss > 0 ? ` va chiqim ${money(rep.loss)}` : ''} ayirildi</small></span><b>{net < 0 ? '−' : ''}{money(Math.abs(net))} so'm</b></div>}
          </> : <div className="hc-empty">Bu davrda hali sotuv yo'q. Sotganingiz sari foyda shu yerda o'sib boradi.</div>}
        </section>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2 style={{ margin: 0 }}>Qaysi tovardan qancha foyda</h2></div>
        {!rep?.items.length ? <div className="empty"><Icon name="box" size={28} />Bu davrda sotuv yo'q</div> : (
          <div className="scroll-x"><table className="tbl stack">
            <thead><tr><th>Mahsulot</th><th style={{ textAlign: 'right' }}>Sotildi</th><th style={{ textAlign: 'right' }}>Sotuv</th><th style={{ textAlign: 'right' }}>Tannarx</th><th style={{ textAlign: 'right' }}>Foyda</th></tr></thead>
            <tbody>{rep.items.map((i) => (
              <tr key={i.name + i.unit}><td className="c-main"><span className="nm-ph"><Thumb p={photo(i.name)} size={36} /><b>{i.name}</b></span></td><td className="num" data-l="sotildi" style={{ textAlign: 'right' }}>{qty(i.qty, i.unit)}</td>
                <td className="num" data-l="sotuv" style={{ textAlign: 'right' }}>{money(i.revenue)}</td><td className="num muted c-hide" style={{ textAlign: 'right' }}>{money(i.cost)}</td>
                <td className="num c-end" data-l="foyda" style={{ textAlign: 'right', fontWeight: 700, color: i.profit < 0 ? 'var(--red)' : 'var(--teal-d)' }}>{i.profit < 0 ? '−' : ''}{money(Math.abs(i.profit))}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <Link to="/xarajat" className="card pf-x"><Icon name="wallet" /><span><b>Xarajatlar</b><small>Yozish va ro'yxatini ko'rish</small></span><b className="num">{money(rep?.expenses ?? 0)}</b><Icon name="chev" size={18} /></Link>
    </>
  )
}

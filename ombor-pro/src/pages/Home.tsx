import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { DayRow, Product, Sale } from '../lib/types'
import { loadDebts, type DebtData } from '../lib/debt'
import { money, qty, timeOf } from '../lib/format'
import { PAY_NAME } from '../lib/pay'
import { tashkentToday } from '../lib/plan'
import { useShop } from '../session'
import { addDays } from '../components/DueField'
import { daysOf } from '../components/PeriodBar'
import { BarChart } from '../components/Chart'
import { Icon } from '../components/Icon'
import { Count } from '../components/Count'
import { Stat } from '../components/Stat'
import { Thumb } from '../components/Thumb'
import { Empty } from '../components/Empty'

const WD = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'], WL = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']
const MO = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Xayrli tun' : h < 11 ? 'Xayrli tong' : h < 17 ? 'Xayrli kun' : 'Xayrli kech' }

export function Home() {
  const { shop, role, user } = useShop()
  const owner = role === 'owner', today = tashkentToday()
  const [days, setDays] = useState<DayRow[] | null>(null)
  const [items, setItems] = useState<Product[] | null>(null)
  const [debts, setDebts] = useState<DebtData | null>(null)
  const [sales, setSales] = useState<Sale[] | null>(null)
  const [err, setErr] = useState('')
  const [metric, setMetric] = useState<'revenue' | 'profit'>('revenue')
  const load = () => {
    setErr('')
    const bad = (e: unknown) => setErr(errText(e))
    const from = new Date(today + 'T00:00:00+05:00'); from.setDate(from.getDate() - 13)
    api.dayReport(shop.id, from, new Date(Date.now() + 60000)).then(setDays).catch(bad)
    api.products(shop.id).then(setItems).catch(bad)
    loadDebts(shop.id, 'customer').then(setDebts).catch(bad)
    api.sales(shop.id, today).then(setSales).catch(bad)
  }
  useEffect(load, [shop.id, today])
  const by = useMemo(() => new Map((days ?? []).map((d) => [d.day, d])), [days])
  const now = by.get(today), was = by.get(addDays(-1, today))
  const chart = useMemo(() => daysOf(addDays(-13, today), today).map((d) => { const r = by.get(d), w = new Date(d + 'T12:00:00'); return { key: d, label: `${WD[w.getDay()]} ${w.getDate()}`, full: `${WL[w.getDay()]}, ${w.getDate()}-${MO[w.getMonth()]}`, value: r?.[metric] ?? 0, sub: `${r?.checks ?? 0} ta chek` } }), [by, metric, today])
  const low = (items ?? []).filter((p) => p.stock <= p.min_stock).sort((a, b) => a.stock - b.stock)
  const value = (items ?? []).reduce((a, p) => a + Math.max(0, p.stock) * (owner ? p.buy_price : p.sell_price), 0)
  const diff = was?.revenue && now?.revenue ? Math.round(((now?.revenue ?? 0) - was.revenue) / was.revenue * 100) : null
  const quick: [string, string, string][] = [['/mahsulotlar/qabul', 'in', 'Tovar kirimi'], ['/mahsulotlar/qoldiq', 'box', 'Ombor qoldig\'i'], ['/qarzlar', 'handcoin', "Qarz to'lovi"], ['/mahsulotlar/etiketka', 'tag', 'Etiketka'], ...(owner ? [['/xarajat', 'wallet', 'Xarajat yozish'] as [string, string, string]] : []), ['/savdo/cheklar', 'receipt', 'Cheklar']]
  const d = new Date()
  return (
    <>
      <div className="head"><div><h1>{hello()}{user.name ? `, ${user.name.split(' ')[0]}` : ''}</h1><div className="sub">{WL[d.getDay()]}, {d.getDate()}-{MO[d.getMonth()]}</div></div></div>
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={load}>Qayta yuklash</button></div>}
      <div className="hm-top">
        <section className="hm-hero">
          <small>Bugungi savdo</small>
          <b className="num">{days ? <Count n={now?.revenue ?? 0} /> : '…'} <span>so'm</span></b>
          <div className="hm-hs num">
            <span>{now?.checks ?? 0} ta chek</span>
            {diff != null && <span className={diff >= 0 ? 'up' : 'dn'}><Icon name={diff >= 0 ? 'up' : 'down'} size={15} />Kechagidan {Math.abs(diff)}% {diff >= 0 ? "ko'p" : 'kam'}</span>}
          </div>
          <Link to="/savdo" className="btn big"><Icon name="register" />Kassani ochish</Link>
        </section>
        <div className="stats hm-st">
          {owner ? <Stat icon="chart" tone="teal" label="Bugungi foyda" value={money(now?.profit ?? 0)} sub="so'm, tovardan" /> : <Stat icon="cash" tone="teal" label="Naqd tushum" value={money(now?.cash ?? 0)} sub="so'm" />}
          <Link to="/qarzlar" className="st-l"><Stat icon="handcoin" tone={debts?.late ? 'red' : 'blue'} label="Jami qarzlar" value={money(debts?.total ?? 0)} sub={debts?.lateCount ? `${debts.lateCount} tasi kechikkan` : `${debts?.count ?? 0} ta qarzdor`} /></Link>
          <Link to="/mahsulotlar/qoldiq" className="st-l"><Stat icon="box" label="Ombor qiymati" value={money(value)} sub={owner ? 'kirim narxida' : 'sotuv narxida'} /></Link>
          <Link to="/mahsulotlar/qoldiq?f=low" className="st-l"><Stat icon="alert" tone={low.length ? 'gold' : 'teal'} label="Kam qolgan" value={low.length} sub="ta tovar" /></Link>
        </div>
      </div>
      <nav className="hm-q" aria-label="Tezkor amallar">{quick.map(([to, ic, t]) => <Link key={to} to={to}><i><Icon name={ic} size={22} /></i>{t}</Link>)}</nav>
      {!!debts && (debts.late > 0 || debts.today > 0) && <Link to={'/qarzlar?f=' + (debts.late > 0 ? 'late' : 'today')} className={'hm-al ' + (debts.late > 0 ? 'bad' : 'warn')}><Icon name="bell" /><span>{debts.late > 0 && <b className="num">{money(debts.late)} so'm qarzning muddati o'tgan. </b>}{debts.today > 0 && <b className="num">Bugun {money(debts.today)} so'm qaytishi kerak.</b>}</span><Icon name="chev" size={18} /></Link>}
      <section className="card pad">
        <div className="hm-h"><h2>Oxirgi 14 kun</h2>{owner && <div className="seg2">{(['revenue', 'profit'] as const).map((m) => <button key={m} aria-pressed={metric === m} className={metric === m ? 'on' : ''} onClick={() => setMetric(m)}>{m === 'revenue' ? 'Savdo' : 'Foyda'}</button>)}</div>}</div>
        {days ? <BarChart data={chart} name={metric === 'revenue' ? 'Kunlik savdo' : 'Kunlik foyda'} /> : <div className="skel" style={{ height: 240 }} />}
      </section>
      <div className="hm-2">
        <section className="card">
          <div className="sec-h"><h2>Oxirgi savdolar</h2><Link to="/savdo/cheklar">Hammasi</Link></div>
          {!sales ? <div className="skel" style={{ height: 120, margin: 16 }} /> : !sales.length ? <Empty icon="receipt" title="Bugun hali savdo yo'q" /> : sales.slice(0, 6).map((s) => (
            <Link to="/savdo/cheklar" className={'hm-r' + (s.returned_at ? ' off' : '')} key={s.id}><span className="num hm-t">{timeOf(s.created_at)}</span><span className="hm-n"><b>{s.items.map((i) => i.name).join(', ')}</b><small>#{s.number}, {s.returned_at ? 'qaytarilgan' : PAY_NAME[s.pay_method].toLowerCase()}{s.contact_name ? `, ${s.contact_name}` : ''}</small></span><b className="num">{money(s.total)}</b></Link>))}
        </section>
        <section className="card">
          <div className="sec-h"><h2>Kam qolgan tovarlar</h2><Link to="/mahsulotlar/qoldiq?f=low">Hammasi</Link></div>
          {!items ? <div className="skel" style={{ height: 120, margin: 16 }} /> : !low.length ? <Empty icon="check" title="Hamma tovar yetarli" /> : low.slice(0, 6).map((p) => (
            <div className="hm-r" key={p.id}><Thumb p={p} size={38} /><span className="hm-n"><b>{p.name}{p.size ? ' ' + p.size : ''}</b><small className="num">kamida {qty(p.min_stock, p.unit)} bo'lsin</small></span><span className={'tag num ' + (p.stock <= 0 ? 'bad' : 'warn')}>{p.stock <= 0 ? 'Tugagan' : qty(p.stock, p.unit)}</span></div>))}
        </section>
      </div>
    </>
  )
}

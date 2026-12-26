import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { api, errText } from '../lib/api'
import { initials, money, qty } from '../lib/format'
import type { HeatCell, StaffStat } from '../lib/types'
import { useShop } from '../session'

const DAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']
// Jadval odatda 9:00–21:00; bundan erta yoki kech savdo bo'lsa, o'zi kengayadi
const OPEN = 9, CLOSE = 21
const PERIODS: [Per, string][] = [['week', '7 kun'], ['month', 'Shu oy'], ['prev', "O'tgan oy"]]

type Per = 'week' | 'month' | 'prev'

export function ProfitTabs({ on }: { on: 'foyda' | 'xodim' }) {
  return <nav className="tabs" aria-label="Foyda bo'limlari"><Link to="/foyda" className={on === 'foyda' ? 'on' : ''}>Foyda</Link><Link to="/foyda/xodimlar" className={on === 'xodim' ? 'on' : ''}>Xodimlar</Link></nav>
}

// Davr chegarasi: 7 kun, shu oy yoki o'tgan oy
function span(per: Per): [Date, Date] {
  const now = new Date()
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  if (per === 'week') return [new Date(now.getTime() - 7 * 86400000), now]
  if (per === 'month') return [thisMonth, now]
  return [new Date(now.getFullYear(), now.getMonth() - 1, 1), thisMonth]
}

// Xodimlar natijasi: kim qancha sotdi va qaysi soatda xaridor ko'p
export function Staff() {
  const { shop, role } = useShop()
  const owner = role === 'owner'
  const [per, setPer] = useState<Per>('month')
  const [data, setData] = useState<StaffStat[] | null>(null)
  const [heat, setHeat] = useState<HeatCell[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!owner) return
    let live = true // davr tez almashsa, eski javob yangisini bosib ketmasin
    const [from, to] = span(per)
    setErr(''); setData(null); setHeat([])
    Promise.all([api.v2Staff(shop.id, from, to), api.v2Heat(shop.id, from, to)])
      .then(([s, h]) => { if (live) { setData(s); setHeat(h) } })
      .catch((e) => { if (live) setErr(errText(e)) })
    return () => { live = false }
  }, [shop.id, per, owner])
  const staff = data ?? []
  const sold = staff.some((s) => s.checks > 0)
  const max = Math.max(1, ...staff.map((s) => s.sales))
  const h0 = Math.min(OPEN, ...heat.map((c) => c.hour))
  const hours = Math.max(CLOSE, ...heat.map((c) => c.hour)) - h0 + 1
  const grid = useMemo(() => {
    const g: number[][] = DAYS.map(() => Array<number>(hours).fill(0))
    for (const c of heat) g[c.dow][c.hour - h0] = c.count
    return g
  }, [heat, h0, hours])
  const hmax = Math.max(1, ...grid.flat())
  let peak = { d: 0, h: h0, v: 0 }
  grid.forEach((row, d) => row.forEach((v, h) => { if (v > peak.v) peak = { d, h: h + h0, v } }))

  if (!owner) return <div className="banner err"><Icon name="alert" />Xodimlar natijasini faqat do'kon egasi ko'radi.</div>

  return (
    <>
      <div className="head">
        <Link className="back" to="/menyu" aria-label="Orqaga"><Icon name="back" size={22} /></Link>
        <div><h1>Xodimlar natijasi</h1><div className="muted" style={{ marginTop: 4 }}>Kim qancha sotdi va qaysi soatda xaridor ko'p</div></div>
        <ProfitTabs on="xodim" />
        <nav className="tabs sp" aria-label="Davr">{PERIODS.map(([k, l]) => <button key={k} className={per === k ? 'on' : ''} onClick={() => setPer(k)}>{l}</button>)}</nav>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        {err && <div className="pad"><div className="banner err" style={{ margin: 0 }}><Icon name="alert" />{err}</div></div>}
        {data === null && !err && <div className="pad muted">Yuklanmoqda…</div>}
        {data !== null && !sold && <div className="pad muted">Bu davrda sotuv yo'q</div>}
        {sold && staff.map((s, i) => {
          const avg = s.checks ? Math.round(s.sales / s.checks / 1000) * 1000 : 0
          return (
            <div className="st-row" key={s.name + i}>
              <span className={'st-rank num' + (i === 0 ? ' first' : '')}>{i + 1}</span>
              <span className="cu-av">{initials(s.name)}</span>
              <div className="st-n"><b>{s.name}</b><small>{s.role}</small></div>
              <div className="st-bar"><div className="num"><b>{money(s.sales)}</b> so'm</div><div className="bar"><i style={{ width: s.sales / max * 100 + '%' }} /></div></div>
              <div className="st-m num"><small>Chek</small><b>{s.checks}</b></div>
              <div className="st-m num"><small>O'rtacha chek</small><b>{avg ? `${money(avg / 1000)} ming` : '—'}</b></div>
              <div className="st-m num"><small>Mahsulot</small><b>{qty(Math.round(s.items * 10) / 10)}</b></div>
              <div className="st-m num"><small>Chegirma berdi</small><b>{s.off ? money(s.off) : '—'}</b></div>
              <div className="st-m num"><small>Qaytarilgan</small><b style={{ color: s.back ? 'var(--red)' : undefined }}>{s.back || '—'}</b></div>
            </div>
          )
        })}
      </section>

      <section className="card pad">
        <div className="head" style={{ marginBottom: 12 }}><div><h2>Qaysi soatda xaridor ko'p</h2><div className="sub">Odam ko'p paytda kassaga ikkinchi sotuvchini qo'ying</div></div></div>
        <div className="heat" style={{ '--hc': hours } as CSSProperties} role="img" aria-label="Hafta kunlari va soatlar bo'yicha cheklar soni">
          <span />{Array.from({ length: hours }, (_, h) => <span key={h} className="hh num">{h + h0}</span>)}
          {grid.map((row, d) => <Fragment key={d}>
            <span className="hd">{DAYS[d]}</span>
            {row.map((v, h) => <i key={h} title={`${DAYS[d]} ${h + h0}:00 — ${v} ta chek`} style={{ background: `rgba(11,122,122,${0.08 + (v / hmax) * 0.92})` }} />)}
          </Fragment>)}
        </div>
        <div className="heat-l"><span>kam</span><i /><span>ko'p</span><b>{peak.v > 0 ? `Eng gavjum: ${DAYS[peak.d]} ${peak.h}:00` : "Hali ma'lumot yo'q"}</b></div>
      </section>
    </>
  )
}

import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { initials, money } from '../lib/format'
import { HEAT, STAFF } from './demo'

const DAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']

export function ProfitTabs({ on }: { on: 'foyda' | 'xodim' }) {
  return <nav className="tabs" aria-label="Foyda bo'limlari"><Link to="/foyda" className={on === 'foyda' ? 'on' : ''}>Foyda</Link><Link to="/foyda/xodimlar" className={on === 'xodim' ? 'on' : ''}>Xodimlar</Link></nav>
}

// Xodimlar natijasi: kim qancha sotdi, qancha chegirma berdi, qaysi soatda xaridor ko'p
export function Staff() {
  const [per, setPer] = useState('month')
  const max = Math.max(...STAFF.map((s) => s.sales))
  const hmax = Math.max(...HEAT.flat())
  return (
    <>
      <div className="head">
        <div><h1>Xodimlar</h1><div className="muted" style={{ marginTop: 4 }}>Kim qancha sotdi va qanday ishladi</div></div>
        <ProfitTabs on="xodim" />
        <nav className="tabs sp" aria-label="Davr">{[['week', '7 kun'], ['month', 'Shu oy'], ['prev', "O'tgan oy"]].map(([k, l]) => <button key={k} className={per === k ? 'on' : ''} onClick={() => setPer(k)}>{l}</button>)}</nav>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        {STAFF.map((s, i) => {
          const avg = Math.round(s.sales / s.checks / 1000) * 1000
          const offPct = s.off / (s.sales + s.off) * 100
          return (
            <div className="st-row" key={s.name}>
              <span className={'st-rank num' + (i === 0 ? ' first' : '')}>{i + 1}</span>
              <span className="cu-av">{initials(s.name)}</span>
              <div className="st-n"><b>{s.name}</b><small>{s.role}{s.hours ? ` · ${s.hours} soat ishladi` : ''}</small></div>
              <div className="st-bar"><div className="num"><b>{money(s.sales)}</b> so'm</div><div className="bar"><i style={{ width: s.sales / max * 100 + '%' }} /></div></div>
              <div className="st-m num"><small>Chek</small><b>{s.checks}</b></div>
              <div className="st-m num"><small>O'rtacha chek</small><b>{money(avg / 1000)} ming</b></div>
              <div className={'st-m num' + (offPct > 5 ? ' warn' : '')}><small>Chegirma berdi</small><b>{money(s.off)}</b>{offPct > 5 && <span className="tag bad">{offPct.toFixed(1).replace('.', ',')}% · ko'p</span>}</div>
              <div className={'st-m num' + (s.back >= 5 ? ' warn' : '')}><small>Qaytarish</small><b>{s.back}</b></div>
            </div>
          )
        })}
      </section>

      <div className="banner" style={{ background: 'var(--red-l)', color: 'var(--red)' }}><Icon name="alert" />Jamshid Qosimov boshqalardan 3 baravar ko'p chegirma bergan (37 ta chekda). Tekshirib ko'ring.</div>

      <section className="card pad">
        <div className="head" style={{ marginBottom: 12 }}><div><h2>Qaysi soatda xaridor ko'p</h2><div className="sub">Odam ko'p paytda kassaga ikkinchi sotuvchini qo'ying</div></div></div>
        <div className="heat" role="img" aria-label="Hafta kunlari va soatlar bo'yicha xaridorlar soni">
          <span />{HEAT[0].map((_, h) => <span key={h} className="hh num">{h + 9}</span>)}
          {HEAT.map((row, d) => <Fragment key={d}>
            <span className="hd">{DAYS[d]}</span>
            {row.map((v, h) => <i key={d + '-' + h} title={`${DAYS[d]} ${h + 9}:00 — ${v} xaridor`} style={{ background: `rgba(11,122,122,${0.08 + (v / hmax) * 0.92})` }} />)}
          </Fragment>)}
        </div>
        <div className="heat-l"><span>kam</span><i /><span>ko'p</span><b>Eng gavjum: shanba 17:00–19:00</b></div>
      </section>
    </>
  )
}

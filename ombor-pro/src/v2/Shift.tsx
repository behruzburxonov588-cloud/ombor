import { useMemo, useState } from 'react'
import { SaleHeader } from '../components/SaleTabs'
import { Icon } from '../components/Icon'
import { money, parseMoney } from '../lib/format'
import { useShop } from '../session'
import { SHIFTS } from './demo'

const NOTES = [200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000]
const hm = (iso: string) => iso.slice(11, 16)
const dm = (iso: string) => { const [, m, d] = iso.slice(0, 10).split('-'); return `${+d}.${m}` }

// Smena: kun boshida kassadagi pul, kun oxirida sanab yopish
export function Shift() {
  const { user } = useShop()
  const [closing, setClosing] = useState(false)
  const [cnt, setCnt] = useState<Record<number, number>>({ 200000: 17, 100000: 15, 50000: 12, 20000: 10, 10000: 14, 5000: 9, 2000: 13, 1000: 5 })
  const [byTotal, setByTotal] = useState(false)
  const [totTxt, setTotTxt] = useState('')
  const s = { start: 200000, cash: 6120000, card: 3940000, debt: 450000, back: 89000, off: 126000, out: 300000, checks: 38, open: '08:54' }
  const expected = s.start + s.cash - s.back - s.out
  const counted = byTotal ? parseMoney(totTxt) : NOTES.reduce((a, n) => a + n * (cnt[n] || 0), 0)
  const diff = counted - expected
  const hours = useMemo(() => { const now = new Date(); const [h, m] = s.open.split(':').map(Number); const mins = now.getHours() * 60 + now.getMinutes() - (h * 60 + m); return mins > 0 ? `${Math.floor(mins / 60)} soat ${mins % 60} daqiqa` : '' }, [])

  return (
    <>
      <SaleHeader />
      <section className="sh-live">
        <div className="shl-l">
          <span className="shl-dot" aria-hidden />
          <div>
            <small>Smena ochiq · bugun {s.open} dan beri{hours ? ` (${hours})` : ''}</small>
            <b>{user.name || 'Kassir'}</b>
          </div>
        </div>
        <div className="shl-n num"><small>Tushum</small><b>{money(s.cash + s.card + s.debt)}</b><span>{s.checks} ta chek</span></div>
        {!closing && <button className="btn big" onClick={() => setClosing(true)}><Icon name="lock" size={20} />Smenani yopish</button>}
      </section>

      <div className="cols">
        <div className="col-main">
          <div className="shf-grid">
            <div className="shf c"><Icon name="cash" /><small>Naqd</small><b className="num">{money(s.cash)}</b></div>
            <div className="shf k"><Icon name="card" /><small>Karta</small><b className="num">{money(s.card)}</b></div>
            <div className="shf d"><Icon name="book" /><small>Qarzga</small><b className="num">{money(s.debt)}</b></div>
            <div className="shf g"><Icon name="tag" /><small>Chegirma berildi</small><b className="num">{money(s.off)}</b></div>
          </div>

          <section className="card pad cash-calc">
            <h2>Kassada qancha bo'lishi kerak</h2>
            <div className="cc-rows num">
              <span><em>Ertalab kassada edi</em><b>{money(s.start)}</b></span>
              <span><em>Naqd savdo</em><b className="p">+{money(s.cash)}</b></span>
              <span><em>Qaytarilgan chek (1 ta)</em><b className="m">−{money(s.back)}</b></span>
              <span><em>Kassadan olingan xarajat</em><b className="m">−{money(s.out)}</b></span>
              <span className="tot"><em>Bo'lishi kerak</em><b>{money(expected)} so'm</b></span>
            </div>
          </section>

          {closing && <section className="card pad count-box">
            <div className="head" style={{ gap: 10 }}>
              <div><h2>Kassadagi pulni sanang</h2><div className="sub">Har bir kupyuradan nechta borligini yozing</div></div>
              <div className="tabs sp"><button className={!byTotal ? 'on' : ''} onClick={() => setByTotal(false)}>Kupyuralab</button><button className={byTotal ? 'on' : ''} onClick={() => setByTotal(true)}>Umumiy summa</button></div>
            </div>
            {!byTotal ? <div className="notes">
              {NOTES.map((n) => (
                <div className="note" key={n}>
                  <span className={'nt-face n' + n}>{n >= 1000 ? money(n / 1000) : n}<small>{n >= 1000 ? 'ming' : ''}</small></span>
                  <span className="nt-q">
                    <button className="qb" aria-label="Kamaytirish" onClick={() => setCnt({ ...cnt, [n]: Math.max(0, (cnt[n] || 0) - 1) })}><Icon name="minus" size={16} /></button>
                    <input className="num" inputMode="numeric" value={cnt[n] || ''} placeholder="0" aria-label={`${money(n)} so'mlik nechta`} onChange={(e) => setCnt({ ...cnt, [n]: parseMoney(e.target.value) })} />
                    <button className="qb" aria-label="Ko'paytirish" onClick={() => setCnt({ ...cnt, [n]: (cnt[n] || 0) + 1 })}><Icon name="plus" size={16} /></button>
                  </span>
                  <b className="num nt-s">{money(n * (cnt[n] || 0))}</b>
                </div>
              ))}
            </div> : <label className="lb">Kassadagi jami naqd pul<input className="fld num" style={{ fontSize: 22, minHeight: 58 }} inputMode="numeric" value={totTxt} onChange={(e) => setTotTxt(e.target.value)} placeholder="0" /></label>}
            <div className={'cnt-res num ' + (diff === 0 ? 'ok' : diff < 0 ? 'bad' : 'over')}>
              <span><small>Sanaldi</small><b>{money(counted)}</b></span>
              <span><small>Bo'lishi kerak</small><b>{money(expected)}</b></span>
              <span className="d"><small>{diff === 0 ? 'Farq yo\'q' : diff < 0 ? 'Kamomad' : 'Ortiqcha'}</small><b>{diff === 0 ? <><Icon name="check" size={22} />To'g'ri</> : (diff < 0 ? '−' : '+') + money(Math.abs(diff))}</b></span>
            </div>
            {diff !== 0 && <label className="lb">Izoh {diff < 0 ? '(kamomad sababi)' : ''}<input className="fld" placeholder="Masalan: mijozga qaytim ko'p berildi" /></label>}
            <div className="row">
              <button className="btn ok big" style={{ flex: 1 }}><Icon name="printer" size={20} />Yopish va Z-hisobot chiqarish</button>
              <button className="btn sec big" onClick={() => setClosing(false)}>Bekor</button>
            </div>
            <div className="muted" style={{ fontSize: 13 }}>Yopilgach hisobot egaga Telegram orqali boradi. Ertangi smena {money(Math.min(counted, 200000))} so'm bilan ochiladi.</div>
          </section>}
        </div>

        <aside className="col-side">
          <section className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Oldingi smenalar</h2></div>
            {SHIFTS.map((x) => {
              const exp = x.start + x.cash - x.out - (x.back ? 89000 : 0); const d = (x.counted ?? exp) - exp
              return (
                <div className="sh-row" key={x.id}>
                  <div className="shr-d num"><b>{dm(x.open)}</b><small>{hm(x.open)}–{x.close ? hm(x.close) : ''}</small></div>
                  <div style={{ flex: 1, minWidth: 0 }}><b>{x.who}</b><div className="muted num" style={{ fontSize: 13 }}>{money(x.cash + x.card + x.debt)} so'm · {x.checks} chek</div></div>
                  <span className={'tag num ' + (d === 0 ? 'ok' : d < 0 ? 'bad' : 'warn')}>{d === 0 ? "To'g'ri" : (d < 0 ? '−' : '+') + money(Math.abs(d))}</span>
                </div>
              )
            })}
          </section>
        </aside>
      </div>
    </>
  )
}

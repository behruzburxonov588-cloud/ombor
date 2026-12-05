import { useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { formatPhone, initials, money } from '../lib/format'
import { useShop } from '../session'
import { CUSTOMERS, level, type Customer } from './demo'

type Seg = 'all' | 'loyal' | 'new' | 'lost' | 'bday'
const SEGS: [Seg, string, (c: Customer) => boolean][] = [
  ['all', 'Hammasi', () => true],
  ['loyal', 'Doimiy', (c) => c.visits >= 10],
  ['new', 'Yangi', (c) => c.visits <= 3],
  ['lost', 'Uzoq kelmagan', (c) => c.last >= 30],
  ['bday', "Tug'ilgan kuni yaqin", (c) => !!c.born && c.born.endsWith('-12')],
]
const ago = (d: number) => d === 0 ? 'bugun' : d === 1 ? 'kecha' : d < 30 ? `${d} kun oldin` : `${Math.floor(d / 30)} oy oldin`

export function Customers() {
  const { shop } = useShop()
  const [seg, setSeg] = useState<Seg>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Customer | null>(null)
  const [pct, setPct] = useState({ base: 1, silver: 2, gold: 3 })
  const list = useMemo(() => CUSTOMERS.filter(SEGS.find((s) => s[0] === seg)![2]).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q.replace(/\D/g, ''))).sort((a, b) => b.spent - a.spent), [seg, q])
  const bonusAll = CUSTOMERS.reduce((a, c) => a + c.bonus, 0)
  const back = CUSTOMERS.filter((c) => c.last < 30 && c.visits > 1).length

  return (
    <>
      <div className="head">
        <div><h1>Mijozlar</h1><div className="sub">Kim qancha xarid qilgan, kimda qancha bonus bor</div></div>
        <div className="head-acts"><button className="btn sec"><Icon name="send" size={18} />Xabar yuborish</button><button className="btn ok"><Icon name="plus" size={18} />Yangi mijoz</button></div>
      </div>

      <div className="stats">
        <Stat icon="users" label="Jami mijoz" value={CUSTOMERS.length} sub={`shu oy +${CUSTOMERS.filter((c) => c.since >= '2026-12-01').length} yangi`} />
        <Stat icon="star" tone="teal" label="Qaytib kelganlar" value={Math.round(back / CUSTOMERS.length * 100) + '%'} sub={`${back} kishi 30 kun ichida`} />
        <Stat icon="wallet" tone="gold" label="Mijozlardagi bonus" value={money(bonusAll)} sub="so'm, xaridda ishlatiladi" />
        <Stat icon="cart" label="O'rtacha xarid" value={money(Math.round(CUSTOMERS.reduce((a, c) => a + c.spent, 0) / CUSTOMERS.reduce((a, c) => a + c.visits, 0) / 1000) * 1000)} sub="so'm bir kelganda" />
      </div>

      <section className="bonus-prog">
        <div className="bp-t"><b>Bonus dasturi</b><span>Mijoz har xariddan pulning bir qismini bonus qilib oladi va keyingi safar shu bonus bilan to'laydi.</span></div>
        <div className="bp-lv">
          {([['base', 'Oddiy', 'boshlang\'ich'], ['silver', 'Kumush', '1,5 mln dan'], ['gold', 'Oltin', '5 mln dan']] as const).map(([k, n, h]) => (
            <div key={k} className={'lv ' + k}>
              <span className="lv-ic"><Icon name="star" size={16} /></span>
              <div><b>{n}</b><small>{h}</small></div>
              <span className="lv-p num"><button aria-label="Kamaytirish" onClick={() => setPct({ ...pct, [k]: Math.max(0, pct[k] - 1) })}>−</button>{pct[k]}%<button aria-label="Ko'paytirish" onClick={() => setPct({ ...pct, [k]: Math.min(10, pct[k] + 1) })}>+</button></span>
            </div>
          ))}
        </div>
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="toolbar" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
          <span className="search grow"><Icon name="search" /><input className="fld" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <div className="seg-chips">{SEGS.map(([k, l, f]) => <button key={k} className={'chip' + (seg === k ? ' on' : '')} onClick={() => setSeg(k)}>{l} <span className="num">{CUSTOMERS.filter(f).length}</span></button>)}</div>
        </div>
        <div className="scroll-x"><table className="tbl stack cust-tbl">
          <thead><tr><th>Mijoz</th><th style={{ textAlign: 'right' }}>Xaridlar</th><th style={{ textAlign: 'right' }}>Jami xarid</th><th style={{ textAlign: 'right' }}>Bonus</th><th>Oxirgi marta</th><th /></tr></thead>
          <tbody>{list.map((c) => { const l = level(c); return (
            <tr key={c.id} onClick={() => setOpen(c)} style={{ cursor: 'pointer' }}>
              <td className="c-main"><span className="cu"><span className={'cu-av ' + l.id}>{initials(c.name)}</span><span><b>{c.name}</b><small className="num">{formatPhone(c.phone)}</small></span></span></td>
              <td className="num" data-l="xarid" style={{ textAlign: 'right' }}>{c.visits} marta</td>
              <td className="num" data-l="jami" style={{ textAlign: 'right', fontWeight: 700 }}>{money(c.spent)}</td>
              <td className="num" data-l="bonus" style={{ textAlign: 'right', color: 'var(--gold-d)', fontWeight: 700 }}>{money(c.bonus)}</td>
              <td data-l="oxirgi"><span className={c.last >= 30 ? 'tag bad' : c.last <= 1 ? 'tag ok' : 'muted'}>{ago(c.last)}</span></td>
              <td className="c-end" style={{ textAlign: 'right' }}>{c.born?.endsWith('-12') && <span className="tag warn">🎂 {c.born.slice(0, 2)}-dekabr</span>}{c.debt > 0 && <span className="tag bad num" style={{ marginLeft: 6 }}>qarz {money(c.debt)}</span>}</td>
            </tr>
          ) })}</tbody>
        </table></div>
      </section>

      {open && <CustDrawer c={open} shopName={shop.name} onClose={() => setOpen(null)} />}
    </>
  )
}

function CustDrawer({ c, shopName, onClose }: { c: Customer; shopName: string; onClose: () => void }) {
  const l = level(c)
  const next = l.id === 'base' ? 1500000 : l.id === 'silver' ? 5000000 : 0
  const BUYS = [
    { d: '05.12', n: 'Sut 1 l, Non, Tuxum 10 talik +3', s: 186000, b: 3700 },
    { d: '02.12', n: 'Guruch 5 kg, Yog\' 1 l, Shakar', s: 242000, b: 4800 },
    { d: '28.11', n: 'Choy, Pechenye, Sharbat 1 l +5', s: 158000, b: 3200 },
    { d: '24.11', n: 'Un 10 kg, Makaron, Pomidor pastasi', s: 211000, b: 4200, used: 12000 },
  ]
  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer cust-dr" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={c.name}>
        <div className="head"><h2>{c.name}</h2><button className="qb sp" style={{ border: 0 }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button></div>
        <div className={'loy-card ' + l.id}>
          <div className="lc-top"><span>{shopName}</span><span className="lc-lv"><Icon name="star" size={14} />{l.name}</span></div>
          <div className="lc-bal"><small>Bonus hisobi</small><b className="num">{money(c.bonus)} <em>so'm</em></b></div>
          <div className="lc-bot num"><span>{c.name}</span><span>{formatPhone(c.phone)}</span></div>
        </div>
        {next > 0 && <div className="lv-next">
          <div className="num"><span>{l.id === 'base' ? 'Kumush' : 'Oltin'} darajagacha</span><b>{money(Math.max(0, next - c.spent))} so'm qoldi</b></div>
          <div className="bar"><i style={{ width: Math.min(100, c.spent / next * 100) + '%' }} /></div>
        </div>}
        <div className="cd-stats num">
          <span><small>Xaridlar</small><b>{c.visits}</b></span>
          <span><small>Jami</small><b>{money(c.spent / 1000000 >= 1 ? Math.round(c.spent / 100000) / 10 : c.spent)}{c.spent >= 1000000 ? ' mln' : ''}</b></span>
          <span><small>O'rtacha</small><b>{money(Math.round(c.spent / c.visits / 1000))} ming</b></span>
          <span><small>Qarz</small><b style={{ color: c.debt ? 'var(--red)' : undefined }}>{c.debt ? money(c.debt) : "yo'q"}</b></span>
        </div>
        <div className="row"><button className="btn soft" style={{ flex: 1 }}><Icon name="plus" size={18} />Bonus qo'shish</button><button className="btn sec" style={{ flex: 1 }}><Icon name="send" size={18} />Xabar</button><button className="btn sec"><Icon name="edit" size={18} /></button></div>
        <div>
          <h2 style={{ fontSize: 16, marginBottom: 8 }}>Oxirgi xaridlar</h2>
          {BUYS.map((b, i) => (
            <div className="cd-buy" key={i}>
              <span className="num cb-d">{b.d}</span>
              <div style={{ flex: 1, minWidth: 0 }}><div className="cb-n">{b.n}</div><small className="num">{b.used ? <span style={{ color: 'var(--red)' }}>bonusdan −{money(b.used)} · </span> : null}<span style={{ color: 'var(--gold-d)' }}>+{money(b.b)} bonus</span></small></div>
              <b className="num">{money(b.s)}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

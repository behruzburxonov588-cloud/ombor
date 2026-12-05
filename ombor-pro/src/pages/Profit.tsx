import { useEffect, useMemo, useState } from 'react'
import { api, errText } from '../lib/api'
import type { Expense, ProfitReport } from '../lib/types'
import { money, parseMoney, qty } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { v2On } from '../lib/plan'
import { ProfitTabs } from '../v2/Staff'

type Period = 'today' | 'yesterday' | 'week' | 'month' | 'prev'
const PERIODS: [Period, string][] = [['today', 'Bugun'], ['yesterday', 'Kecha'], ['week', '7 kun'], ['month', 'Shu oy'], ['prev', "O'tgan oy"]]
const CATS = ['Ijara', 'Ish haqi', 'Svet, gaz, suv', 'Transport', 'Soliq', 'Paket va mayda', 'Tamir', 'Boshqa']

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

const when = (iso: string) => {
  const d = new Date(iso); const z = (n: number) => String(n).padStart(2, '0')
  return `${z(d.getDate())}.${z(d.getMonth() + 1)} ${z(d.getHours())}:${z(d.getMinutes())}`
}

export function Profit() {
  const { shop, role } = useShop()
  const toast = useToast()
  const [period, setPeriod] = useState<Period>('today')
  const [rep, setRep] = useState<ProfitReport | null>(null)
  const [exps, setExps] = useState<Expense[]>([])
  const [err, setErr] = useState('')
  const [f, setF] = useState({ amount: '', cat: CATS[0], note: '' })
  const [busy, setBusy] = useState(false)
  const [from, to] = useMemo(() => range(period), [period])

  const load = () => {
    setErr('')
    api.profitReport(shop.id, from, to).then(setRep).catch((e) => setErr(errText(e)))
    api.expenses(shop.id, from, to).then(setExps).catch(() => {})
  }
  useEffect(load, [shop.id, from, to])

  if (role !== 'owner') return <div className="banner err"><Icon name="alert" />Foyda bo'limini faqat do'kon egasi ko'radi.</div>

  async function addExp(e: React.FormEvent) {
    e.preventDefault()
    const amount = parseMoney(f.amount)
    if (!amount) return toast('Summani kiriting', 'err')
    setBusy(true)
    try {
      await api.addExpense(shop.id, amount, f.cat, f.note.trim() || null)
      toast('Xarajat yozildi'); setF({ ...f, amount: '', note: '' })
      if (period !== 'today' && period !== 'week' && period !== 'month') setPeriod('today'); else load()
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function delExp(x: Expense) {
    if (!confirm(`${money(x.amount)} so'mlik "${x.category}" xarajati o'chirilsinmi?`)) return
    try { await api.deleteExpense(shop.id, x.id); load() } catch (e) { toast(errText(e), 'err') }
  }

  const byCat = exps.reduce<Record<string, number>>((a, x) => ({ ...a, [x.category]: (a[x.category] ?? 0) + x.amount }), {})
  // Xarajat foydadan emas, savdodan ayiriladi: kassada qolgan pul = savdo − xarajat
  const profit = rep?.profit ?? 0
  const left = (rep?.revenue ?? 0) - (rep?.expenses ?? 0)
  const pl = PERIODS.find((x) => x[0] === period)?.[1].toLowerCase()

  return (
    <>
      <div className="head">
        <div><h1>Foyda</h1><div className="muted" style={{ marginTop: 4 }}>Savdo, undan chiqqan xarajatlar va tovardan qolgan foyda</div></div>
        {v2On(shop) && <ProfitTabs on="foyda" />}
        <nav className="tabs sp" aria-label="Davr">{PERIODS.map(([k, l]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}</nav>
      </div>
      {err && <div className="banner err">{err}</div>}

      <div className="pf-grid">
        <section className={'hero-card cash' + (left < 0 ? ' neg' : '')}>
          <div className="hc-top"><div>
            <small>Savdodan qolgan pul · {pl}</small>
            <b className="num" key={left}>{left < 0 ? '−' : ''}{money(Math.abs(left))} <em>so'm</em></b>
          </div></div>
          <div className="formula num">
            <span><small>Savdo</small><b>{money(rep?.revenue ?? 0)}</b><em>{rep?.count ?? 0} ta chek</em></span>
            <i>−</i>
            <span><small>Xarajatlar</small><b>{money(rep?.expenses ?? 0)}</b><em>ijara, ish haqi…</em></span>
            <i>=</i>
            <span className="res"><small>Qoldi</small><b>{left < 0 ? '−' : ''}{money(Math.abs(left))}</b><em>qo'lingizda</em></span>
          </div>
        </section>

        <section className={'hero-card' + (profit < 0 ? ' neg' : '')}>
          <div className="hc-top">
            <div>
              <small>Tovardan foyda · {pl}</small>
              <b className="num" key={profit}>{profit < 0 ? '−' : profit > 0 ? '+' : ''}{money(Math.abs(profit))} <em>so'm</em></b>
            </div>
            {rep && rep.revenue > 0 && <span className="hc-pct num">{Math.round((profit / rep.revenue) * 100)}% <small>ustama</small></span>}
          </div>
          {rep && rep.revenue > 0 ? <>
            <div className="split" aria-label="Savdo pulining taqsimoti">
              <i className="c" style={{ width: Math.max(0, (rep.cost / rep.revenue) * 100) + '%' }} /><i className="p" style={{ width: Math.max(0, (profit / rep.revenue) * 100) + '%' }} />
            </div>
            <div className="split-l num">
              <span><i className="c" />Tovar kelish narxi {money(rep.cost)}</span>
              <span><i className="p" />Foyda {money(Math.max(0, profit))}</span>
            </div>
          </> : <div className="hc-empty">Bu davrda hali sotuv yo'q. Sotganingiz sari foyda shu yerda o'sib boradi.</div>}
        </section>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2 style={{ margin: 0 }}>Qaysi tovardan qancha foyda</h2></div>
        {!rep?.items.length ? <div className="empty"><Icon name="box" size={28} />Bu davrda sotuv yo'q</div> : (
          <div className="scroll-x"><table className="tbl stack">
            <thead><tr><th>Mahsulot</th><th style={{ textAlign: 'right' }}>Sotildi</th><th style={{ textAlign: 'right' }}>Sotuv</th><th style={{ textAlign: 'right' }}>Tannarx</th><th style={{ textAlign: 'right' }}>Foyda</th></tr></thead>
            <tbody>{rep.items.map((i) => (
              <tr key={i.name + i.unit}><td className="c-main"><b>{i.name}</b></td><td className="num" data-l="sotildi" style={{ textAlign: 'right' }}>{qty(i.qty, i.unit)}</td>
                <td className="num" data-l="sotuv" style={{ textAlign: 'right' }}>{money(i.revenue)}</td><td className="num muted c-hide" style={{ textAlign: 'right' }}>{money(i.cost)}</td>
                <td className="num c-end" data-l="foyda" style={{ textAlign: 'right', fontWeight: 700, color: i.profit < 0 ? 'var(--red)' : 'var(--teal-d)' }}>{i.profit < 0 ? '−' : ''}{money(Math.abs(i.profit))}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2 style={{ margin: 0 }}>Xarajatlar</h2><div className="muted" style={{ fontSize: 14, marginTop: 4 }}>Do'kon uchun ishlatilgan pulni yozing: ijara, ish haqi, svet va boshqalar</div></div>
        <form onSubmit={addExp} className="row" style={{ padding: '16px 20px', alignItems: 'flex-end', background: 'var(--blue-ll)' }}>
          <label className="lb" style={{ flex: '1 1 140px' }}>Summa<input className="fld num" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0" /></label>
          <div className="lb" style={{ flex: '1 1 160px' }}>Nima uchun<Picker value={f.cat} title="Xarajat turi" onChange={(v) => setF({ ...f, cat: v })} options={CATS.map((c) => ({ value: c, label: c }))} /></div>
          <label className="lb" style={{ flex: '2 1 200px' }}>Izoh (ixtiyoriy)<input className="fld" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Masalan: noyabr ijarasi" /></label>
          <button className="btn" style={{ minHeight: 48 }} disabled={busy}><Icon name="plus" size={18} />Yozish</button>
        </form>
        {Object.keys(byCat).length > 0 && <div className="row" style={{ padding: '12px 20px', gap: 8 }}>{Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => <span key={c} className="tag warn num">{c}: {money(v)}</span>)}</div>}
        {!exps.length ? <div className="empty">Bu davrda xarajat yozilmagan</div> : exps.map((x) => (
          <div key={x.id} className="line" style={{ padding: '12px 20px', borderTop: '1px solid var(--line)' }}>
            <div style={{ flex: 1 }}><b>{x.category}</b>{x.note && <span className="muted"> · {x.note}</span>}<div className="muted num" style={{ fontSize: 13 }}>{when(x.created_at)}</div></div>
            <b className="num" style={{ color: 'var(--red)' }}>−{money(x.amount)}</b>
            <button className="qb" style={{ border: 0, color: 'var(--red)', marginLeft: 8 }} aria-label="O'chirish" onClick={() => delExp(x)}><Icon name="x" size={16} /></button>
          </div>
        ))}
      </section>
    </>
  )
}

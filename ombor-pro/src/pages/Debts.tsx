import { useEffect, useMemo, useState } from 'react'
import { api, errText } from '../lib/api'
import type { Contact, ContactKind, HistoryRow, Installment } from '../lib/types'
import { planOf, dmy } from '../lib/installment'
import { dateOf, formatPhone, initials, money, parseMoney, tint } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'

export function Debts() {
  const { shop } = useShop()
  const toast = useToast()
  const [kind, setKind] = useState<ContactKind>('customer')
  const [list, setList] = useState<Contact[]>([])
  const [q, setQ] = useState('')
  const [onlyDebt, setOnlyDebt] = useState(true)
  const [sel, setSel] = useState<Contact | null>(null)
  const [hist, setHist] = useState<HistoryRow[]>([])
  const [amt, setAmt] = useState('')
  const [method, setMethod] = useState<'cash' | 'card'>('cash')
  const [adding, setAdding] = useState<{ name: string; phone: string } | null>(null)
  // Muddatli to'lovlar: ochiq jadvallar (ro'yxat uchun) va tanlangan mijozning hammasi
  const [plans, setPlans] = useState<Installment[]>([])
  const [selPlans, setSelPlans] = useState<Installment[]>([])
  const [onlyInst, setOnlyInst] = useState(false)

  const load = async (keep?: string) => {
    api.installments(shop.id).then(setPlans).catch(() => setPlans([]))
    const l = await api.contacts(shop.id, kind)
    setList(l)
    const s = l.find((c) => c.id === keep) ?? null
    setSel(s)
  }
  useEffect(() => { load().catch((e) => toast(errText(e), 'err')); setSel(null) }, [shop.id, kind])
  useEffect(() => {
    if (!sel) return
    api.history(shop.id, sel).then(setHist).catch(() => {})
    api.installments(shop.id, sel.id).then((ps) => {
      setSelPlans(ps)
      // muddatli mijozda: odatda shu oy to'lashi kerak bo'lgan summa taklif qilinadi
      const due = ps.filter((p) => !p.closed_at).reduce((a, p) => { const x = planOf(p); return a + (x.late || x.next?.left || 0) }, 0)
      setAmt(money(due > 0 ? Math.min(due, sel.balance) : Math.max(0, sel.balance)))
    }).catch(() => { setSelPlans([]); setAmt(money(Math.max(0, sel.balance))) })
  }, [sel?.id, sel?.balance])
  const planBy = useMemo(() => {
    const m: Record<string, { late: number; next: string | null; count: number }> = {}
    for (const p of plans) { const x = planOf(p); const o = (m[p.contact_id] ??= { late: 0, next: null, count: 0 }); o.late += x.late; o.count++; if (x.next && (!o.next || x.next.due < o.next)) o.next = x.next.due }
    return m
  }, [plans])
  const lateSum = Object.values(planBy).reduce((a, x) => a + x.late, 0)
  const lateCount = Object.values(planBy).filter((x) => x.late > 0).length

  const shown = useMemo(() => list.filter((c) => (!onlyDebt || c.balance > 0) && (!onlyInst || planBy[c.id]) && (!q || c.name.toLowerCase().includes(q.toLowerCase()) || (c.phone ?? '').includes(q)))
    .sort((a, b) => (planBy[b.id]?.late ?? 0) - (planBy[a.id]?.late ?? 0)), [list, q, onlyDebt, onlyInst, planBy])
  const total = list.reduce((a, c) => a + Math.max(0, c.balance), 0)
  const cust = kind === 'customer'

  async function pay() {
    if (!sel) return
    const a = parseMoney(amt)
    if (a <= 0) return toast('Summani kiriting', 'err')
    try {
      await api.payDebt(shop.id, sel.id, a, method)
      toast(cust ? `${money(a)} so'm qabul qilindi` : `${money(a)} so'm to'landi`)
      await load(sel.id)
    } catch (e) { toast(errText(e), 'err') }
  }
  async function addContact(e: React.FormEvent) {
    e.preventDefault()
    if (!adding?.name.trim()) return
    try { const c = await api.saveContact(shop.id, { kind, name: adding.name.trim(), phone: adding.phone.trim() || null }); setAdding(null); setOnlyDebt(false); await load(c.id) }
    catch (e) { toast(errText(e), 'err') }
  }

  const quick = sel && sel.balance > 0 ? [...new Set([sel.balance, Math.round(sel.balance / 2 / 1000) * 1000, 500000, 100000])].filter((v) => v > 0 && v <= sel.balance) : []

  const top = list.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance)[0]
  return (
    <>
      <div className="head">
        <h1>Qarzlar</h1>
        <nav className="tabs sp">
          <button className={cust ? 'on' : ''} onClick={() => setKind('customer')}>Mijozlar</button>
          <button className={!cust ? 'on' : ''} onClick={() => setKind('supplier')}>Yetkazib beruvchilar</button>
        </nav>
        <button className="btn" onClick={() => setAdding({ name: '', phone: '' })}><Icon name="plus" size={18} />Qo'shish</button>
      </div>
      <div className="stats">
        <Stat icon="book" tone={total > 0 ? 'red' : 'teal'} label={cust ? 'Mijozlar bizga qarz' : 'Biz yetkazib beruvchilarga qarz'} value={<>{money(total)} <small>so'm</small></>} />
        <Stat icon="users" label="Qarzdorlar soni" value={<>{list.filter((c) => c.balance > 0).length} <small>ta</small></>} sub={`jami ${list.length} ta ${cust ? 'mijoz' : 'yetkazib beruvchi'}`} />
        {cust && plans.length > 0
          ? <Stat icon="calendar" tone={lateSum > 0 ? 'red' : 'teal'} label="Muddati o'tgan to'lovlar" value={lateSum > 0 ? money(lateSum) : "Yo'q"} sub={lateSum > 0 ? `${lateCount} ta mijoz kechiktirgan` : `${plans.length} ta muddatli to'lov, hammasi o'z vaqtida`} />
          : <Stat icon="alert" tone="gold" label="Eng katta qarz" value={money(Math.max(0, ...list.map((c) => c.balance)))} sub={top?.name} />}
      </div>
      <div className="cols">
        <section className="col-main">
          <div className="row debt-filter" style={{ alignItems: 'center' }}>
            <input className="fld" style={{ flex: '1 1 220px' }} placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" />
            <button className={'chip' + (onlyDebt ? ' on' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyDebt(!onlyDebt)} aria-pressed={onlyDebt}>Qarzi borlar</button>
            {cust && plans.length > 0 && <button className={'chip' + (onlyInst ? ' on' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyInst(!onlyInst)} aria-pressed={onlyInst}><Icon name="calendar" size={16} />Muddatli ({Object.keys(planBy).length})</button>}
          </div>
          {adding && (
            <form className="card pad row" onSubmit={addContact} style={{ border: '2px solid var(--blue)' }}>
              <label className="lb" style={{ flex: '2 1 200px' }}>Ism<input className="fld" autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} /></label>
              <label className="lb" style={{ flex: '1 1 160px' }}>Telefon<input className="fld num" value={adding.phone} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} placeholder="+998" /></label>
              <button className="btn">Saqlash</button><button type="button" className="btn ghost" onClick={() => setAdding(null)}>Bekor</button>
            </form>
          )}
          <div className="card scroll-x">
            {!shown.length ? (cust ? <Empty icon="users" title={onlyDebt ? "Qarzdor mijoz yo'q" : "Mijozlar ro'yxati bo'sh"} text="Kassada «Qarzga» tugmasi bilan sotsangiz, mijoz va uning qarzi shu yerda paydo bo'ladi." /> : <Empty icon="users" title="Yetkazib beruvchilar yo'q" text="Tovar qabul qilishda «Kimdan keldi» ni yozsangiz, u shu yerda paydo bo'ladi. To'lanmagan pul qarz bo'lib turadi." />) : (
              <table className="tbl">
                <thead><tr><th>{cust ? 'Mijoz' : 'Yetkazib beruvchi'}</th><th className="hide-sm">Telefon</th><th style={{ textAlign: 'right' }}>{cust ? 'Bizga qarzi' : 'Bizning qarzimiz'}</th></tr></thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.id} className={sel?.id === c.id ? 'sel' : ''}>
                      <td><button className="who-btn" onClick={() => setSel(c)}><span className="av" style={{ background: tint(c.name) }}>{initials(c.name)}</span><span>{c.name}{c.phone && <small className="only-sm num">{formatPhone(c.phone)}</small>}
                        {planBy[c.id] && <small className={'inst-tag num' + (planBy[c.id].late ? ' late' : '')}>{planBy[c.id].late ? `Kechikkan ${money(planBy[c.id].late)}` : planBy[c.id].next ? `Muddatli · keyingi ${dmy(planBy[c.id].next!)}` : 'Muddatli'}</small>}</span></button></td>
                      <td className="num muted hide-sm">{formatPhone(c.phone) || '—'}</td>
                      <td className="num" style={{ textAlign: 'right' }}><span className={'amt ' + (c.balance > 0 ? 'bad' : 'ok')}>{c.balance > 0 ? money(c.balance) : "Qarzi yo'q"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <aside className="card pad col-side sticky">
          {!sel ? <div className="empty pick-hint"><Icon name="users" size={32} />Ro'yxatdan birini tanlang</div> : (
            <>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div className="thumb" style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--blue-l)', fontSize: 20 }}>{initials(sel.name)}</div>
                <div><b style={{ fontSize: 19 }}>{sel.name}</b><div className="muted num">{formatPhone(sel.phone)}</div></div>
              </div>
              <div style={{ background: sel.balance > 0 ? 'var(--red-l)' : 'var(--teal-l)', color: sel.balance > 0 ? 'var(--red)' : 'var(--teal-d)', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{cust ? 'Bizga qarzi' : 'Bizning qarzimiz'}</div>
                <div className="num" style={{ fontSize: 30, fontWeight: 800 }}>{money(sel.balance)} so'm</div>
              </div>
              {selPlans.filter((p) => !p.closed_at).map((p) => {
                const x = planOf(p)
                return (
                  <div className="plan" key={p.id}>
                    <div className="plan-h"><Icon name="calendar" size={18} /><b>Muddatli to'lov{p.sale_number ? ` · chek #${p.sale_number}` : ''}</b>{x.late > 0 ? <span className="tag bad">Kechikkan</span> : <span className="tag ok">O'z vaqtida</span>}</div>
                    <div className="plan-bar" aria-label={`${x.pct}% to'landi`}><i style={{ width: x.pct + '%' }} /></div>
                    <div className="plan-meta num"><span>To'landi <b>{money(p.paid + p.down)}</b> / {money(p.total)}</span><span>{x.paidMonths}/{p.months} oy</span></div>
                    {x.late > 0 && <div className="banner err" style={{ margin: 0 }}>Muddati o'tgan: <b className="num">{money(x.late)} so'm</b></div>}
                    {x.next && <div className="plan-next num"><span>Keyingi to'lov</span><b>{money(x.next.left)} so'm</b><small>{dmy(x.next.due)}</small></div>}
                    <details className="plan-list">
                      <summary>To'lov jadvali ({p.months} oy)</summary>
                      <ol>{x.rows.map((r) => <li key={r.n} className={r.state}><span className="num">{r.n}. {dmy(r.due)}</span><b className="num">{money(r.amount)}</b><em>{r.state === 'paid' ? "To'langan" : r.state === 'late' ? 'Kechikkan' : r.state === 'part' ? 'Qisman' : 'Kutilmoqda'}</em></li>)}</ol>
                    </details>
                  </div>
                )
              })}
              {sel.balance > 0 && (
                <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label className="lb">{cust ? "Qancha to'ladi?" : "Qancha to'laymiz?"}<input className="fld num" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} style={{ fontSize: 20, fontWeight: 700, minHeight: 52 }} /></label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {quick.map((v, i) => <button key={v} className={'chip num' + (parseMoney(amt) === v ? ' on' : '')} onClick={() => setAmt(money(v))}>{i === 0 ? 'Hammasi' : money(v)}</button>)}
                  </div>
                  <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <button className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>Naqd</button>
                    <button className={method === 'card' ? 'on' : ''} onClick={() => setMethod('card')}>Karta</button>
                  </div>
                  <button className="btn ok big" onClick={pay}>{cust ? 'Qarzni qabul qilish' : "To'lov qilish"}</button>
                  <div className="muted num" style={{ fontSize: 14 }}>Qoladi: <b style={{ color: 'var(--ink)' }}>{money(Math.max(0, sel.balance - parseMoney(amt)))} so'm</b></div>
                </div>
              )}
              {sel.phone && <a className="btn sec" href={'tel:' + sel.phone}><Icon name="phone" size={18} />Qo'ng'iroq qilish</a>}
              <div>
                <b style={{ display: 'block', marginBottom: 6 }}>Tarix</b>
                {!hist.length && <div className="muted" style={{ fontSize: 14 }}>Hali harakat yo'q</div>}
                {hist.map((h, i) => (
                  <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #EEF1F7', flexWrap: 'nowrap' }}>
                    <div><div style={{ fontWeight: 600, fontSize: 14 }}>{h.text}</div><div className="muted num" style={{ fontSize: 13 }}>{dateOf(h.at)}</div></div>
                    <b className="num" style={{ color: h.amount > 0 ? 'var(--red)' : 'var(--teal-d)' }}>{h.amount > 0 ? '+' : '−'}{money(Math.abs(h.amount))}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  )
}

import { Fragment, useEffect, useMemo, useState } from 'react'
import { api, errText } from '../lib/api'
import type { CartLine, Contact, PayMethod, Sale } from '../lib/types'
import { formatPhone, money, parseMoney, parseNum, qty, unitLabel } from '../lib/format'
import { useKind, describe } from '../lib/kind'
import { useShop } from '../session'
import { useToast } from './Toast'
import { Icon } from './Icon'
import { printSale } from './Receipt'
import { Picker } from './Picker'
import { isDesktop } from '../lib/scanner'
import { v2On } from '../lib/plan'
import { CUSTOMERS, level, type Customer } from '../v2/demo'

export function Checkout({ lines, setLines, onSold }: { lines: CartLine[]; setLines: (l: CartLine[]) => void; onSold: () => void }) {
  const { shop, user } = useShop()
  const kind = useKind()
  const toast = useToast()
  const [method, setMethod] = useState<PayMethod | 'inst' | 'mix'>('cash')
  const v2 = v2On(shop)
  // 2-versiya: chegirma, bonus kartasi, aralash to'lov
  const [offs, setOffs] = useState<Record<number, { pct?: number; sum?: number }>>({})
  const [openOff, setOpenOff] = useState<number | null>(null)
  const [chq, setChq] = useState<{ pct?: number; sum?: number }>({})
  const [openChq, setOpenChq] = useState(false)
  const [bq, setBq] = useState('')
  const [bcust, setBcust] = useState<Customer | null>(null)
  const [useBonus, setUseBonus] = useState(false)
  const [mix, setMix] = useState({ cash: '', card: '', debt: '' })
  // Muddatli to'lov: boshlang'ich to'lov, necha oy, birinchi to'lov sanasi
  const [downTxt, setDownTxt] = useState('')
  const [downM, setDownM] = useState<'cash' | 'card'>('cash')
  const [months, setMonths] = useState(6)
  const [first, setFirst] = useState(() => addMonths(new Date(), 1))
  const [custPhone, setCustPhone] = useState('')
  const [given, setGiven] = useState<number | null>(null)
  const [givenTxt, setGivenTxt] = useState('')
  const [customers, setCustomers] = useState<Contact[]>([])
  const [cust, setCust] = useState('')
  const [newCust, setNewCust] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ sale: Sale; change: number; plan?: { down: number; months: number; monthly: number; first: string }; earn?: { name: string; amount: number; bal: number }; saved?: number; mix?: { cash: number; card: number; debt: number } } | null>(null)
  // Sotuvdan keyin chek o'zi chiqishi odatda o'chiq: Sozlamalar → Uskunalar da yoqiladi
  const autoPrint = localStorage.getItem('ombor-print-after-sale') === '1'
  // Yangi tovar qo'shilishi bilan muvaffaqiyat oynasi yopiladi
  useEffect(() => { if (lines.length) setDone(null) }, [lines.length])
  const sub = useMemo(() => lines.reduce((a, l) => a + Math.round(l.qty * l.price), 0), [lines])
  const lineOff = (i: number) => { const l = lines[i]; const o = offs[i]; if (!l || !o) return 0; const lt = Math.round(l.qty * l.price); return o.pct ? Math.round(lt * o.pct / 100 / 100) * 100 : Math.min(o.sum ?? 0, lt) }
  const offL = lines.reduce((a, _, i) => a + lineOff(i), 0)
  const afterL = sub - offL
  const offC = chq.pct ? Math.round(afterL * chq.pct / 100 / 100) * 100 : Math.min(chq.sum ?? 0, afterL)
  // Bonus bilan chekning ko'pi bilan 30% i to'lanadi
  const bonusUse = bcust && useBonus ? Math.min(bcust.bonus, Math.floor((afterL - offC) * 0.3 / 100) * 100) : 0
  const total = afterL - offC - bonusUse
  const lvl = bcust ? level(bcust) : null
  useEffect(() => { window.dispatchEvent(new CustomEvent('ombor-cart-total', { detail: total })) }, [total])
  const earn = bcust && lvl ? Math.round(total * lvl.pct / 100 / 100) * 100 : 0
  const mixN = { cash: parseMoney(mix.cash), card: parseMoney(mix.card), debt: parseMoney(mix.debt) }
  const mixSum = mixN.cash + mixN.card + mixN.debt
  const bMatches = bq.replace(/\D/g, '').length >= 2 || bq.trim().length >= 2 ? CUSTOMERS.filter((c) => c.phone.includes(bq.replace(/\D/g, '') || '§') || c.name.toLowerCase().includes(bq.trim().toLowerCase())).slice(0, 4) : []

  useEffect(() => { if (lines.length === 0) { setOffs({}); setChq({}); setOpenOff(null); setOpenChq(false) } }, [lines.length])
  useEffect(() => { if (method === 'debt' || method === 'inst' || (method === 'mix' && mixN.debt > 0)) api.contacts(shop.id, 'customer').then(setCustomers).catch(() => {}) }, [method, shop.id, mixN.debt > 0])
  const down = Math.min(parseMoney(downTxt), total)
  const rest = Math.max(0, total - down)
  const monthly = months > 0 ? Math.ceil(rest / months / 1000) * 1000 : 0
  useEffect(() => { setGiven(null); setGivenTxt('') }, [total])

  const opts = useMemo(() => {
    const s = [Math.ceil(total / 10000) * 10000, Math.ceil(total / 50000) * 50000, Math.ceil(total / 100000) * 100000, Math.ceil(total / 500000) * 500000, Math.ceil(total / 1000000) * 1000000]
    return [...new Set(s)].filter((x) => x > total).slice(0, 4)
  }, [total])
  // Mijoz bergan pulni kassir kiritmasa, aniq summa to'langan hisoblanadi (taxmin qilinmaydi)
  const g = given ?? (givenTxt ? parseMoney(givenTxt) : total)
  const picked = given != null || !!givenTxt

  const setQty = (i: number, q: number) => {
    const next = [...lines]
    if (q <= 0) next.splice(i, 1); else next[i] = { ...next[i], qty: Math.round(q * 1000) / 1000 }
    setLines(next)
  }

  async function pay() {
    if (!lines.length || busy) return
    setBusy(true)
    try {
      let contactId: string | null = null
      if (method === 'debt' || method === 'inst' || (method === 'mix' && mixN.debt > 0)) {
        if (newCust.trim()) contactId = (await api.saveContact(shop.id, { kind: 'customer', name: newCust.trim(), phone: custPhone.replace(/\D/g, '').length >= 9 ? custPhone : null })).id
        else contactId = cust || null
        if (!contactId) throw new Error(method === 'inst' ? 'Kim muddatli olayotganini tanlang' : 'Kim qarzga olayotganini tanlang')
      }
      const giv = method === 'cash' && picked ? Math.max(g, total) : null
      let plan: { down: number; months: number; monthly: number; first: string } | undefined
      let r: { number: number; total: number }
      if (method === 'inst') {
        if (down >= total) throw new Error("Boshlang'ich to'lov jami summadan kam bo'lishi kerak")
        const x = await api.sellInstallment(shop.id, lines, contactId!, down, downM, months, first)
        r = x; plan = { down, months, monthly: x.monthly, first }
      } else {
        // Chegirma va bonus narxlarga taqsimlanadi (sotuv narxi shunday saqlanadi)
        const k = afterL > 0 ? total / afterL : 1
        const sold = v2 ? lines.map((l, i) => { const lt = l.qty * l.price; const off = lineOff(i); return { ...l, price: lt > 0 ? Math.round(((lt - off) * k / l.qty) * 100) / 100 : l.price } }) : lines
        // TODO(v2): aralash to'lov uchun backendda bir nechta to'lov yoziladi
        r = await api.sell(shop.id, sold, method === 'mix' ? (mixN.debt > 0 ? 'debt' : 'cash') : method, contactId, giv)
      }
      const sale: Sale = {
        id: '', number: r.number, pay_method: method === 'inst' ? 'debt' : method === 'mix' ? 'cash' : method, total: r.total, given: giv, created_at: new Date().toISOString(),
        contact_name: method === 'debt' || method === 'inst' || (method === 'mix' && mixN.debt > 0) ? (newCust.trim() || customers.find((c) => c.id === contactId)?.name || null) : null, seller_name: user.name || null,
        items: lines.map((l) => ({ name: l.product.name + (l.product.size ? ' ' + l.product.size : ''), unit: l.product.unit, qty: l.qty, price: l.price, total: Math.round(l.qty * l.price) })),
      }
      setDone({ sale, change: giv && giv > total ? giv - total : 0, plan, earn: bcust && earn > 0 ? { name: bcust.name, amount: earn, bal: bcust.bonus - bonusUse + earn } : undefined, saved: offL + offC, mix: method === 'mix' ? mixN : undefined })
      setBcust(null); setBq(''); setUseBonus(false); setMix({ cash: '', card: '', debt: '' })
      setLines([]); setNewCust(''); setCust(''); setCustPhone(''); setDownTxt(''); setMethod('cash')
      if (autoPrint) printSale(sale, shop)
      onSold(); window.dispatchEvent(new Event('ombor-sold'))
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'F8') { e.preventDefault(); pay() } else if (e.key === 'Escape' && done) setDone(null) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  })

  type PM = PayMethod | 'inst' | 'mix'
  const PAY: [PM, string, string][] = [['cash', 'Naqd', 'cash'], ['card', 'Karta', 'card'], ['debt', 'Qarzga', 'book'], ...(kind.installment ? [['inst', 'Muddatli', 'calendar'] as [PM, string, string]] : []), ...(v2 ? [['mix', 'Aralash', 'split'] as [PM, string, string]] : [])]

  if (done && !lines.length) return (
    <aside className="card pad col-side sticky checkout done" id="savat" aria-live="polite">
      <div className="done-ic"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></div>
      <div style={{ textAlign: 'center' }}><h2 style={{ fontSize: 24 }}>Sotildi</h2><div className="muted num">Chek #{done.sale.number} · {money(done.sale.total)} so'm · {done.plan ? 'muddatli' : done.mix ? 'aralash' : done.sale.pay_method === 'cash' ? 'naqd' : done.sale.pay_method === 'card' ? 'karta' : 'qarzga'}</div></div>
      {done.change > 0
        ? <div className="done-change"><small>Mijozga qaytaring</small><b className="num">{money(done.change)} <span>so'm</span></b><small className="num">berdi {money(done.sale.given ?? 0)}</small></div>
        : done.sale.pay_method !== 'debt' && <div className="done-change"><small>To'landi</small><b className="num">{money(done.sale.total)} <span>so'm</span></b></div>}
      {done.plan ? (
        <div className="plan-done">
          <div className="pd-h"><Icon name="calendar" size={20} /><b>{done.sale.contact_name}: muddatli to'lov</b></div>
          <div className="pd-r num"><span>Boshlang'ich to'lov</span><b>{money(done.plan.down)}</b></div>
          <div className="pd-r num"><span>Oyiga</span><b>{money(done.plan.monthly)} × {done.plan.months} oy</b></div>
          <div className="pd-r num"><span>Birinchi to'lov</span><b>{dmy(done.plan.first)}</b></div>
        </div>
      ) : done.sale.pay_method === 'debt' && <div className="banner err">{done.sale.contact_name} qarziga yozildi</div>}
      {done.mix && <div className="plan-done">
        <div className="pd-h"><Icon name="split" size={20} /><b>Aralash to'lov</b></div>
        {done.mix.cash > 0 && <div className="pd-r num"><span>Naqd</span><b>{money(done.mix.cash)}</b></div>}
        {done.mix.card > 0 && <div className="pd-r num"><span>Karta</span><b>{money(done.mix.card)}</b></div>}
        {done.mix.debt > 0 && <div className="pd-r num"><span>Qarzga</span><b style={{ color: 'var(--red)' }}>{money(done.mix.debt)}</b></div>}
      </div>}
      {(done.earn || (done.saved ?? 0) > 0) && <div className="earn">
        {(done.saved ?? 0) > 0 && <span className="num"><Icon name="tag" size={16} />Chegirma {money(done.saved!)} so'm</span>}
        {done.earn && <span className="num"><Icon name="star" size={16} /><b>+{money(done.earn.amount)} bonus</b> {done.earn.name.split(' ')[0]}ga yozildi · jami {money(done.earn.bal)}</span>}
      </div>}
      {!autoPrint && <button className="btn sec big wide" onClick={() => printSale(done.sale, shop)}><Icon name="printer" />Chek chiqarish</button>}
      <button className="btn big wide" autoFocus={isDesktop()} onClick={() => setDone(null)}>Keyingi xaridor</button>
      <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>Yoki shunchaki keyingi tovarni skanerlang</div>
    </aside>
  )

  return (
    <aside className="card pad col-side sticky checkout" id="savat">
      <div className="head"><h2>Savat{lines.length ? <span className="muted" style={{ fontWeight: 500 }}> · {lines.length}</span> : ''}</h2>{lines.length > 0 && <button className="btn ghost sp" style={{ minHeight: 36, color: 'var(--red)' }} onClick={() => confirm("Savat tozalansinmi?") && setLines([])}>Tozalash</button>}</div>
      <div className="cart-lines">
      {!lines.length && <ol className="steps">
        <li><b>Tovarni tanlang</b><span>Chapdagi tovarni bosing yoki shtrix-kodni skanerlang</span></li>
        <li><b>To'lov turini tanlang</b><span>Naqd, karta yoki qarzga</span></li>
        <li><b>Sotish tugmasini bosing</b><span>Qoldiq kamayadi, qaytim hisoblanadi. Chek kerak bo'lsa, keyin chiqarasiz</span></li>
      </ol>}
      {lines.map((l, i) => (
        <Fragment key={l.product.id + i}><div className={'line' + (i === lines.length - 1 ? ' just' : '')}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="nm">{l.product.name}</div>
            <div className="muted num" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{describe(kind, l.product) ? describe(kind, l.product) + ' · ' : ''}{money(l.price)}{l.product.unit !== 'dona' ? ' / ' + unitLabel(l.product.unit) : ''}</div>
            {lineOff(i) > 0 && <div className="ln-off num"><Icon name="tag" size={12} />−{offs[i]?.pct ? offs[i].pct + '%' : money(lineOff(i))} chegirma</div>}
            {l.qty > l.product.stock
              ? <div className="num" style={{ fontSize: 12, color: 'var(--red)', fontWeight: 700 }}>⚠ omborda {qty(Math.max(0, l.product.stock), l.product.unit)} bor</div>
              : <div className="num" style={{ fontSize: 12, color: 'var(--teal-d)' }}>qoladi {qty(l.product.stock - l.qty, l.product.unit)}</div>}
          </div>
          {l.product.is_weighed
            ? <span className="num" style={{ fontWeight: 700 }}>{qty(l.qty, 'kg')}</span>
            : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button className="qb" aria-label="Kamaytirish" onClick={() => setQty(i, l.qty - 1)}><Icon name="minus" size={16} /></button>
                <input className="num" aria-label="Soni" value={qty(l.qty)} onChange={(e) => setQty(i, parseNum(e.target.value))} style={{ width: 44, textAlign: 'center', border: 0, fontWeight: 700, fontSize: 16, background: 'transparent' }} />
                <button className="qb" aria-label="Ko'paytirish" onClick={() => setQty(i, l.qty + 1)}><Icon name="plus" size={16} /></button>
              </span>}
          <div className="num" style={{ minWidth: 84, textAlign: 'right', fontWeight: 700 }}>
            {lineOff(i) > 0 && <s className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 500 }}>{money(l.qty * l.price)}</s>}
            {money(l.qty * l.price - lineOff(i))}
          </div>
          {v2 && <button className={'qb off-btn' + (lineOff(i) > 0 || openOff === i ? ' on' : '')} aria-label="Chegirma" aria-expanded={openOff === i} onClick={() => { setOpenOff(openOff === i ? null : i); setOpenChq(false) }}><Icon name="tag" size={16} /></button>}
          <button className="qb" style={{ border: 0 }} aria-label="Olib tashlash" onClick={() => setQty(i, 0)}><Icon name="x" size={16} /></button>
        </div>
        {v2 && openOff === i && <OffRow value={offs[i] ?? {}} base={Math.round(l.qty * l.price)} onChange={(v) => setOffs({ ...offs, [i]: v })} onClose={() => setOpenOff(null)} title="Shu tovarga chegirma" />}
        </Fragment>
      ))}
      </div>
      {v2 && lines.length > 0 && <div className="v2x">
        {bcust ? (
          <div className="bcard">
            <span className={'bc-lv ' + lvl!.id}><Icon name="star" size={16} /></span>
            <div className="bc-t"><b>{bcust.name}</b><small className="num">{lvl!.name} · {money(bcust.bonus)} so'm bonus{useBonus ? ` · ${money(bonusUse)} ishlatiladi` : ''}</small></div>
            {bcust.bonus > 0 && <label className="sw bc-sw" title="Bonusdan to'lash" aria-label="Bonusdan to'lash"><input type="checkbox" checked={useBonus} onChange={(e) => setUseBonus(e.target.checked)} /><i /></label>}
            <button className="qb" style={{ border: 0 }} aria-label="Mijozni olib tashlash" onClick={() => { setBcust(null); setUseBonus(false) }}><Icon name="x" size={16} /></button>
          </div>
        ) : (
          <div className="bsearch">
            <span className="ifld"><Icon name="star" size={18} /><input className="fld" placeholder="Mijoz telefoni yoki ismi (bonus)" value={bq} onChange={(e) => setBq(e.target.value)} aria-label="Bonus kartasi uchun mijoz" /></span>
            {bMatches.length > 0 && <div className="bs-list">{bMatches.map((c) => (
              <button key={c.id} onClick={() => { setBcust(c); setBq('') }}><b>{c.name}</b><small className="num">{formatPhone(c.phone)} · {money(c.bonus)} bonus</small></button>
            ))}</div>}
          </div>
        )}
        <button className={'x-row' + (offC > 0 ? ' on' : '')} onClick={() => { setOpenChq(!openChq); setOpenOff(null) }} aria-expanded={openChq}>
          <Icon name="tag" size={18} /><span>Chekka chegirma</span>
          <b className="num">{offC > 0 ? (chq.pct ? chq.pct + '% · ' : '') + '−' + money(offC) : "Qo'shish"}</b>
        </button>
        {openChq && <OffRow value={chq} base={afterL} onChange={setChq} onClose={() => setOpenChq(false)} title="Butun chekka chegirma" />}
      </div>}
      {v2 && (offL + offC + bonusUse) > 0 && <div className="sum-break num">
        <span><em>Tovarlar</em><b>{money(sub)}</b></span>
        {offL + offC > 0 && <span className="g"><em>Chegirma</em><b>−{money(offL + offC)}</b></span>}
        {bonusUse > 0 && <span className="g"><em>Bonusdan</em><b>−{money(bonusUse)}</b></span>}
      </div>}
      <div className="total"><span style={{ fontWeight: 600 }}>Jami</span><b className="num" key={total}>{money(total)} <small className="muted" style={{ fontSize: 16 }}>so'm</small></b></div>
      {v2 && bcust && earn > 0 && <div className="earn-hint num"><Icon name="star" size={14} />Bu xariddan {bcust.name.split(' ')[0]}ga <b>+{money(earn)}</b> bonus yoziladi</div>}
      {lines.length > 0 && <div className="paym" role="radiogroup" aria-label="To'lov turi" style={{ gridTemplateColumns: `repeat(${PAY.length}, 1fr)` }}>
        {PAY.map(([m, l, ic]) => (
          <button key={m} role="radio" aria-checked={method === m} className={method === m ? 'on ' + m : ''} onClick={() => setMethod(m)}><Icon name={ic} size={22} />{l}</button>
        ))}
      </div>}
      {method === 'cash' && total > 0 && lines.length > 0 && (
        <div className="card cash-box" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink2)' }}>Mijoz bergan pul <span className="muted" style={{ fontWeight: 500 }}>(qaytim uchun, shart emas)</span></div>
          <div className="seg" style={{ gridTemplateColumns: `repeat(${Math.max(1, opts.length)},1fr)` }}>
            {opts.map((v) => (
              <button key={v} className={'num ' + (given === v ? 'on' : '')} style={{ minHeight: 42, fontSize: 14 }} onClick={() => { setGiven(given === v ? null : v); setGivenTxt('') }}>
                {v >= 1000000 ? String(v / 1000000).replace('.', ',') + ' mln' : money(v / 1000) + ' ming'}
              </button>
            ))}
          </div>
          <input className="fld num" placeholder="Boshqa summa" value={givenTxt} onChange={(e) => { setGivenTxt(e.target.value); setGiven(null) }} inputMode="numeric" />
          {picked && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px dashed var(--line2)', paddingTop: 8 }}>
            <span style={{ fontWeight: 600 }}>Qaytim</span>
            <span className="num" style={{ fontSize: 24, fontWeight: 800, color: g < total ? 'var(--red)' : 'var(--teal-d)' }}>{g < total ? 'Yetmaydi' : money(g - total) + " so'm"}</span>
          </div>}
        </div>
      )}
      {method === 'debt' && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--red)' }}>
          <label className="lb" style={{ color: 'var(--red)' }}>Kim qarzga oladi?
            <Picker value={cust} onChange={(v) => { setCust(v); setNewCust('') }} title="Mijozni tanlang" empty="Hali mijoz yo'q. Pastga yangi mijoz ismini yozing"
              options={customers.map((c) => ({ value: c.id, label: c.name, hint: [c.phone ? formatPhone(c.phone) : '', c.balance > 0 ? `qarzi ${money(c.balance)}` : ''].filter(Boolean).join(' · ') || undefined, tone: c.balance > 0 ? 'red' as const : undefined }))} />
          </label>
          <input className="fld" placeholder="yoki yangi mijoz ismi" value={newCust} onChange={(e) => { setNewCust(e.target.value); setCust('') }} />
        </div>
      )}
      {method === 'inst' && lines.length > 0 && (
        <div className="card inst-box">
          <label className="lb">Kim oladi?
            <Picker value={cust} onChange={(v) => { setCust(v); setNewCust('') }} title="Mijozni tanlang" empty="Hali mijoz yo'q. Pastga yangi mijoz ismini yozing"
              options={customers.map((c) => ({ value: c.id, label: c.name, hint: [c.phone ? formatPhone(c.phone) : '', c.balance > 0 ? `qarzi ${money(c.balance)}` : ''].filter(Boolean).join(' · ') || undefined, tone: c.balance > 0 ? 'red' as const : undefined }))} />
          </label>
          {!cust && <div className="grid2" style={{ gap: 8 }}>
            <input className="fld" placeholder="yoki yangi mijoz ismi" value={newCust} onChange={(e) => setNewCust(e.target.value)} aria-label="Yangi mijoz ismi" />
            <input className="fld num" type="tel" placeholder="Telefon raqami" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} aria-label="Mijoz telefoni" />
          </div>}
          <label className="lb">Boshlang'ich to'lov
            <span style={{ display: 'flex', gap: 6 }}>
              <input className="fld num" inputMode="numeric" placeholder="0" value={downTxt} onChange={(e) => setDownTxt(e.target.value)} style={{ flex: 1 }} />
              <span className="seg" style={{ gridTemplateColumns: '1fr 1fr', width: 150 }}>{(['cash', 'card'] as const).map((m) => <button key={m} className={downM === m ? 'on' : ''} onClick={() => setDownM(m)}>{m === 'cash' ? 'Naqd' : 'Karta'}</button>)}</span>
            </span>
          </label>
          <div className="seg num" style={{ gridTemplateColumns: 'repeat(4,1fr)' }} aria-label="Boshlang'ich to'lov foizi">
            {[0, 20, 30, 50].map((pc) => <button key={pc} className={down === Math.round(total * pc / 100 / 1000) * 1000 && (pc > 0 || !downTxt) ? 'on' : ''} onClick={() => setDownTxt(pc ? money(Math.round(total * pc / 100 / 1000) * 1000) : '')}>{pc ? pc + '%' : "Yo'q"}</button>)}
          </div>
          <div className="lb">Necha oyga?
            <div className="seg num" style={{ gridTemplateColumns: 'repeat(6,1fr)' }}>
              {[3, 4, 6, 9, 12, 24].map((m) => <button key={m} className={months === m ? 'on' : ''} onClick={() => setMonths(m)}>{m}</button>)}
            </div>
          </div>
          <label className="lb">Birinchi to'lov kuni<input className="fld" type="date" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
          <div className="inst-sum num">
            <div><span>Qoladi</span><b>{money(rest)} so'm</b></div>
            <div className="big"><span>Oyiga</span><b>{money(monthly)} so'm</b><small>{months} oy davomida, har oyning {Number(first.slice(8, 10))}-sanasida</small></div>
          </div>
        </div>
      )}
      {method === 'mix' && lines.length > 0 && (
        <div className="card mix-box">
          <div className="mix-bar" aria-hidden><i className="c" style={{ width: Math.min(100, mixN.cash / Math.max(1, total) * 100) + '%' }} /><i className="k" style={{ width: Math.min(100, mixN.card / Math.max(1, total) * 100) + '%' }} /><i className="d" style={{ width: Math.min(100, mixN.debt / Math.max(1, total) * 100) + '%' }} /></div>
          {([['cash', 'Naqd', 'cash'], ['card', 'Karta', 'card'], ['debt', 'Qarzga', 'book']] as const).map(([k, l, ic]) => (
            <div className={'mix-r ' + k} key={k}>
              <span className="mx-l"><Icon name={ic} size={18} />{l}</span>
              <input className="fld num" inputMode="numeric" placeholder="0" value={mix[k]} onChange={(e) => setMix({ ...mix, [k]: e.target.value })} aria-label={l + ' summasi'} />
              <button className="btn soft" disabled={total - mixSum + mixN[k] <= 0} onClick={() => setMix({ ...mix, [k]: money(Math.max(0, total - mixSum + mixN[k])) })}>Qolgani</button>
            </div>
          ))}
          <div className={'mix-left num' + (mixSum === total ? ' ok' : mixSum > total ? ' bad' : '')}>
            {mixSum === total ? <><Icon name="check" size={18} />To'liq taqsimlandi</> : mixSum > total ? <>Ortiqcha {money(mixSum - total)} so'm</> : <>Yana taqsimlash kerak: <b>{money(total - mixSum)} so'm</b></>}
          </div>
          {mixN.debt > 0 && <label className="lb" style={{ color: 'var(--red)' }}>Qarz kimga yoziladi?
            <Picker value={cust} onChange={(v) => { setCust(v); setNewCust('') }} title="Mijozni tanlang" options={customers.map((c) => ({ value: c.id, label: c.name, hint: c.phone ? formatPhone(c.phone) : undefined }))} />
          </label>}
        </div>
      )}
      <button className="btn ok big wide" disabled={!lines.length || busy || (method === 'cash' && g < total) || (method === 'inst' && down >= total) || (method === 'mix' && mixSum !== total)} onClick={pay} style={{ justifyContent: 'space-between', padding: '0 20px' }}>
        <span>{busy ? 'Saqlanmoqda…' : lines.length ? `${method === 'inst' ? 'Muddatli sotish' : 'Sotish'} · ${money(total)} so'm` : 'Sotish'}</span><kbd>F8</kbd>
      </button>

    </aside>
  )
}

function addMonths(d: Date, n: number) { const x = new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), 28)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
function dmy(s: string) { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}` }

// Chegirma tanlash qatori: foiz yoki summa
function OffRow({ value, base, onChange, onClose, title }: { value: { pct?: number; sum?: number }; base: number; onChange: (v: { pct?: number; sum?: number }) => void; onClose: () => void; title: string }) {
  const [txt, setTxt] = useState(value.sum ? money(value.sum) : '')
  return (
    <div className="off-row">
      <div className="or-h"><b>{title}</b><button className="btn ghost" style={{ minHeight: 30, padding: '0 8px' }} onClick={onClose}>Tayyor</button></div>
      <div className="or-chips">
        {[5, 10, 15, 20].map((p) => <button key={p} className={'chip num' + (value.pct === p ? ' on' : '')} onClick={() => { onChange(value.pct === p ? {} : { pct: p }); setTxt('') }}>{p}%</button>)}
        <input className="fld num" inputMode="numeric" placeholder="yoki summa" value={txt} aria-label="Chegirma summasi" onChange={(e) => { setTxt(e.target.value); const n = parseMoney(e.target.value); onChange(n ? { sum: Math.min(n, base) } : {}) }} />
      </div>
      {(value.pct || value.sum) ? <button className="or-clear" onClick={() => { onChange({}); setTxt('') }}>Chegirmani olib tashlash</button> : null}
    </div>
  )
}

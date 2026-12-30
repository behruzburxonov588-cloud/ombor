import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { api, errText, lost } from '../lib/api'
import { keepSale } from '../lib/offline'
import type { CartLine, Contact, CustomerStat, Off, PayMethod, Sale } from '../lib/types'
import { formatPhone, matchPerson, money, parseMoney, parseNum, qty, unitLabel } from '../lib/format'
import { useKind, describe } from '../lib/kind'
import { useShop } from '../session'
import { useToast } from './Toast'
import { Icon } from './Icon'
import { ask } from './Ask'
import { printSale } from './Receipt'
import { Thumb } from './Thumb'
import { Picker } from './Picker'
import { isDesktop } from '../lib/scanner'
import { v2On } from '../lib/plan'
import { bonusCfg, bonusPct, level } from '../lib/bonus'
import { inLines, lineSum, offSum, r3, spread, useHeld, type Held } from '../lib/cart'
import { PAY_NAME, paysOf } from '../lib/pay'
import type { ReceiptPlan } from './Receipt'
import { autoPrint as isAuto } from '../lib/printer'
import { addDays, DueField } from './DueField'
import { DatePick } from './DateField'

export function Checkout({ lines, setLines, stocks, onFail, onSold }: { stocks: Map<string, number>; onFail: () => void; lines: CartLine[]; setLines: (l: CartLine[] | ((c: CartLine[]) => CartLine[])) => void; onSold: () => void }) {
  const { shop, user } = useShop()
  const kind = useKind()
  const toast = useToast()
  const [method, setMethod] = useState<PayMethod | 'inst' | 'mix'>('cash')
  const v2 = v2On(shop)
  // 2-versiya: chegirma, mijozni tanlash, aralash to'lov
  const [openOff, setOpenOff] = useState<number | null>(null)
  const [chq, setChq] = useState<Off>({})
  const [openChq, setOpenChq] = useState(false)
  const [bq, setBq] = useState('')
  const [bcust, setBcust] = useState<CustomerStat | null>(null)
  const [people, setPeople] = useState<CustomerStat[]>([])
  const [bonTxt, setBonTxt] = useState('')
  const [mix, setMix] = useState({ cash: '', card: '', debt: '' })
  // Muddatli to'lov: boshlang'ich to'lov, necha oy, birinchi to'lov sanasi
  const [downTxt, setDownTxt] = useState('')
  const [downM, setDownM] = useState<'cash' | 'card'>('cash')
  const [months, setMonths] = useState(6)
  const [first, setFirst] = useState(() => addMonths(new Date(), 1))
  const [custPhone, setCustPhone] = useState('')
  // Qarzga sotish: hozir to'langan qismi, qaytarish kuni, izoh
  const [due, setDue] = useState<string | null>(() => addDays(30))
  const [note, setNote] = useState('')
  // Bitta savat = bitta raqam: javob kelmay qayta bosilsa ham ikkinchi chek ochilmaydi
  const tryId = useRef({ key: '', id: '' })
  const lock = useRef(false)
  const [given, setGiven] = useState<number | null>(null)
  const [givenTxt, setGivenTxt] = useState('')
  const [customers, setCustomers] = useState<Contact[]>([])
  const [cust, setCust] = useState('')
  const [newCust, setNewCust] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ sale: Sale; change: number; plan?: ReceiptPlan; off?: boolean } | null>(null)
  // Sotuvdan keyin chek o'zi chiqishi odatda o'chiq: Sozlamalar → Uskunalar da yoqiladi
  const autoPrint = isAuto()
  // Yangi tovar qo'shilishi bilan muvaffaqiyat oynasi yopiladi
  useEffect(() => { if (lines.length) setDone(null) }, [lines.length])
  const sub = useMemo(() => lines.reduce((a, l) => a + lineSum(l), 0), [lines])
  // Ulgurji narx: tovar kartasida yozilgan bo'lsa, butun savat uchun yoqiladi
  const wsL = lines.filter((l) => (l.product.wholesale_price ?? 0) > 0 && l.product.wholesale_price !== l.product.sell_price), canWs = wsL.length > 0, ws = canWs && wsL.every((l) => l.price === l.product.wholesale_price)
  const lineOff = (i: number) => (v2 ? offSum(lines[i].off, lineSum(lines[i])) : 0)
  const setOff = (i: number, off: Off) => setLines(lines.map((l, k) => (k === i ? { ...l, off } : l)))
  const offL = lines.reduce((a, _, i) => a + lineOff(i), 0)
  const afterL = sub - offL
  const offC = v2 ? offSum(chq, afterL) : 0
  // Bonus: mijozda bor va chekdan oshmaydi; muddatli to'lovda ishlatilmaydi
  const bon = bonusCfg(shop)
  const bonMax = v2 && bon.on && bcust && method !== 'inst' ? Math.min(Math.floor(bcust.bonus), afterL - offC) : 0
  const bonus = Math.min(parseMoney(bonTxt), bonMax)
  const total = afterL - offC - bonus
  const lvl = bcust ? level(bcust) : null
  useEffect(() => { window.dispatchEvent(new CustomEvent('ombor-cart-total', { detail: total })) }, [total])
  const mixN = { cash: parseMoney(mix.cash), card: parseMoney(mix.card), debt: parseMoney(mix.debt) }
  const mixSum = mixN.cash + mixN.card + mixN.debt
  const searching = bq.trim().length >= 2
  const bMatches = searching ? people.filter((c) => matchPerson(c, bq)).slice(0, 4) : []
  // Savatdagi mijoz va "kim qarzga oladi" bir xil odam bo'lib turadi
  const pickCust = (v: string) => { setCust(v); setNewCust(''); setBonTxt(''); setBcust(people.find((c) => c.id === v) ?? null) }
  const typeCust = (v: string) => { setNewCust(v); setCust(''); setBonTxt(''); setBcust(null) }
  const hasLines = lines.length > 0
  useEffect(() => { if (v2 && hasLines) api.v2Customers(shop.id).then(setPeople).catch(() => setPeople([])) }, [v2, hasLines, shop.id])

  useEffect(() => { if (lines.length === 0) { setChq({}); setBonTxt(''); setOpenOff(null); setOpenChq(false); setBcust(null); setBq(''); setCust('') } }, [lines.length])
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

  // Skaner ishlaganda yozilayotgan pul maydoniga kod tushib qolmasin
  useEffect(() => { const f = () => { setGiven(null); setGivenTxt('') }; window.addEventListener('ombor-scan', f); return () => window.removeEventListener('ombor-scan', f) }, [])

  // Savatni chetga qo'yish va qaytarish: navbatdagi mijoz kutib qolmaydi
  const [held, setHeld, heldNow] = useHeld(shop.id)
  const heldSum = (h: Held) => { const s = h.lines.reduce((a, l) => a + lineSum(l) - (v2 ? offSum(l.off, lineSum(l)) : 0), 0); return s - (v2 ? offSum(h.chq, s) : 0) }
  const pack = (): Held => ({ id: crypto.randomUUID(), at: Date.now(), lines, chq, cust: bcust, sale: tryId.current })
  function clean() {
    setChq({}); setBonTxt(''); setOpenOff(null); setOpenChq(false); setBcust(null); setBq(''); setCust(''); setNewCust(''); setCustPhone('')
    setMix({ cash: '', card: '', debt: '' }); setDownTxt(''); setNote(''); setDue(addDays(30)); setMethod('cash'); setGiven(null); setGivenTxt('')
    tryId.current = { key: '', id: '' }; setDone(null)
  }
  function hold() {
    if (!lines.length || busy) return
    const h = pack(); setHeld((l) => [...l, h]); clean(); setLines([])
    toast("Savat kutib turibdi. Keyingi mijozga sotavering")
  }
  function recall(id: string) {
    if (busy) return
    const h = heldNow().find((x) => x.id === id); if (!h) return
    const mine = lines.length ? pack() : null
    setHeld((l) => { const rest = l.filter((x) => x.id !== id); return mine ? [...rest, mine] : rest })
    clean(); setLines(h.lines); setChq(h.chq ?? {}); setBcust(h.cust); setCust(h.cust?.id ?? ''); tryId.current = h.sale ?? { key: '', id: '' }
  }
  const waiting = held.length > 0 && <div className="held" aria-label="Kutib turgan savatlar"><small>Kutib turibdi</small>{held.map((h) => (
    <button key={h.id} onClick={() => recall(h.id)} title={h.lines.map((l) => l.product.name).join(', ')}><Icon name="clock" size={16} /><span><b className="num">{money(heldSum(h))} so'm</b><small className="num">{h.cust ? h.cust.name : h.lines[0].product.name}{h.lines.length > 1 ? ` +${h.lines.length - 1}` : ''} · {hhmm(h.at)}</small></span></button>))}</div>

  // Ombordagidan ko'p sotilmaydi
  const stockOf = (l: CartLine) => stocks.get(l.product.id) ?? l.product.stock
  const maxOf = (i: number) => Math.max(0, r3(stockOf(lines[i]) - inLines(lines, lines[i].product.id) + lines[i].qty))
  const noMore = (i: number) => toast(`${lines[i].product.name}: faqat ${qty(stockOf(lines[i]), lines[i].product.unit)} bor`, 'err')
  const short = lines.some((l) => inLines(lines, l.product.id) > stockOf(l))
  const setQty = (i: number, q: number) => {
    // Kamaytirish har doim mumkin, ko'paytirish bor miqdorigacha
    if (q > lines[i].qty) q = Math.max(lines[i].qty, Math.min(q, maxOf(i)))
    const next = [...lines]
    if (q <= 0) next.splice(i, 1); else next[i] = { ...next[i], qty: Math.round(q * 1000) / 1000 }
    setLines(next)
  }

  const init = method === 'debt' ? parseMoney(downTxt) : 0
  const debtPart = method === 'debt' ? Math.max(0, total - init) : method === 'inst' ? total : method === 'mix' ? mixN.debt : 0
  const owes = method === 'debt' || method === 'inst' || (method === 'mix' && mixN.debt > 0)
  const debtor = cust ? customers.find((c) => c.id === cust) : undefined
  const willEarn = v2 && bcust ? Math.floor((total - debtPart) * bonusPct(shop, bcust.spent) / 100) : 0
  const stop = short || (method === 'cash' && g < total) || (method === 'debt' && total > 0 && init >= total) || (method === 'inst' && down >= total) || (method === 'mix' && mixSum !== total)

  async function pay() {
    if (!lines.length || lock.current || stop) return
    lock.current = true; setBusy(true)
    try {
      let contactId: string | null = bcust?.id ?? null
      if (owes) {
        if (newCust.trim()) {
          const c = await api.saveContact(shop.id, { kind: 'customer', name: newCust.trim(), phone: custPhone.replace(/\D/g, '').length >= 9 ? custPhone : null })
          // Sotuv o'tmay qolsa, qayta bosganda ikkinchi mijoz ochilmasin
          contactId = c.id; setCustomers((l) => [...l, c]); setCust(c.id); setNewCust('')
        }
        else contactId = cust || contactId
        if (!contactId) throw new Error(method === 'inst' ? 'Kim muddatli olayotganini tanlang' : 'Kim qarzga olayotganini tanlang')
      }
      const giv = method === 'cash' && picked ? Math.max(g, total) : null
      let plan: ReceiptPlan | undefined, off = false
      let r: { id: string; number: number; total: number; earned?: number; balance?: number | null }
      // Boshlang'ich to'lovli qarz = naqd/karta va qarzga bo'lingan chek
      const m: PayMethod = method === 'debt' && init > 0 ? 'mix' : method === 'inst' ? 'debt' : method
      const pays = method === 'debt' ? { cash: downM === 'cash' ? init : 0, card: downM === 'card' ? init : 0, debt: total - init } : mixN
      const dueOn = owes && method !== 'inst' ? due : null, memo = owes && method !== 'inst' ? note.trim() || null : null
      const sums = spread(lines.map((l, i) => lineSum(l) - lineOff(i)), total)
      const sold = v2 ? lines.map((l, i) => ({ ...l, sum: sums[i] })) : lines
      const key = JSON.stringify([sold.map((l, i) => [l.product.id, l.qty, l.price, sums[i]]), m, contactId, pays, bonus, dueOn, memo, method === 'inst' && [down, downM, months, first]])
      if (tryId.current.key !== key) tryId.current = { key, id: crypto.randomUUID() }
      const id = tryId.current.id
      if (method === 'inst') {
        if (down >= total) throw new Error("Boshlang'ich to'lov jami summadan kam bo'lishi kerak")
        const x = await api.sellInstallment(shop.id, sold, contactId!, down, downM, months, first, id)
        r = x; plan = { down, downMethod: downM, months, monthly: x.monthly, first }
      } else {
        const extra = { pays, bonus, due: dueOn, note: memo, id }, plain = debtPart === 0 && !bonus
        // Internet yo'q bo'lsa naqd va karta savdosi navbatga yoziladi. Qarz va bonus uchun mijozning yangi hisobi kerak, shuning uchun kutiladi
        const later = () => { if (!plain) throw new Error("Internet yo'q. Qarzga yoki bonus bilan sotish uchun internet kerak, naqd va karta ishlayveradi"); keepSale({ id, shop: shop.id, user: user.id, at: new Date().toISOString(), lines: sold, method: m, contact: contactId, given: giv, extra, total }); off = true; return { id, number: 0, total } }
        if (api.mode !== 'demo' && !navigator.onLine) r = later()
        else try { r = await api.sell(shop.id, sold, m, contactId, giv, extra) } catch (e) { if (!lost(e)) throw e; r = later() }
      }
      const sale: Sale = {
        id: r.id, number: r.number, pay_method: m, total: r.total, given: giv, created_at: new Date().toISOString(),
        contact_name: owes ? (newCust.trim() || customers.find((c) => c.id === contactId)?.name || bcust?.name || null) : bcust?.name ?? null, seller_name: user.name || null,
        pays: m === 'mix' ? pays : undefined, contact_id: contactId, due_on: dueOn, note: memo, debt_after: r.balance ?? undefined, discount: offL + offC, bonus_used: bonus, bonus_earned: r.earned ?? 0,
        items: lines.map((l, i) => ({ name: l.product.name + (l.product.size ? ' ' + l.product.size : ''), unit: l.product.unit, qty: l.qty, price: l.price, total: sums[i] })),
      }
      tryId.current = { key: '', id: '' }
      setDone({ sale, change: giv && giv > total ? giv - total : 0, plan, off })
      setBcust(null); setBq(''); setMix({ cash: '', card: '', debt: '' })
      setLines([]); setNewCust(''); setCust(''); setCustPhone(''); setDownTxt(''); setNote(''); setDue(addDays(30)); setMethod('cash')
      if (autoPrint) void printSale(sale, shop, plan, true)
      onSold(); window.dispatchEvent(new Event('ombor-sold'))
    } catch (e) { toast(errText(e), 'err'); onFail() } finally { lock.current = false; setBusy(false) }
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'F8') { e.preventDefault(); pay() } else if (e.key === 'Escape' && done) setDone(null) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  })

  type PM = PayMethod | 'inst' | 'mix'
  const PAY: [PM, string, string][] = [['cash', 'Naqd pul', 'cash'], ['card', 'Plastik karta', 'card'], ...(v2 ? [['mix', "Aralash to'lov", 'split'] as [PM, string, string]] : []), ['debt', 'Qarzga sotish', 'handcoin'], ...(kind.installment ? [['inst', "Bo'lib to'lash", 'calendar'] as [PM, string, string]] : [])]

  const who = <>
    <label className="lb">Kim qarzga oladi?
      <Picker value={cust} onChange={pickCust} title="Mijozni tanlang" empty="Hali mijoz yo'q. Pastga yangi mijoz ismini yozing"
        options={customers.map((c) => ({ value: c.id, label: c.name, hint: [c.phone ? formatPhone(c.phone) : '', c.balance > 0 ? `qarzi ${money(c.balance)}` : ''].filter(Boolean).join(' · ') || undefined, tone: c.balance > 0 ? 'red' as const : undefined }))} />
    </label>
    {!cust && <div className="grid2 who-new">
      <input className="fld" placeholder="yoki yangi mijoz ismi" value={newCust} onChange={(e) => typeCust(e.target.value)} aria-label="Yangi mijoz ismi" />
      <input className="fld num" type="tel" placeholder="Telefon raqami" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} aria-label="Mijoz telefoni" />
    </div>}
  </>

  if (done && !lines.length) return (
    <aside className="card pad col-side sticky checkout done" id="savat" aria-live="polite">
      {waiting}
      <div className="done-ic"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></div>
      <div style={{ textAlign: 'center' }}><h2 style={{ fontSize: 24 }}>Sotildi</h2><div className="muted num">{done.off ? "Internetsiz saqlandi" : `Chek #${done.sale.number}`} · {money(done.sale.total)} so'm · {done.plan ? 'muddatli' : PAY_NAME[done.sale.pay_method].toLowerCase()}</div></div>
      {done.off && <div className="pn-n"><Icon name="clock" size={18} /><span>Internet kelganda o'zi bazaga yoziladi. Chek raqami o'shanda beriladi.</span></div>}
      {done.change > 0
        ? <div className="done-change"><small>Mijozga qaytaring</small><b className="num">{money(done.change)} <span>so'm</span></b><small className="num">berdi {money(done.sale.given ?? 0)}</small></div>
        : done.sale.pay_method !== 'debt' && done.sale.pay_method !== 'mix' && <div className="done-change"><small>To'landi</small><b className="num">{money(done.sale.total)} <span>so'm</span></b></div>}
      {done.plan ? (
        <div className="plan-done">
          <div className="pd-h"><Icon name="calendar" size={20} /><b>{done.sale.contact_name}: muddatli to'lov</b></div>
          <div className="pd-r num"><span>Boshlang'ich to'lov</span><b>{money(done.plan.down)}</b></div>
          <div className="pd-r num"><span>Oyiga</span><b>{money(done.plan.monthly)} × {done.plan.months} oy</b></div>
          <div className="pd-r num"><span>Birinchi to'lov</span><b>{dmy(done.plan.first)}</b></div>
        </div>
      ) : done.sale.pay_method === 'debt' && <div className="banner err">{done.sale.contact_name} qarziga yozildi</div>}
      {done.sale.pay_method === 'mix' && <div className="plan-done">
        <div className="pd-h"><Icon name="split" size={20} /><b>{paysOf(done.sale).debt > 0 ? 'Qarzga sotildi' : "Aralash to'lov"}</b></div>
        {paysOf(done.sale).cash > 0 && <div className="pd-r num"><span>Naqd</span><b>{money(paysOf(done.sale).cash)}</b></div>}
        {paysOf(done.sale).card > 0 && <div className="pd-r num"><span>Karta</span><b>{money(paysOf(done.sale).card)}</b></div>}
        {paysOf(done.sale).debt > 0 && <div className="pd-r num"><span>Qarzga</span><b style={{ color: 'var(--red)' }}>{money(paysOf(done.sale).debt)}</b></div>}
      </div>}
      {paysOf(done.sale).debt > 0 && !done.plan && <div className="plan-done">
        {done.sale.due_on && <div className="pd-r num"><span>Qaytarish kuni</span><b>{dmy(done.sale.due_on)}</b></div>}
        {done.sale.debt_after != null && <div className="pd-r num"><span>Jami qarzi</span><b>{money(done.sale.debt_after)} so'm</b></div>}
      </div>}
      {done.sale.contact_name && done.sale.pay_method !== 'debt' && <div className="muted" style={{ textAlign: 'center' }}>Mijoz: <b>{done.sale.contact_name}</b></div>}
      {(!!done.sale.discount || !!done.sale.bonus_used || !!done.sale.bonus_earned) && <div className="earn">
        {!!done.sale.discount && <span className="num"><Icon name="tag" size={16} />Chegirma {money(done.sale.discount)} so'm</span>}
        {!!done.sale.bonus_used && <span className="num"><Icon name="star" size={16} />Bonusdan yechildi {money(done.sale.bonus_used)}</span>}
        {!!done.sale.bonus_earned && <span className="num"><Icon name="star" size={16} />Yangi bonus +{money(done.sale.bonus_earned)}</span>}
      </div>}
      {<button className="btn sec big wide" onClick={() => printSale(done.sale, shop, done.plan)}><Icon name="printer" />{autoPrint ? 'Chekni yana chiqarish' : 'Chek chiqarish'}</button>}
      <button className="btn big wide" autoFocus={isDesktop()} onClick={() => setDone(null)}>Yangi savdo</button>
      <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>Yoki shunchaki keyingi tovarni skanerlang</div>
    </aside>
  )

  return (
    <aside className="card pad col-side sticky checkout" id="savat">
      <div className="head"><h2>Savat{lines.length ? <span className="muted" style={{ fontWeight: 500 }}> · {lines.length}</span> : ''}</h2>{lines.length > 0 && <div className="ck-acts"><button className="btn soft" disabled={busy} onClick={hold} title="Savatni chetga qo'yib, keyingi mijozga sotish"><Icon name="clock" size={16} />Kutib tursin</button><button className="btn ghost" style={{ color: 'var(--red)' }} disabled={busy} onClick={async () => { if (await ask({ title: 'Savat tozalansinmi?', text: `${lines.length} ta tovar savatdan olinadi. Omborga ta'sir qilmaydi.`, ok: 'Tozalash', danger: true })) setLines([]) }}>Tozalash</button></div>}</div>
      {waiting}
      <div className="cart-lines">
      {!lines.length && <ol className="steps">
        <li><b>Tovarni tanlang</b><span>Tovar ustiga bosing yoki shtrix-kodini skanerlang</span></li>
        <li><b>To'lov turini tanlang</b><span>Naqd, karta yoki qarzga</span></li>
        <li><b>Sotish tugmasini bosing</b><span>Qoldiq kamayadi, qaytim hisoblanadi. Chek kerak bo'lsa, keyin chiqarasiz</span></li>
      </ol>}
      {lines.map((l, i) => (
        <Fragment key={l.product.id + i}><div className={'line' + (i === lines.length - 1 ? ' just' : '')}>
          {i === lines.length - 1 && <i className="ln-fl" key={l.qty} aria-hidden />}
          <Thumb p={l.product} size={40} />
          <div className="ln-i">
            <div className="nm">{l.product.name}</div>
            <div className="muted num" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{describe(kind, l.product) ? describe(kind, l.product) + ' · ' : ''}{money(l.price)}{l.product.unit !== 'dona' ? ' / ' + unitLabel(l.product.unit) : ''}{inLines(lines, l.product.id) <= stockOf(l) && <span className="ln-left"> · qoladi {qty(r3(stockOf(l) - inLines(lines, l.product.id)), l.product.unit)}</span>}</div>
            {lineOff(i) > 0 && <div className="ln-off num"><Icon name="tag" size={12} />−{l.off?.pct ? l.off.pct + '%' : money(lineOff(i))} chegirma</div>}
            {inLines(lines, l.product.id) > stockOf(l) && <div className="ln-no num">{maxOf(i) > 0 ? <>Omborda {qty(stockOf(l), l.product.unit)} bor <button onClick={() => setQty(i, maxOf(i))}>Borini olish</button></> : <>Qolmagan <button onClick={() => setQty(i, 0)}>Olib tashlash</button></>}</div>}
          </div>
          {l.product.is_weighed
            ? <span className="ln-kg"><QtyField value={l.qty} max={maxOf(i)} onMax={() => noMore(i)} onChange={(q) => setQty(i, q)} label={l.product.name + ', kilosi'} dec />kg</span>
            : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button className="qb" aria-label="Kamaytirish" onClick={() => setQty(i, l.qty - 1)}><Icon name="minus" size={16} /></button>
                <QtyField value={l.qty} max={maxOf(i)} onMax={() => noMore(i)} onChange={(q) => setQty(i, q)} label={l.product.name + ' soni'} dec={l.product.unit !== 'dona'} />
                <button className="qb" aria-label="Ko'paytirish" onClick={() => l.qty + 1 > maxOf(i) ? noMore(i) : setQty(i, l.qty + 1)}><Icon name="plus" size={16} /></button>
              </span>}
          <div className="num" style={{ minWidth: 84, textAlign: 'right', fontWeight: 700 }}>
            {lineOff(i) > 0 && <s className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 500 }}>{money(lineSum(l))}</s>}
            {money(lineSum(l) - lineOff(i))}
          </div>
          {v2 && <button className={'qb off-btn' + (lineOff(i) > 0 || openOff === i ? ' on' : '')} aria-label="Chegirma" aria-expanded={openOff === i} onClick={() => { setOpenOff(openOff === i ? null : i); setOpenChq(false) }}><Icon name="tag" size={16} /></button>}
          <button className="qb" style={{ border: 0 }} aria-label="Olib tashlash" onClick={() => setQty(i, 0)}><Icon name="x" size={16} /></button>
        </div>
        {v2 && openOff === i && <OffRow value={l.off ?? {}} base={lineSum(l)} onChange={(v) => setOff(i, v)} onClose={() => setOpenOff(null)} title="Shu tovarga chegirma" />}
        </Fragment>
      ))}
      </div>
      {v2 && lines.length > 0 && <div className="v2x">
        {bcust ? (
          <div className="bcard">
            <span className={'bc-lv ' + lvl!.id}><Icon name="star" size={16} /></span>
            <div className="bc-t"><b>{bcust.name}</b><small className="num">{lvl!.name} · {bcust.visits} ta xarid{bon.on ? ` · bonusi ${money(bcust.bonus)}` : ''}{bcust.debt > 0 ? ` · qarzi ${money(bcust.debt)}` : ''}</small></div>
            <button className="qb" style={{ border: 0 }} aria-label="Mijozni olib tashlash" onClick={() => pickCust('')}><Icon name="x" size={16} /></button>
          </div>
        ) : (
          <div className="bsearch">
            <span className="ifld"><Icon name="users" size={18} /><input className="fld" placeholder="Mijoz telefoni yoki ismi (shart emas)" value={bq} onChange={(e) => setBq(e.target.value)} aria-label="Mijozni tanlash" /></span>
            {bMatches.length > 0 && <div className="bs-list">{bMatches.map((c) => (
              <button key={c.id} onClick={() => { pickCust(c.id); setBq('') }}><b>{c.name}</b><small className="num">{[formatPhone(c.phone), `${c.visits} ta xarid`].filter(Boolean).join(' · ')}</small></button>
            ))}</div>}
            {searching && bMatches.length === 0 && <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Bunday mijoz yo'q. Uni Mijozlar bo'limida qo'shing.</div>}
          </div>
        )}
        {bonMax > 0 && <div className={'x-row' + (bonus > 0 ? ' on' : '')} style={{ cursor: 'default' }}>
          <Icon name="star" size={18} /><span>Bonusdan yechish</span>
          <input className="fld num" style={{ width: 110, minHeight: 36, textAlign: 'right' }} inputMode="numeric" placeholder="0" aria-label="Bonusdan yechiladigan summa" value={bonTxt} onChange={(e) => setBonTxt(e.target.value)} onBlur={() => bonTxt && setBonTxt(bonus ? money(bonus) : '')} />
          <button className="btn soft" style={{ minHeight: 36 }} onClick={() => setBonTxt(bonus === bonMax ? '' : money(bonMax))}>{bonus === bonMax ? 'Olib tashlash' : 'Hammasi'}</button>
        </div>}
        <button className={'x-row' + (offC > 0 ? ' on' : '')} onClick={() => { setOpenChq(!openChq); setOpenOff(null) }} aria-expanded={openChq}>
          <Icon name="tag" size={18} /><span>Chegirma</span>
          <b className="num">{offC > 0 ? (chq.pct ? chq.pct + '% · ' : '') + '−' + money(offC) : "Qo'shish"}</b>
        </button>
        {openChq && <OffRow value={chq} base={afterL} onChange={setChq} onClose={() => setOpenChq(false)} title="Butun chekka chegirma" />}
      </div>}
      {v2 && (offL + offC + bonus > 0 || willEarn > 0) && <div className="sum-break num">
        <span><em>Tovarlar</em><b>{money(sub)}</b></span>
        {offL + offC > 0 && <span className="g"><em>Chegirma</em><b>−{money(offL + offC)}</b></span>}
        {bonus > 0 && <span className="g"><em>Bonusdan</em><b>−{money(bonus)}</b></span>}
        {willEarn > 0 && <span><em>Yangi bonus yoziladi</em><b>+{money(willEarn)}</b></span>}
      </div>}
      {canWs && <button className={'x-row' + (ws ? ' on' : '')} role="switch" aria-checked={ws} onClick={() => setLines(lines.map((l) => ({ ...l, price: !ws && l.product.wholesale_price ? l.product.wholesale_price : l.product.sell_price })))}><Icon name="tag" size={18} /><span>Ko'p olganga arzon narx</span><b>{ws ? 'Yoqilgan' : 'Yoqish'}</b></button>}
      <div className="total"><span style={{ fontWeight: 600 }}>Jami</span><b className="num" key={total}>{money(total)} <small className="muted" style={{ fontSize: 16 }}>so'm</small></b></div>
      {lines.length > 0 && <div className="paym" role="radiogroup" aria-label="To'lov turi" style={{ gridTemplateColumns: `repeat(${PAY.length}, minmax(0, 1fr))` }}>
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
          <input className="fld num" data-scan="1" placeholder="Boshqa summa" value={givenTxt} onChange={(e) => { setGivenTxt(e.target.value); setGiven(null) }} inputMode="numeric" />
          {picked && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px dashed var(--line2)', paddingTop: 8 }}>
            <span style={{ fontWeight: 600 }}>Qaytim</span>
            <span className="num" style={{ fontSize: 24, fontWeight: 800, color: g < total ? 'var(--red)' : 'var(--teal-d)' }}>{g < total ? 'Yetmaydi' : money(g - total) + " so'm"}</span>
          </div>}
        </div>
      )}
      {method === 'debt' && lines.length > 0 && (
        <div className="card inst-box debt-box">
          {who}
          <label className="lb">Hozir qancha to'laydi? <span className="opt">Shart emas</span>
            <span className="down-r">
              <input className="fld num" inputMode="numeric" placeholder="0" value={downTxt} onChange={(e) => setDownTxt(e.target.value)} onBlur={() => downTxt && setDownTxt(init ? money(init) : '')} />
              <span className="seg">{(['cash', 'card'] as const).map((m) => <button key={m} type="button" className={downM === m ? 'on' : ''} onClick={() => setDownM(m)}>{m === 'cash' ? 'Naqd' : 'Karta'}</button>)}</span>
            </span>
          </label>
          <DueField value={due} onChange={setDue} />
          <input className="fld" placeholder="Izoh (shart emas)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="Izoh" />
          <div className="inst-sum num">
            {init > 0 && <div><span>Hozir to'laydi</span><b>{money(init)} so'm</b></div>}
            <div className="big"><span>Qarzga yoziladi</span><b>{init >= total ? "Qarz qolmaydi, «Naqd pul» ni tanlang" : money(total - init) + " so'm"}</b>{debtor && debtor.balance > 0 && init < total && <small>Oldingi qarzi {money(debtor.balance)}, jami {money(debtor.balance + total - init)} so'm bo'ladi</small>}</div>
          </div>
        </div>
      )}
      {method === 'inst' && lines.length > 0 && (
        <div className="card inst-box">
          {who}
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
          <div className="lb">Birinchi to'lov kuni<DatePick label="Birinchi to'lov kuni" value={first} onChange={setFirst} /></div>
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
          {mixN.debt > 0 && <>{who}<DueField value={due} onChange={setDue} /><input className="fld" placeholder="Izoh (shart emas)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="Izoh" /></>}
        </div>
      )}
      <button className="btn ok big wide" disabled={!lines.length || busy || stop} onClick={pay} style={{ justifyContent: 'space-between', padding: '0 20px' }}>
        <span>{busy ? <span className="b-spin"><i className="spin" />Saqlanmoqda…</span> : short ? 'Omborda yetarli emas' : lines.length ? `${method === 'inst' ? "Bo'lib to'lashga sotish" : method === 'debt' ? 'Qarzga sotish' : 'Sotish'} · ${money(total)} so'm` : 'Sotish'}</span><kbd>F8</kbd>
      </button>

    </aside>
  )
}

function addMonths(d: Date, n: number) { const x = new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), 28)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
function dmy(s: string) { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}` }

const hhmm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** Savatdagi soni: bosilsa eskisi belgilanadi, ustidan yozasiz. Bo'sh qoldirilsa oldingi soni qaytadi */
function QtyField({ value, max, onMax, onChange, label, dec }: { value: number; max: number; onMax: () => void; onChange: (q: number) => void; label: string; dec: boolean }) {
  const [t, setT] = useState<string | null>(null), start = useRef(value)
  function type(raw: string) {
    const s = raw.replace(dec ? /[^\d.,]/g : /\D/g, ''); setT(s)
    // Shu maydonda skanerlansa, kod soniga aylanib ketmaydi
    const n = /^\d{6,}$/.test(s) ? start.current : parseNum(s)
    if (n > 0) onChange(n)
  }
  return <input className="num q-in" data-scan="1" inputMode={dec ? 'decimal' : 'numeric'} aria-label={label} value={t ?? qty(value)}
    onFocus={(e) => { start.current = value; e.currentTarget.select() }} onChange={(e) => type(e.target.value)} onBlur={() => { if (t && !/^\d{6,}$/.test(t) && parseNum(t) > max) onMax(); setT(null) }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}

// Chegirma tanlash qatori: foiz yoki summa
function OffRow({ value, base, onChange, onClose, title }: { value: Off; base: number; onChange: (v: Off) => void; onClose: () => void; title: string }) {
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

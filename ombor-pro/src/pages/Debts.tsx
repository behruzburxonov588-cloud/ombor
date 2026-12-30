import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { ContactKind, LedgerRow } from '../lib/types'
import { dmy, planOf } from '../lib/installment'
import { loadDebts, loadDebtsAll, type DebtData, type Debtor, type DebtState } from '../lib/debt'
import { dateOf, formatPhone, initials, matchPerson, money, parseMoney, phoneDigits, qty, timeOf, tint } from '../lib/format'
import { autoPrint } from '../lib/printer'
import { PAY_NAME } from '../lib/pay'
import { useShop } from '../session'
import { useKept } from '../lib/kept'
import { Icon } from '../components/Icon'
import { Empty } from '../components/Empty'
import { Sheet } from '../components/Sheet'
import { ContactForm } from '../components/ContactForm'
import { addDays, DueField } from '../components/DueField'
import { printDebt, printPay } from '../components/Receipt'
import { useFresh } from '../lib/fresh'
import { useToast } from '../components/Toast'
import { Count } from '../components/Count'
import { Mini } from '../shop/Bezak'
import { useGo } from '../net/Switch'
import { canDo } from '../net/types'

type Filter = 'active' | 'today' | 'late' | 'all'
const FILTERS: [Filter, string, (d: Debtor) => boolean][] = [
  ['active', 'Qarzi bor', (d) => d.c.balance > 0],
  ['today', 'Bugun beradi', (d) => d.today > 0],
  ['late', 'Kechikkan', (d) => d.late > 0],
  ['all', 'Hammasi', () => true],
]
const ORDER: DebtState[] = ['late', 'today', 'part', 'active', 'closed', 'none']
const Face = ({ d, size = 46 }: { d: Debtor; size?: number }) => <span className="dbt-av" style={{ background: tint(d.c.name), width: size, height: size, fontSize: size / 2.9 }}>{d.c.photo_url ? <img src={d.c.photo_url} alt="" /> : initials(d.c.name)}</span>

export function Debts() {
  const { shop, all, branches } = useShop(), go = useGo()
  const mine = useMemo(() => branches.filter((b) => canDo(b, 'debt')).map((b) => ({ id: b.shop.id, name: b.shop.name })), [branches])
  const toast = useToast()
  const [sp, setSp] = useSearchParams()
  const [kind, setKind] = useState<ContactKind>(sp.get('kim') === 'yetkazib' ? 'supplier' : 'customer')
  const [data, setData] = useState<DebtData | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useKept(shop.id + 'qarz-q', '')
  const [f0, setF] = useKept<Filter>(shop.id + 'qarz-f', 'active'), [url, setUrl] = useState(sp.get('f') as Filter | null), f1 = url ?? f0, f = FILTERS.some((x) => x[0] === f1) ? f1 : 'active'
  const [form, setForm] = useState<string | null>(null), [pick, setPick] = useState<'add' | 'pay' | null>(null), [act, setAct] = useState<{ d: Debtor; k: 'add' | 'pay' } | null>(null)
  const openId = sp.get('id')
  const cust = kind === 'customer'

  const load = useCallback(async () => {
    try { const d = all ? await loadDebtsAll(mine, kind) : await loadDebts(shop.id, kind); setData(d); setErr('') } catch (e) { setErr(errText(e)) }
  }, [shop.id, kind, all, mine.map((x) => x.id).join()])
  useEffect(() => { setData(null); void load() }, [load])
  useFresh(load)
  const open = (id: string | null) => { const n = new URLSearchParams(sp); if (id) n.set('id', id); else { n.delete('id'); n.delete('tolov') } setSp(n, { replace: !id }) }

  const list = data?.list ?? []
  const shown = useMemo(() => list.filter(FILTERS.find((x) => x[0] === f)?.[2] ?? (() => true)).filter((d) => matchPerson(d.c, q))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.late - a.late || b.c.balance - a.c.balance), [list, f, q])
  const sel = openId ? list.find((d) => d.c.id === openId) : undefined

  return (
    <>
      <div className="head dbt-h">
        <div><h1>Qarzlar<Mini n={1} /></h1><div className="sub">{cust ? 'Mijozlar sizga qancha berishi kerak' : 'Tovar olib kelganlarga siz qancha berishingiz kerak'}</div></div>
        <div className="head-acts">
          <nav className="tabs" aria-label="Kimning qarzi"><button className={cust ? 'on' : ''} onClick={() => setKind('customer')}>Bizga qarz</button><button className={!cust ? 'on' : ''} onClick={() => setKind('supplier')}>Biz qarzmiz</button></nav>
        </div>
      </div>
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
      <section className={'card dbt-now' + (data?.late ? ' late' : '')}>
        <div className="dn-sum"><small>{cust ? 'Mijozlar qarzi' : 'Bizning qarzimiz'}</small><b className="num">{data ? <Count n={data.total} /> : '…'} <span>so'm</span></b>
          <p className="num">{!data ? '' : !data.count ? (cust ? 'Hozir hech kim qarz emas' : "Hech kimga qarzingiz yo'q") : `${data.count} ta ${cust ? 'mijoz' : 'odam'}`}{!!data?.paidToday && <em>{cust ? 'Bugun qaytarildi' : "Bugun to'landi"}: {money(data.paidToday)}</em>}</p></div>
        {cust && !!(data?.late || data?.today) && <div className="dn-due">{!!data.late && <button className="bad" onClick={() => { setUrl(null); setF('late') }}><small>Kechikkan, {data.lateCount} ta</small><b className="num">{money(data.late)}</b></button>}{!!data.today && <button className="warn" onClick={() => { setUrl(null); setF('today') }}><small>Bugun beradi</small><b className="num">{money(data.today)}</b></button>}</div>}
        {!all && <div className="dn-do">{!!data?.count && <button className="btn ok" onClick={() => setPick('pay')}><Icon name="cash" size={20} />{cust ? "To'lov olish" : "To'lash"}</button>}<button className="btn" disabled={!data} onClick={() => setPick('add')}><Icon name="plus" size={20} />Qarz yozish</button></div>}
      </section>
      {list.length > 0 && <div className="toolbar dbt-bar">
        {list.length > 5 && <span className="search grow"><Icon name="search" /><input className="fld" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" /></span>}
        <div className="seg-chips">{FILTERS.map(([k, l, fn]) => [k, l, list.filter(fn).length] as const).filter(([k, , n]) => k === 'all' || k === 'active' || k === f || (cust && n > 0)).map(([k, l, n]) => <button key={k} className={'chip' + (f === k ? ' on' : '') + (k === 'late' && n ? ' hot' : '')} aria-pressed={f === k} onClick={() => { setUrl(null); setF(k) }}>{l} <span className="num">{n}</span></button>)}</div>
      </div>}
      {!data && !err ? <div className="dbt-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="card dbt-c skel" />)}</div>
        : !shown.length ? !err && <div className="card">{list.length ? <Empty icon="check" title={q ? 'Topilmadi' : f === 'late' ? "Kechikkan qarz yo'q" : f === 'today' ? "Bugun qaytaradigan odam yo'q" : 'Hamma qarz yopilgan'} text={!q && f === 'active' ? "Oldin qarz bo'lganlarni «Hammasi» dan ko'rasiz." : undefined} />
          : <Empty icon="handcoin" title={cust ? "Qarzdor mijoz yo'q" : "Yetkazib beruvchilar yo'q"} text={cust ? 'Kassada «Qarzga sotish» bilan sotsangiz, mijoz va uning qarzi shu yerda chiqadi.' : "Tovar qabul qilganda to'lanmagan pul shu yerda qarz bo'lib turadi."} />}</div>
          : <div className="dbt-grid" key={f}>{shown.map((d) => <Card key={d.c.id} d={d} cust={cust} onOpen={() => d.shop ? go(d.shop.id, '/qarzlar?id=' + d.c.id + (cust ? '' : '&kim=yetkazib')) : open(d.c.id)} onPay={d.shop && (() => go(d.shop!.id, '/qarzlar?id=' + d.c.id + '&tolov=1' + (cust ? '' : '&kim=yetkazib')))} onDone={load} />)}</div>}
      {sel && !all && <Profile key={sel.c.id} d={sel} cust={cust} pay={!!sp.get('tolov')} onClose={() => open(null)} onEdit={() => setForm(sel.c.id)} onDone={load} />}
      {openId && data && !sel && !err && <Gone onSeen={() => { toast(cust ? 'Mijoz topilmadi' : 'Topilmadi', 'err'); open(null) }} />}
      {pick && <PickPerson list={list} pay={pick === 'pay'} cust={cust} onClose={() => setPick(null)} onNew={() => { setPick(null); setForm('') }} onPick={(d) => { setAct({ d, k: pick }); setPick(null) }} />}
      {act?.k === 'pay' && <PaySheet d={act.d} cust={cust} onClose={() => setAct(null)} onDone={load} />}
      {act?.k === 'add' && <AddSheet d={act.d} cust={cust} owner={false} onClose={() => setAct(null)} onDone={load} />}
      {form !== null && <ContactForm id={form || undefined} kind={kind} onClose={() => setForm(null)} onSaved={async (c) => { setForm(null); await load(); if (!form) open(c.id) }} />}
    </>
  )
}
/** Avval kim ekani tanlanadi, keyin summa yoziladi */
function PickPerson({ list, pay, cust, onClose, onNew, onPick }: { list: Debtor[]; pay: boolean; cust: boolean; onClose: () => void; onNew: () => void; onPick: (d: Debtor) => void }) {
  const [q, setQ] = useState(''), l = list.filter((d) => (!pay || d.c.balance > 0) && matchPerson(d.c, q)).sort((a, b) => pay ? ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.c.balance - a.c.balance : a.c.name.localeCompare(b.c.name))
  return (
    <Sheet title={pay ? (cust ? "Kim to'layapti?" : "Kimga to'laymiz?") : cust ? 'Kimga qarz yozamiz?' : 'Kimdan qarz oldik?'} onClose={onClose} foot={pay ? undefined : <button className="btn sec wide" onClick={onNew}><Icon name="plus" size={18} />{cust ? "Yangi mijoz qo'shish" : "Yangi hamkor qo'shish"}</button>}>
      <span className="search"><Icon name="search" /><input className="fld" autoFocus autoComplete="off" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" onKeyDown={(e) => { if (e.key === 'Enter' && l.length === 1) onPick(l[0]) }} /></span>
      <div className="pk-l">{l.slice(0, 60).map((d) => <button key={d.c.id} type="button" onClick={() => onPick(d)}><Face d={d} size={40} /><span className="mv-n"><b>{d.c.name}</b><small className="num">{formatPhone(d.c.phone) || "telefon yo'q"}</small></span>{d.c.balance > 0 && <b className={'num' + (d.late > 0 ? ' red' : '')}>{money(d.c.balance)}</b>}</button>)}{!l.length && <p className="muted">{q ? 'Topilmadi' : "Hali hech kim yo'q"}</p>}</div>
    </Sheet>
  )
}
function Gone({ onSeen }: { onSeen: () => void }) { const r = useRef(false); useEffect(() => { if (!r.current) { r.current = true; onSeen() } }); return null }

const dueText = (d: Debtor): [string, string] | null => d.late > 0 ? ['bad', `Kechikkan: ${money(d.late)}`] : d.today > 0 ? ['warn', `Bugun: ${money(d.today)}`] : d.next ? ['', `${dmy(d.next.due)} gacha: ${money(d.next.amount)}`] : null

function Card({ d, cust, onOpen, onPay, onDone }: { d: Debtor; cust: boolean; onOpen: () => void; onPay?: () => void; onDone: () => Promise<void> }) {
  const [pay, setPay] = useState(false), due = dueText(d), has = d.c.balance > 0
  return (
    <article className={'card dbt-c ' + d.state}>
      <button className="dbt-open" onClick={onOpen} aria-label={d.c.name + ' daftari'}>
        <Face d={d} />
        <span className="dbt-n"><b>{d.c.name}</b><small className="num">{formatPhone(d.c.phone) || "telefon yo'q"}{d.shop ? `, ${d.shop.name}` : ''}</small></span>
      </button>
      {has && <>
        <div className="dbt-sum num"><b>{money(d.c.balance)}</b><span>so'm</span>{due && <em className={due[0]}>{due[1]}</em>}</div>
        {d.pct > 0 && <div className="dbt-bar2" role="img" aria-label={`${d.pct}% qaytarilgan`}><i style={{ width: d.pct + '%' }} /></div>}
      </>}
      <div className="dbt-meta num"><span>{d.last ? <>Oxirgi to'lov {dateOf(d.last.at)}, {money(d.last.amount)}</> : has ? "Hali to'lov qilmagan" : "Qarzi yo'q"}</span>{has && d.pct > 0 && <span>{d.pct}% qaytardi</span>}</div>
      {has && <div className="dbt-acts"><button className="btn" onClick={() => onPay ? onPay() : setPay(true)}><Icon name="cash" size={18} />{cust ? "To'lov olish" : "To'lash"}</button>{d.c.phone && <a className="btn sec" href={'tel:+' + phoneDigits(d.c.phone)} aria-label={d.c.name + "ga qo'ng'iroq qilish"}><Icon name="phone" size={18} /></a>}</div>}
      {pay && <PaySheet d={d} cust={cust} onClose={() => setPay(false)} onDone={onDone} />}
    </article>
  )
}

const METHOD = { cash: 'naqd', card: 'karta' } as Record<string, string>
const TEXT: Record<LedgerRow['kind'], [string, string]> = {
  sale: ['cart', 'Qarzga savdo'], return: ['undo', 'Chek qaytarildi'], receipt: ['truck', 'Tovar olindi'], receipt_cancel: ['undo', 'Kirim bekor qilindi'],
  pay: ['cash', "To'lov"], refund: ['undo', 'Ortiqcha pul qaytarildi'], cancel: ['x', "To'lov bekor qilindi"], add: ['edit', "Qo'lda yozildi"],
}
type Tab = 'all' | 'items' | 'pays' | 'log'
const TABS: [Tab, string][] = [['all', 'Umumiy'], ['items', 'Mahsulotlar'], ['pays', "To'lovlar"], ['log', 'Qarz tarixi']]

function Profile({ d, cust, pay, onClose, onEdit, onDone }: { d: Debtor; cust: boolean; pay?: boolean; onClose: () => void; onEdit: () => void; onDone: () => Promise<void> }) {
  const { shop, role } = useShop(), toast = useToast()
  const [rows, setRows] = useState<LedgerRow[] | null>(null)
  const [tab, setTab] = useState<Tab>('all')
  const [act, setAct] = useState<'pay' | 'add' | 'remind' | null>(pay && d.c.balance > 0 ? 'pay' : null)
  const [dueOf, setDueOf] = useState<{ id: string; due: string | null } | null>(null)
  const [cancel, setCancel] = useState<LedgerRow | null>(null)
  const c = d.c
  useEffect(() => { api.debtLedger(shop.id, c.id).then(setRows).catch((e) => { setRows([]); toast(errText(e), 'err') }) }, [shop.id, c.id, c.balance, d.last?.at, toast])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  // Har harakatdan keyin qancha qolgani: hozirgi qarzdan orqaga hisoblanadi
  const log = useMemo(() => { let b = c.balance; return (rows ?? []).map((r) => { const after = b; b -= r.delta; return { ...r, after, before: b } }) }, [rows, c.balance])
  const items = useMemo(() => {
    const m = new Map<string, { name: string; unit: string; qty: number; total: number; at: string }>()
    for (const r of rows ?? []) if (!r.canceled) for (const i of r.items ?? []) { const k = i.name + '|' + i.unit, x = m.get(k); if (x) { x.qty += i.qty; x.total += i.total } else m.set(k, { name: i.name, unit: i.unit, qty: i.qty, total: i.total, at: r.at }) }
    return [...m.values()].sort((a, b) => b.total - a.total)
  }, [rows])
  const pays = log.filter((r) => r.kind === 'pay' || r.kind === 'cancel' || r.kind === 'refund')
  const reprint = (r: (typeof log)[number]) => printPay({ name: c.name, before: r.before, amount: r.amount, method: r.method ?? 'cash', at: r.at, who: r.who, note: r.note, supplier: !cust }, shop)
  const due = dueText(d)

  async function saveDue() {
    if (!dueOf) return
    try { await api.setDue(shop.id, dueOf.id, dueOf.due); setDueOf(null); toast('Muddat saqlandi'); await onDone() } catch (e) { toast(errText(e), 'err') }
  }
  return (
    <div className="overlay dbt-over" onMouseDown={onClose}>
      <aside className="drawer dbt-dr" role="dialog" aria-label={c.name} onMouseDown={(e) => e.stopPropagation()}>
        <div className="dbt-top"><button className="back" onClick={onClose} aria-label="Orqaga"><Icon name="back" size={22} /></button><button className="btn ghost" onClick={onEdit}><Icon name="edit" size={18} />Tahrirlash</button></div>
        <div className="dbt-who"><Face d={d} size={64} /><div><h2>{c.name}</h2><span className="num">{formatPhone(c.phone) || "Telefon yozilmagan"}</span>{c.address && <span>{c.address}</span>}</div></div>
        {c.note && <p className="dbt-note">{c.note}</p>}
        <div className={'dbt-hero ' + (c.balance > 0 ? d.state : 'zero')}>
          <small>{cust ? 'Hozirgi qarzi' : 'Bizning qarzimiz'}</small>
          <b className="num">{money(Math.max(0, c.balance))} <span>so'm</span></b>
          {c.balance > 0 && <><div className="dbt-bar2"><i style={{ width: d.pct + '%' }} /></div><div className="dbt-hm num"><span>{money(d.taken)} dan {d.pct}% qaytarilgan</span>{due && <span>{due[1]}</span>}</div></>}
        </div>
        <div className="dbt-quick">
          <button disabled={c.balance <= 0} onClick={() => setAct('pay')}><i><Icon name="cash" /></i>{cust ? "To'lov olish" : "To'lash"}</button>
          <button onClick={() => setAct('add')}><i><Icon name="plus" /></i>Qarz qo'shish</button>
          {c.phone && <a href={'tel:+' + phoneDigits(c.phone)}><i><Icon name="phone" /></i>Qo'ng'iroq</a>}
          {cust && <button disabled={c.balance <= 0} onClick={() => setAct('remind')}><i><Icon name="bell" /></i>Eslatma</button>}
          <button onClick={() => void printDebt(d, shop, !cust)}><i><Icon name="receipt" /></i>Chek chiqarish</button>
        </div>
        <nav className="tabs dbt-tabs" aria-label="Bo'limlar">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
        {!rows ? <div className="muted">Yuklanmoqda…</div> : <div className="dbt-body" key={tab}>
          {tab === 'all' && <>
            {!d.open.length && !d.plans.length && <Empty icon="check" title="Ochiq qarz yo'q" />}
            {d.open.map((o) => <div key={o.id} className="dbt-row">
              <div><b>{o.number ? `Chek #${o.number}` : cust ? "Qo'lda yozilgan qarz" : 'Olingan tovar'}</b><small className="num">{dateOf(o.at)}, {money(o.amount)} so'm{o.note ? `, ${o.note}` : ''}</small>
                {cust && <button className={'dbt-due num' + (o.due_on ? '' : ' none')} onClick={() => setDueOf({ id: o.id, due: o.due_on })}><Icon name="calendar" size={14} />{o.due_on ? dmy(o.due_on) : "Muddat qo'yish"}</button>}</div>
              <span className="num"><b>{money(o.left)}</b><small>qoldi</small></span>
            </div>)}
            {d.plans.filter((p) => !p.closed_at).map((p) => { const x = planOf(p); return (
              <div className="plan" key={p.id}>
                <div className="plan-h"><Icon name="calendar" size={18} /><b>Bo'lib to'lash{p.sale_number ? `, chek #${p.sale_number}` : ''}</b>{x.late > 0 ? <span className="tag bad">Kechikkan</span> : <span className="tag ok">O'z vaqtida</span>}</div>
                <div className="plan-bar" aria-label={`${x.pct}% to'landi`}><i style={{ width: x.pct + '%' }} /></div>
                <div className="plan-meta num"><span>To'landi <b>{money(p.paid + p.down)}</b> / {money(p.total)}</span><span>{x.paidMonths}/{p.months} oy</span></div>
                {x.next && <div className="plan-next num"><span>Keyingi to'lov</span><b>{money(x.next.left)} so'm</b><small>{dmy(x.next.due)}</small></div>}
                <details className="plan-list"><summary>To'lov jadvali ({p.months} oy)</summary>
                  <ol>{x.rows.map((r) => <li key={r.n} className={r.state}><span className="num">{r.n}. {dmy(r.due)}</span><b className="num">{money(r.amount)}</b><em>{r.state === 'paid' ? "To'langan" : r.state === 'late' ? 'Kechikkan' : r.state === 'part' ? 'Qisman' : 'Kutilmoqda'}</em></li>)}</ol></details>
              </div>) })}
          </>}
          {tab === 'items' && (items.length ? items.map((i) => <div key={i.name + i.unit} className="dbt-row"><div><b>{i.name}</b><small className="num">{qty(i.qty, i.unit)}</small></div><span className="num"><b>{money(i.total)}</b></span></div>) : <Empty icon="box" title={cust ? 'Qarzga olingan tovar yo\'q' : "Tovar yo'q"} />)}
          {tab === 'pays' && (pays.length ? pays.map((r) => <div key={r.id} className={'dbt-row' + (r.canceled ? ' off' : '')}>
            <div><b>{TEXT[r.kind][1]}{r.method ? `, ${METHOD[r.method] ?? r.method}` : ''}</b><small className="num">{dateOf(r.at)} {timeOf(r.at)}{r.who ? `, ${r.who}` : ''}{r.note ? `, ${r.note}` : ''}</small>{r.canceled && <span className="tag bad">Bekor qilingan</span>}</div>
            <span className="num"><b>{money(r.amount)}</b>{r.kind === 'pay' && !r.canceled && <span className="dbt-ra"><button className="qb" aria-label="To'lov chekini chiqarish" onClick={() => void reprint(r)}><Icon name="printer" size={16} /></button>{role === 'owner' && <button className="qb" aria-label="To'lovni bekor qilish" onClick={() => setCancel(r)}><Icon name="undo" size={16} /></button>}</span>}</span>
          </div>) : <Empty icon="cash" title="Hali to'lov yo'q" />)}
          {tab === 'log' && (log.length ? <ol className="dbt-log">{log.map((r) => <li key={r.kind + r.id} className={(r.delta > 0 ? 'up' : 'down') + (r.canceled ? ' off' : '')}>
            <i><Icon name={TEXT[r.kind][0]} size={16} /></i>
            <div className="dl-b">
              <div className="dl-h"><b>{TEXT[r.kind][1]}{r.number ? ` #${r.number}` : ''}</b><b className="num">{r.delta > 0 ? '+' : '−'}{money(Math.abs(r.delta))}</b></div>
              <small className="num">{dateOf(r.at)} {timeOf(r.at)}{r.who ? `, ${r.who}` : ''}{r.method && r.kind !== 'sale' ? `, ${METHOD[r.method] ?? PAY_NAME[r.method as 'cash']}` : ''}</small>
              {!!r.items?.length && <ul className="num">{r.items.map((i, n) => <li key={n}><span>{i.name}</span><span>{qty(i.qty, i.unit)} × {money(i.price)}</span></li>)}</ul>}
              {r.total != null && !!r.paid && <small className="num">Jami {money(r.total)}, shundan {money(r.paid)} darhol to'langan</small>}
              {r.due_on && <small className="num">Qaytarish kuni {dmy(r.due_on)}</small>}
              {r.note && <small>{r.note}</small>}
              <div className="dl-f num"><span>Qoldiq qarz</span><b>{money(r.after)}</b></div>
            </div></li>)}</ol> : <Empty icon="clock" title="Hali harakat yo'q" />)}
        </div>}
      </aside>
      {act === 'pay' && <PaySheet d={d} cust={cust} onClose={() => setAct(null)} onDone={onDone} />}
      {act === 'add' && <AddSheet d={d} cust={cust} owner={role === 'owner'} onClose={() => setAct(null)} onDone={onDone} />}
      {act === 'remind' && <Remind d={d} onClose={() => setAct(null)} />}
      {dueOf && <Sheet title="Qaytarish kuni" onClose={() => setDueOf(null)} onSubmit={saveDue} foot={<><button type="button" className="btn sec" onClick={() => setDueOf(null)}>Bekor</button><button className="btn">Saqlash</button></>}><DueField value={dueOf.due} onChange={(due) => setDueOf({ ...dueOf, due })} /></Sheet>}
      {cancel && <CancelSheet r={cancel} name={c.name} onClose={() => setCancel(null)} onDone={onDone} />}
    </div>
  )
}

function PaySheet({ d, cust, onClose, onDone }: { d: Debtor; cust: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const { shop, user } = useShop(), toast = useToast()
  const full = Math.max(0, d.c.balance), want = Math.min(full, d.late + d.today || (d.plans.length ? d.next?.amount ?? full : full))
  const [amt, setAmt] = useState(money(want))
  const [method, setMethod] = useState<'cash' | 'card'>('cash')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Parameters<typeof printPay>[0] | null>(null)
  // Bitta oyna = bitta to'lov: ikki marta bosilsa ham bir marta yoziladi
  const [id] = useState(() => crypto.randomUUID()), lock = useRef(false)
  const a = parseMoney(amt), over = a > full
  async function save() {
    if (lock.current || a <= 0 || over) return
    lock.current = true; setBusy(true)
    try {
      const r = await api.payDebt(shop.id, d.c.id, a, method, note.trim() || null, id)
      const x = { name: d.c.name, before: r.before, amount: a, method, at: new Date().toISOString(), who: user.name, note: note.trim() || null, supplier: !cust }
      setDone(x); if (cust && autoPrint()) void printPay(x, shop, true)
      window.dispatchEvent(new Event('ombor-sold')); await onDone()
    } catch (e) { toast(errText(e), 'err'); lock.current = false } finally { setBusy(false) }
  }
  if (done) return (
    <Sheet title={cust ? "To'lov qabul qilindi" : "To'lov yozildi"} sub={d.c.name} onClose={onClose} foot={<><button className="btn sec" onClick={() => void printPay(done, shop)}><Icon name="printer" size={18} />Chek chiqarish</button><button className="btn" autoFocus onClick={onClose}>Tayyor</button></>}>
      <div className="done-ic"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg></div>
      <Calc before={done.before} amount={done.amount} />
    </Sheet>)
  const chips = [...new Set([full, want, Math.round(full / 2 / 1000) * 1000, 500000, 100000])].filter((v) => v > 0 && v <= full).slice(0, 4)
  return (
    <Sheet title={cust ? "To'lov olish" : "To'lash"} sub={d.c.name} onClose={onClose} onSubmit={save} foot={<button className="btn ok big wide" disabled={busy || a <= 0 || over}>{busy ? 'Saqlanmoqda…' : `${cust ? 'Qabul qilish' : "To'lash"} · ${money(a)} so'm`}</button>}>
      <label className="lb">{cust ? "Qancha to'ladi?" : "Qancha to'laymiz?"}<input className="fld num big" autoFocus inputMode="numeric" value={amt} onFocus={(e) => e.target.select()} onChange={(e) => setAmt(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} aria-invalid={over} /></label>
      <div className="row" style={{ gap: 6 }}>{chips.map((v) => <button type="button" key={v} className={'chip num' + (a === v ? ' on' : '')} onClick={() => setAmt(money(v))}>{v === full ? 'Hammasi' : money(v)}</button>)}</div>
      {over && <div className="banner err"><Icon name="alert" />Qarzidan ko'p. Eng ko'pi {money(full)} so'm.</div>}
      <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}><button type="button" className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>Naqd pul</button><button type="button" className={method === 'card' ? 'on' : ''} onClick={() => setMethod('card')}>Plastik karta</button></div>
      <Calc before={full} amount={Math.min(a, full)} />
      <input className="fld" placeholder="Izoh (shart emas)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Izoh" />
    </Sheet>
  )
}
const Calc = ({ before, amount }: { before: number; amount: number }) => (
  <dl className="dbt-calc num"><div><dt>Oldingi qarz</dt><dd>{money(before)}</dd></div><div><dt>To'lov</dt><dd>−{money(amount)}</dd></div><div className="t"><dt>Qoladi</dt><dd>{money(before - amount)} so'm</dd></div></dl>
)

function AddSheet({ d, cust, owner, onClose, onDone }: { d: Debtor; cust: boolean; owner: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const { shop } = useShop(), toast = useToast()
  const [minus, setMinus] = useState(false)
  const [amt, setAmt] = useState(''), [note, setNote] = useState('')
  const [due, setDue] = useState<string | null>(cust ? addDays(30) : null)
  const [busy, setBusy] = useState(false)
  const [id] = useState(() => crypto.randomUUID()), lock = useRef(false)
  const a = parseMoney(amt), bal = Math.max(0, d.c.balance), bad = minus && a > bal
  async function save() {
    if (lock.current || !a || bad) return
    if (!note.trim()) return toast(minus ? 'Nega kamayayotganini yozing' : 'Nima uchun ekanini yozing', 'err')
    lock.current = true; setBusy(true)
    try { await api.addDebt(shop.id, d.c.id, minus ? -a : a, minus ? null : due, note.trim(), id); toast(minus ? 'Qarz tuzatildi' : 'Qarz yozildi'); await onDone(); onClose() }
    catch (e) { toast(errText(e), 'err'); lock.current = false } finally { setBusy(false) }
  }
  return (
    <Sheet title={minus ? 'Qarzni tuzatish' : "Qarz qo'shish"} sub={d.c.name} onClose={onClose} onSubmit={save} foot={<button className="btn big wide" disabled={busy || !a || bad}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>}>
      {owner && <div className="seg" style={{ gridTemplateColumns: '1fr 1fr' }}><button type="button" className={!minus ? 'on' : ''} onClick={() => setMinus(false)}>Qarz qo'shish</button><button type="button" className={minus ? 'on' : ''} disabled={bal <= 0} onClick={() => setMinus(true)}>Xatoni kamaytirish</button></div>}
      <p className="muted sh-t">{minus ? "Xato yozilgan qarzni kamaytirish uchun. Pul olgan bo'lsangiz, «To'lov olish» ni bosing." : "Kassadan o'tmagan eski qarz yoki berilgan pul uchun. Bu savdo hisoblanmaydi."}</p>
      <label className="lb">Summa, so'm<input className="fld num big" autoFocus inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} /></label>
      <label className="lb">{minus ? 'Sababi' : 'Nima uchun'}<input className="fld" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={minus ? 'Masalan: ikki marta yozilgan' : 'Masalan: eski daftardan'} /></label>
      {!minus && cust && <DueField value={due} onChange={setDue} />}
      {bad ? <div className="banner err"><Icon name="alert" />Qarzidan ko'p kamaytirib bo'lmaydi: {money(bal)} so'm.</div>
        : <dl className="dbt-calc num"><div><dt>Hozirgi qarz</dt><dd>{money(bal)}</dd></div><div><dt>{minus ? 'Kamayadi' : "Qo'shiladi"}</dt><dd>{minus ? '−' : '+'}{money(a)}</dd></div><div className="t"><dt>Bo'ladi</dt><dd>{money(minus ? bal - a : bal + a)} so'm</dd></div></dl>}
    </Sheet>
  )
}

function CancelSheet({ r, name, onClose, onDone }: { r: LedgerRow; name: string; onClose: () => void; onDone: () => Promise<void> }) {
  const { shop } = useShop(), toast = useToast()
  const [why, setWhy] = useState(''), [busy, setBusy] = useState(false)
  async function save() {
    if (busy) return
    if (!why.trim()) return toast('Sababini yozing', 'err')
    setBusy(true)
    try { await api.cancelPayment(shop.id, r.id, why.trim()); toast("To'lov bekor qilindi"); await onDone(); onClose() } catch (e) { toast(errText(e), 'err'); setBusy(false) }
  }
  return <Sheet title="To'lovni bekor qilish" sub={`${name}, ${money(r.amount)} so'm, ${dateOf(r.at)}`} onClose={onClose} onSubmit={save} foot={<><button type="button" className="btn sec" onClick={onClose}>Yo'q</button><button className="btn danger" disabled={busy}>Bekor qilish</button></>}>
    <p className="muted sh-t">Qarz {money(r.amount)} so'mga qaytadan oshadi. Yozuv o'chmaydi: kim, qachon va nega bekor qilgani tarixda qoladi.</p>
    <label className="lb">Sababi<input className="fld" autoFocus maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Masalan: boshqa mijozga yozilgan" /></label>
  </Sheet>
}

// Eslatma: matnni egasi ko'radi, o'zi yuboradi. Dastur o'zi hech kimga yubormaydi
function Remind({ d, onClose }: { d: Debtor; onClose: () => void }) {
  const { shop } = useShop(), toast = useToast(), p = d.c.phone ? '+' + phoneDigits(d.c.phone) : ''
  const [t, setT] = useState(() => `Assalomu alaykum, ${d.c.name}! ${shop.name} do'konidan qarzingiz ${money(d.c.balance)} so'm.${d.late > 0 ? ` Shundan ${money(d.late)} so'mning muddati o'tgan.` : d.today > 0 ? ` Bugun ${money(d.today)} so'm to'lash kuni.` : d.next ? ` To'lov kuni: ${dmy(d.next.due)}.` : ''} Rahmat!`)
  const share = async () => { try { await navigator.share({ text: t }) } catch { /* bekor qilindi */ } }
  return (
    <Sheet title="Eslatma yuborish" sub={d.c.name} onClose={onClose} foot={<>
      <button className="btn sec" onClick={() => void navigator.clipboard.writeText(t).then(() => toast('Nusxa olindi'), () => toast("Nusxa olib bo'lmadi", 'err'))}><Icon name="copy" size={18} />Nusxa</button>
      {'share' in navigator && <button className="btn sec" onClick={() => void share()}><Icon name="share" size={18} />Ulashish</button>}
      {p && <a className="btn" href={`sms:${p}?body=${encodeURIComponent(t)}`}><Icon name="send" size={18} />SMS</a>}</>}>
      <textarea className="fld" rows={5} value={t} onChange={(e) => setT(e.target.value)} aria-label="Xabar matni" />
      <p className="muted sh-t">Xabar o'zi ketmaydi. Matnni ko'rib, telefoningizdan o'zingiz yuborasiz.</p>
    </Sheet>
  )
}

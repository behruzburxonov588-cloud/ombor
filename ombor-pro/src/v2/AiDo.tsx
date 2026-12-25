import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { api, errText } from '../lib/api'
import { aiMode, EXP_CATS } from '../lib/ai'
import { money, parseMoney, qty } from '../lib/format'
import type { AiAction, Contact, Product, ProductStat } from '../lib/types'
import { usdSell } from '../lib/usd'
import { useShop } from '../session'

const norm = (s: string) => s.toLowerCase().replace(/[ʻʼ'`‘’]/g, "'").replace(/\s+/g, ' ').trim()
// Avval aynan o'zi, bo'lmasa o'xshashlari
function match<T extends { name: string }>(list: T[], name: string): { list: T[]; exact: boolean } {
  const n = norm(name); if (!n) return { list: [], exact: false }
  const same = list.filter((x) => norm(x.name) === n); if (same.length) return { list: same, exact: same.length === 1 }
  return { list: list.filter((x) => norm(x.name).includes(n) || n.includes(norm(x.name))).slice(0, 12), exact: false }
}

// AI taklif qilgan ish: narx, xarajat, qarz to'lovi, buyurtma. "So'rab" bo'lsa odam tasdiqlaydi.
// Rasm yoki ovozdan kelgan ish (safe = false) hech qachon o'zi bajarilmaydi.
export function AiDo({ a, safe, onAuto, onDone }: { a: AiAction; safe: boolean; onAuto: () => void; onDone: (msg: string) => void }) {
  const { shop, role, user } = useShop()
  const mode = aiMode(shop, role, a.kind)
  const [ps, setPs] = useState<Product[]>([])
  const [cs, setCs] = useState<Contact[]>([])
  const [ready, setReady] = useState(a.kind === 'exp')
  const [pick, setPick] = useState('')
  const [sum, setSum] = useState(a.amount ? money(a.amount) : '')
  const [cat, setCat] = useState(EXP_CATS.find((c) => norm(c) === norm(a.name ?? '')) ?? 'Boshqa')
  const [method, setMethod] = useState<'cash' | 'card'>(a.method === 'card' ? 'card' : 'cash')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ran = useRef(false)
  const found = useMemo(() => (a.kind === 'price' ? match(ps, a.name ?? '') : a.kind === 'debt' ? match(cs, a.name ?? '') : { list: [], exact: false }), [ps, cs, a])

  useEffect(() => {
    if (mode === 'off') return
    if (a.kind === 'price') api.products(shop.id).then((l) => { setPs(l); setPick(match(l, a.name ?? '').list[0]?.id ?? ''); setReady(true) }).catch((e) => setErr(errText(e)))
    if (a.kind === 'debt') api.contacts(shop.id, 'customer').then((l) => { setCs(l); setPick(match(l, a.name ?? '').list[0]?.id ?? ''); setReady(true) }).catch((e) => setErr(errText(e)))
  }, [shop.id])

  const n = parseMoney(sum), p = ps.find((x) => x.id === pick), c = cs.find((x) => x.id === pick)
  async function run() {
    if (busy) return
    setErr('')
    if (!n) return setErr('Summani yozing')
    setBusy(true)
    try {
      let what: string
      if (a.kind === 'price') {
        if (!p) throw new Error('Tovarni tanlang')
        if (usdSell(p)) throw new Error("Bu tovar narxi dollarda. Mahsulotlar bo'limida o'zgartiring")
        await api.saveProduct(shop.id, { id: p.id, name: p.name, sell_price: n }); what = `Narx: ${p.name} ${money(p.sell_price)} → ${money(n)} so'm`
      } else if (a.kind === 'debt') {
        if (!c) throw new Error('Mijozni tanlang')
        if (n > c.balance) throw new Error(`Qarzi ${money(Math.max(0, c.balance))} so'm, bundan ko'p yozib bo'lmaydi`)
        await api.payDebt(shop.id, c.id, n, method); what = `Qarz to'lovi: ${c.name} ${money(n)} so'm (${method === 'cash' ? 'naqd' : 'karta'})`
      } else {
        await api.addExpense(shop.id, n, cat, a.note?.slice(0, 200) || null, true); what = `Xarajat: ${cat}, ${money(n)} so'm`
      }
      await api.aiLog(shop.id, what, user.name).catch(() => {})
      window.dispatchEvent(new Event('ombor-sold')); onDone(what)
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  // "O'zi qiladi": faqat aniq tushunilgan, yozib yuborilgan buyruq
  useEffect(() => { if (ready && !ran.current && safe && mode === 'auto' && a.kind !== 'order' && n > 0 && (a.kind === 'exp' || found.exact)) { ran.current = true; onAuto(); void run() } }, [ready])

  if (mode === 'off') return <div className="rv-err">Bu ish sizga o'chirilgan. {role === 'owner' ? "Sozlamalar → AI yordamchi bo'limida yoqing." : "Do'kon egasidan so'rang."}</div>
  if (a.kind === 'order') return <Order />
  if (!ready) return <div className="rv-load">{err || 'Tekshirilmoqda…'}</div>
  const T = { price: ['tag', "Narx o'zgartirish"], exp: ['wallet', 'Xarajat yozish'], debt: ['book', "Qarz to'lovi"] }[a.kind]
  const opts = (a.kind === 'price' ? (found.list.length ? found.list : ps) : (found.list.length ? found.list : cs)) as (Product | Contact)[]
  return (
    <div className="rv">
      <div className="rv-h"><Icon name={T[0]} size={17} /><b>{T[1]}</b></div>
      <div className="pad" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
        {a.kind === 'exp'
          ? <div className="lb">Nima uchun<Picker value={cat} title="Xarajat turi" onChange={setCat} options={EXP_CATS.map((x) => ({ value: x, label: x }))} /></div>
          : <div className="lb">{a.kind === 'price' ? 'Tovar' : 'Mijoz'}<Picker value={pick} title={a.kind === 'price' ? 'Qaysi tovar' : 'Qaysi mijoz'} onChange={setPick} empty="Topilmadi"
              options={opts.map((x) => ({ value: x.id, label: x.name + ('size' in x && x.size ? ' ' + x.size : ''), hint: 'balance' in x ? `qarzi ${money(Math.max(0, x.balance))}` : `${money(x.sell_price)} so'm` }))} /></div>}
        <label className="lb">{a.kind === 'price' ? 'Yangi sotuv narxi' : 'Summa'}<input className="fld num" inputMode="numeric" value={sum} onChange={(e) => setSum(parseMoney(e.target.value) ? money(parseMoney(e.target.value)) : '')} placeholder="0" /></label>
        {a.kind === 'price' && p && role === 'owner' && n > 0 && n < p.buy_price && <span className="rv-hint">Diqqat: kelish narxi {money(p.buy_price)}, bu narx undan past</span>}
        {a.kind === 'debt' && <div className="tabs">{(['cash', 'card'] as const).map((k) => <button key={k} type="button" className={method === k ? 'on' : ''} onClick={() => setMethod(k)}>{k === 'cash' ? 'Naqd' : 'Karta'}</button>)}</div>}
        {err && <div className="rv-err">{err}</div>}
        <button className="btn ok wide" disabled={busy || !n || (a.kind !== 'exp' && !pick)} onClick={run}><Icon name="check" size={18} />{busy ? 'Saqlanmoqda…' : 'Tasdiqlash'}</button>
      </div>
    </div>
  )
}

// Buyurtma ro'yxati: 14 kunlik sotuvga qarab, yana 14 kunga yetadigan qilib
function Order() {
  const { shop } = useShop()
  const [st, setSt] = useState<ProductStat[] | null>(null)
  const [ok, setOk] = useState(false)
  useEffect(() => { api.productStats(shop.id, 14).then(setSt).catch(() => setSt([])) }, [shop.id])
  if (!st) return <div className="rv-load">Hisoblanmoqda…</div>
  const list = st.map((p) => ({ p, need: Math.ceil(Math.max(p.sold, p.min_stock * 2) - Math.max(0, p.stock)) })).filter((x) => x.need > 0 && (x.p.stock <= x.p.min_stock || x.p.stock < x.p.sold / 2)).sort((a, b) => b.p.sold - a.p.sold).slice(0, 30)
  if (!list.length) return <div className="rv-load">Hozir buyurtma qilinadigan tovar yo'q</div>
  const text = `Buyurtma (${shop.name}):\n` + list.map((x) => `${x.p.name}: ${qty(x.need, x.p.unit)}`).join('\n')
  const send = async () => {
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); setOk(true) } } catch { /* bekor qilindi */ }
  }
  return (
    <div className="rv">
      <div className="rv-h"><Icon name="list" size={17} /><b>Buyurtma ro'yxati</b><span className="num">{list.length} ta tovar</span></div>
      <div className="ai-list" style={{ padding: 12 }}>{list.map(({ p, need }) => <div key={p.id}><span><b>{p.name}</b><small className="num">{qty(p.stock, p.unit)} qoldi · 14 kunda {qty(p.sold)} sotildi</small></span><em className="num">{qty(need, p.unit)}</em></div>)}</div>
      <div className="rv-f2"><button className="btn ok" onClick={send}><Icon name={ok ? 'check' : 'send'} size={18} />{ok ? 'Nusxa olindi' : "Ta'minotchiga yuborish"}</button></div>
    </div>
  )
}

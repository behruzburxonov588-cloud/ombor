import { useState } from 'react'
import { api, errText } from '../lib/api'
import type { ReturnDone, Sale } from '../lib/types'
import { money, parseNum, qty } from '../lib/format'
import { paysOf } from '../lib/pay'
import { Sheet } from './Sheet'
import { Icon } from './Icon'
import { useToast } from './Toast'

const r3 = (n: number) => Math.round(n * 1000) / 1000

/** Chekdan qaytarish: qaysi tovar va nechta. Pul qayerdan qaytishi bosishdan oldin ko'rinadi */
export function ReturnSheet({ sale, onClose, onDone }: { sale: Sale; onClose: () => void; onDone: () => void }) {
  const toast = useToast(), rows = sale.items.filter((i) => i.qty > 0 && i.id != null)
  const [n, setN] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [done, setDone] = useState<ReturnDone | null>(null)
  const at = (id: string) => (n[id]?.trim() ? parseNum(n[id]) : 0)
  const set = (id: string, max: number, v: number) => setN((x) => ({ ...x, [id]: v > 0 ? String(Math.min(max, r3(v))).replace('.', ',') : '' }))
  const bad = rows.some((i) => { const v = at(i.id!); return !(v >= 0) || v > i.qty || (i.unit === 'dona' && v % 1 !== 0) })
  const pick = rows.filter((i) => at(i.id!) > 0), all = !bad && rows.length > 0 && rows.every((i) => at(i.id!) === i.qty)
  // Hisob bazadagi bilan bir xil tartibda: avval qarzdan, keyin naqd, oxirida karta
  const p = paysOf(sale), sum = all ? sale.total : pick.reduce((a, i) => a + (at(i.id!) === i.qty ? i.total : Math.round(i.total * at(i.id!) / i.qty)), 0)
  const debt = Math.min(sum, p.debt), cash = Math.min(sum - debt, p.cash), card = sum - debt - cash

  async function go() {
    if (busy || bad || !pick.length) return
    setBusy(true)
    try {
      setDone(all ? { amount: sale.total, ...p, refund: (await api.returnSale(sale.id)).refund, full: true } : await api.returnItems(sale.id, pick.map((i) => ({ id: i.id!, qty: at(i.id!) }))))
      window.dispatchEvent(new Event('ombor-sold'))
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  if (done) {
    const give = done.cash + done.refund
    return (
      <Sheet title="Qaytarildi" sub={`Chek #${sale.number}, ${money(done.amount)} so'mlik tovar omborga qaytdi`} onClose={onDone} foot={<button className="btn" onClick={onDone}>Tushunarli</button>}>
        <div className="rt-sum num">
          {give > 0 && <div className="big"><span>Mijozga naqd bering</span><b>{money(give)} so'm</b></div>}
          {done.card > 0 && <div className="big"><span>Kartasiga qaytaring</span><b>{money(done.card)} so'm</b></div>}
          {done.debt - done.refund > 0 && <div><span>Qarzidan ayirildi</span><b>{money(done.debt - done.refund)} so'm</b></div>}
          {!give && !done.card && <p className="ask-t">Pul berish shart emas: summa mijoz qarzidan ayirildi.</p>}
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={`Chek #${sale.number} dan qaytarish`} sub="Qaytgan tovarni va sonini belgilang" onClose={onClose}
      foot={<button className="btn danger" disabled={busy || bad || !pick.length} onClick={go}>{busy ? 'Qaytarilmoqda…' : !pick.length ? 'Tovarni tanlang' : all ? "Chekni to'liq qaytarish" : `Qaytarish: ${money(sum)} so'm`}</button>}>
      {rows.length > 1 && <button type="button" className="btn soft rt-all" onClick={() => setN(all ? {} : Object.fromEntries(rows.map((i) => [i.id!, String(i.qty).replace('.', ',')])))}>{all ? 'Tanlovni tozalash' : 'Hammasini tanlash'}</button>}
      <div className="rt-l">{rows.map((i) => { const v = at(i.id!), step = i.unit === 'dona' || i.qty >= 1 ? 1 : i.qty; return (
        <div key={i.id} className={'rt-r' + (v > 0 ? ' on' : '')}>
          <span className="rt-n"><b>{i.name}</b><small className="num">{qty(i.qty, i.unit)}, {money(i.total)} so'm</small></span>
          <span className="rt-q">
            <button type="button" className="qb" aria-label={i.name + ': kamaytirish'} disabled={!(v > 0)} onClick={() => set(i.id!, i.qty, v - step)}><Icon name="minus" size={18} /></button>
            <input className="fld num" inputMode="decimal" aria-label={i.name + ': qaytarish soni'} placeholder="0" value={n[i.id!] ?? ''} onChange={(e) => setN({ ...n, [i.id!]: e.target.value })} />
            <button type="button" className="qb" aria-label={i.name + ": ko'paytirish"} disabled={v >= i.qty} onClick={() => set(i.id!, i.qty, v + step)}><Icon name="plus" size={18} /></button>
          </span>
        </div>) })}</div>
      {bad ? <p className="rt-bad" role="alert">Son chekdagidan ko'p yoki noto'g'ri yozilgan</p> : sum > 0 && <div className="rt-sum num">
        {debt > 0 && <div><span>Mijoz qarzidan ayiriladi</span><b>{money(debt)}</b></div>}
        {cash > 0 && <div><span>Naqd qaytariladi</span><b>{money(cash)}</b></div>}
        {card > 0 && <div><span>Kartaga qaytariladi</span><b>{money(card)}</b></div>}
        {debt > 0 && <small>Mijoz bu qarzni to'lab bo'lgan bo'lsa, ortig'i naqd qaytariladi. Aniq summa keyingi oynada chiqadi.</small>}
      </div>}
    </Sheet>
  )
}

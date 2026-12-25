import { useEffect, useState } from 'react'
import { api, errText } from '../lib/api'
import type { Sale } from '../lib/types'
import { money, timeOf } from '../lib/format'
import { useShop } from '../session'
import { SaleHeader } from '../components/SaleTabs'
import { printSale, ReceiptView, receiptHtml } from '../components/Receipt'
import { Stat } from '../components/Stat'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { paysOf } from '../lib/pay'
import type { Pays } from '../lib/types'

const PAY: Record<string, [string, string]> = { cash: ['Naqd', 'ok'], card: ['Karta', 'info'], debt: ['Qarz', 'bad'], mix: ['Aralash', 'warn'] }
const dayStr = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }
const today = () => dayStr(0)

export function Receipts() {
  const { shop } = useShop()
  const [day, setDay] = useState(today())
  const [list, setList] = useState<Sale[]>([])
  const [open, setOpen] = useState<Sale | null>(null)
  const [err, setErr] = useState('')
  const [key, setKey] = useState(0)
  const toast = useToast()
  useEffect(() => { api.sales(shop.id, day).then(setList).catch((e) => setErr(errText(e))) }, [shop.id, day, key])
  const ok = list.filter((s) => !s.returned_at)
  const sum = ok.reduce((a, s) => a + s.total, 0)
  const by = (m: keyof Pays) => ok.reduce((a, s) => a + paysOf(s)[m], 0)
  async function giveBack(s: Sale) {
    const p = paysOf(s), back = [p.cash && `naqd ${money(p.cash)}`, p.card && `karta ${money(p.card)}`].filter(Boolean).join(', ')
    if (!confirm(`Chek #${s.number} to'liq qaytarilsinmi? Tovarlar omborga qaytadi${p.debt ? ', mijoz qarzi kamayadi' : ''}${s.bonus_used || s.bonus_earned ? ', bonus joyiga qaytadi' : ''}.${back ? ` Mijozga pulini o'zingiz bering: ${back} so'm.` : ' Mijoz oldindan pul bergan bo\'lsa, uni ham qaytaring.'}`)) return
    try { const r = await api.returnSale(s.id); toast(r.refund > 0 ? `Chek qaytarildi. Qarzga to'lagan pulidan ${money(r.refund)} so'mni ham qaytaring` : 'Chek qaytarildi'); setOpen(null); setKey((k) => k + 1) } catch (e) { toast(errText(e), 'err') }
  }

  return (
    <>
      <SaleHeader refreshKey={key} />
      <div className="toolbar">
        <button className={'chip' + (day === dayStr(0) ? ' on' : '')} onClick={() => setDay(dayStr(0))}>Bugun</button>
        <button className={'chip' + (day === dayStr(1) ? ' on' : '')} onClick={() => setDay(dayStr(1))}>Kecha</button>
        <input type="date" className="fld" style={{ width: 190, minHeight: 44 }} value={day} max={dayStr(0)} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Boshqa sana" />
      </div>
      <div className="stats">
        <Stat icon="chart" label="Jami savdo" value={money(sum)} sub={`${ok.length} ta chek`} />
        <Stat icon="cash" tone="teal" label="Naqd" value={money(by('cash'))} />
        <Stat icon="card" label="Karta" value={money(by('card'))} />
        <Stat icon="book" tone={by('debt') ? 'red' : 'gold'} label="Qarzga" value={money(by('debt'))} />
      </div>
      {err && <div className="banner err">{err}</div>}
      <div className="card scroll-x">
        {!list.length ? <div className="empty"><Icon name="printer" size={32} />Bu kunda sotuv yo'q</div> : (
          <table className="tbl stack">
            <thead><tr><th>Chek</th><th>Vaqt</th><th>Tovarlar</th><th>Mijoz</th><th>To'lov</th><th style={{ textAlign: 'right' }}>Summa</th><th /></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} style={s.returned_at ? { opacity: 0.55 } : {}}>
                  <td className="c-top"><b>#{s.number}</b></td>
                  <td className="num c-top muted">{timeOf(s.created_at)}</td>
                  <td className="c-main" style={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.items.map((i) => i.name).join(', ')}</td>
                  <td className={s.contact_name ? '' : 'c-hide'}>{s.contact_name ?? '—'}</td>
                  <td>{s.returned_at ? <span className="tag bad">Qaytarilgan</span> : <span className={'tag ' + PAY[s.pay_method][1]}>{PAY[s.pay_method][0]}</span>}</td>
                  <td className="num c-end" style={{ textAlign: 'right', fontWeight: 700 }}>{money(s.total)}</td>
                  <td><span className="row-acts">
                    <button className="btn soft" style={{ minHeight: 36 }} onClick={() => setOpen(s)}>Ochish</button>
                    <button className="btn sec" style={{ minHeight: 36 }} onClick={() => printSale(s, shop)} aria-label="Chop etish" title="Chekni chiqarish"><Icon name="printer" size={18} /></button>
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && (
        <div className="modal-wrap" onClick={() => setOpen(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Chek #${open.number}`}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><h2>Chek #{open.number}</h2><button className="qb" aria-label="Yopish" onClick={() => setOpen(null)}><Icon name="x" size={16} /></button></div>
            <ReceiptView html={receiptHtml(open, shop)} />
            <button className="btn wide" onClick={() => printSale(open, shop)}><Icon name="printer" />Chekni chiqarish</button>
            {open.returned_at ? <div className="banner err">Bu chek qaytarilgan</div> : <button className="btn danger wide" onClick={() => giveBack(open)}>Chekni qaytarish (vozvrat)</button>}
          </div>
        </div>
      )}
    </>
  )
}

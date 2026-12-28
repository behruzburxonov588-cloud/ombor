import { useCallback, useEffect, useState } from 'react'
import { api, errText } from '../lib/api'
import type { Sale } from '../lib/types'
import { dateOf, money, timeOf } from '../lib/format'
import { useShop } from '../session'
import { SaleHeader } from '../components/SaleTabs'
import { printSale, ReceiptView, receiptHtml } from '../components/Receipt'
import { Stat } from '../components/Stat'
import { DatePick } from '../components/DateField'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { paysOf } from '../lib/pay'
import type { Pays } from '../lib/types'
import { ReturnSheet } from '../components/ReturnSheet'
import { ExchangeSheet } from '../components/ExchangeSheet'
import { useSearchParams } from 'react-router-dom'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { useFresh } from '../lib/fresh'
import { beep, useScanner } from '../lib/scanner'

const PAY: Record<string, [string, string]> = { cash: ['Naqd', 'ok'], card: ['Karta', 'info'], debt: ['Qarz', 'bad'], mix: ['Aralash', 'warn'] }
const dayStr = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }
const today = () => dayStr(0)

export function Receipts() {
  const { shop } = useShop()
  const [day, setDay] = useState(today())
  const [list, setList] = useState<Sale[] | null>(null)
  const [q, setQ] = useState(''), [found, setFound] = useState<Sale[] | null>(null), [back, setBack] = useState<Sale | null>(null), [swap, setSwap] = useState<Sale | null>(null), [qs, setQs] = useSearchParams(), chek = qs.get('chek')
  const [open, setOpen] = useState<Sale | null>(null)
  const [err, setErr] = useState('')
  const [key, setKey] = useState(0)
  const toast = useToast()
  // Sana tez almashtirilsa, kechikib kelgan eski javob yangisini bosib ketmaydi
  useEffect(() => {
    let off = false; setErr('')
    api.sales(shop.id, day).then((l) => { if (!off) setList(l) }).catch((e) => { if (!off) { setList([]); setErr(errText(e)) } })
    return () => { off = true }
  }, [shop.id, day, key])
  useFresh(() => { api.sales(shop.id, day).then(setList).catch(() => {}) })
  const s0 = q.trim()
  useEffect(() => {
    if (!s0) { setFound(null); return }
    let off = false
    const t = window.setTimeout(() => api.findSales(shop.id, s0).then((l) => { if (!off) setFound(l) }).catch((e) => { if (!off) { setFound([]); setErr(errText(e)) } }), 250)
    return () => { off = true; clearTimeout(t) }
  }, [shop.id, s0, key])
  // Chek pastidagi kod o'qitilsa, chek darhol ochiladi
  const scan = useCallback(async (code: string) => {
    if (!/^chk\d+$/i.test(code.trim())) { beep(false); return toast("Bu chek kodi emas. Chekning pastidagi kodni o'qiting", 'err') }
    try { const l = await api.findSales(shop.id, code); beep(!!l.length); if (l.length) setOpen(l[0]); else toast('Bunday chek topilmadi', 'err') } catch (e) { toast(errText(e), 'err') }
  }, [shop.id, toast])
  useScanner(scan, !open && !back && !swap)
  // Onlayn buyurtmadan kelinganda o'sha savdoning cheki ochiladi
  useEffect(() => { if (!chek) return; setQs({}, { replace: true }); void scan('CHK' + chek) }, [chek, setQs, scan])
  const rows = s0 ? found : list
  const ok = (list ?? []).filter((s) => !s.returned_at)
  const sum = ok.reduce((a, s) => a + s.total, 0)
  const by = (m: keyof Pays) => ok.reduce((a, s) => a + paysOf(s)[m], 0)
  return (
    <>
      <SaleHeader refreshKey={key} />
      <div className="toolbar">
        <span className="search grow"><Icon name="search" /><input className="fld" placeholder="Chek raqami yoki mijoz ismi" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && /^chk\d+$/i.test(s0)) { setQ(''); void scan(s0) } }} aria-label="Chek qidirish" /></span>
        {!s0 && <>
        <button className={'chip' + (day === dayStr(0) ? ' on' : '')} onClick={() => setDay(dayStr(0))}>Bugun</button>
        <button className={'chip' + (day === dayStr(1) ? ' on' : '')} onClick={() => setDay(dayStr(1))}>Kecha</button>
        <span className="rc-day"><DatePick label="Boshqa sana" max={dayStr(0)} value={day} onChange={setDay} /></span>
        </>}
      </div>
      {!s0 && <div className="stats">
        <Stat icon="chart" label="Jami savdo" value={money(sum)} sub={`${ok.length} ta chek`} />
        <Stat icon="cash" tone="teal" label="Naqd" value={money(by('cash'))} />
        <Stat icon="card" label="Karta" value={money(by('card'))} />
        <Stat icon="book" tone={by('debt') ? 'red' : 'gold'} label="Qarzga" value={money(by('debt'))} />
      </div>}
      {err && <div className="banner err">{err}</div>}
      <div className="card scroll-x">
        {!rows ? <div className="skel" style={{ height: 180, margin: 16 }} /> : !rows.length ? <Empty icon="printer" title={s0 ? 'Chek topilmadi' : "Bu kunda sotuv yo'q"} text={s0 ? "Chek raqamini yoki mijoz ismini yozing. Chekdagi kodni skaner bilan o'qitsangiz ham bo'ladi." : undefined} /> : (
          <table className="tbl stack">
            <thead><tr><th>Chek</th><th>{s0 ? 'Sana' : 'Vaqt'}</th><th>Tovarlar</th><th>Mijoz</th><th>To'lov</th><th style={{ textAlign: 'right' }}>Summa</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} style={s.returned_at ? { opacity: 0.55 } : {}}>
                  <td className="c-top"><b>#{s.number}</b></td>
                  <td className="num c-top muted">{s0 ? dateOf(s.created_at) + ' ' : ''}{timeOf(s.created_at)}</td>
                  <td className="c-main" style={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(s.items.some((i) => i.qty > 0) ? s.items.filter((i) => i.qty > 0) : s.items).map((i) => i.name).join(', ')}</td>
                  <td className={s.contact_name ? '' : 'c-hide'}>{s.contact_name ?? '—'}</td>
                  <td>{s.returned_at ? <span className="tag bad">Qaytarilgan</span> : <span className={'tag ' + PAY[s.pay_method][1]}>{PAY[s.pay_method][0]}</span>}{!s.returned_at && !!s.returns?.length && <span className="tag warn" style={{ marginLeft: 6 }}>Qisman qaytgan</span>}</td>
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
      {open && !back && !swap && (
        <Sheet title={`Chek #${open.number}`} sub={`${dateOf(open.created_at)} ${timeOf(open.created_at)}`} onClose={() => setOpen(null)}
          foot={<>{!open.returned_at && <button className="btn danger" onClick={() => setBack(open)}><Icon name="undo" size={18} />Qaytarish</button>}{!open.returned_at && <button className="btn sec" onClick={() => setSwap(open)}><Icon name="swap" size={18} />Almashtirish</button>}<button className="btn" onClick={() => printSale(open, shop)}><Icon name="printer" size={18} />Chekni chiqarish</button></>}>
          {open.returned_at && <div className="banner err">Bu chek {dateOf(open.returned_at)} kuni to'liq qaytarilgan</div>}
          <ReceiptView html={receiptHtml(open, shop)} />
        </Sheet>
      )}
      {swap && <ExchangeSheet sale={swap} onClose={() => setSwap(null)} onDone={() => { setSwap(null); setOpen(null); setKey((k) => k + 1) }} />}
      {back && <ReturnSheet sale={back} onClose={() => setBack(null)} onDone={() => { setBack(null); setOpen(null); setKey((k) => k + 1) }} />}
    </>
  )
}

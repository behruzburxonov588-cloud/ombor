import { useEffect, useMemo, useRef, useState } from 'react'
import { api, errText } from '../lib/api'
import type { ExchangeDone, Product, Sale } from '../lib/types'
import { money, parseNum, qty } from '../lib/format'
import { paysOf } from '../lib/pay'
import { lineSum, r3 } from '../lib/cart'
import { resolveScan } from '../lib/barcode'
import { beep, useScanner } from '../lib/scanner'
import { useShop } from '../session'
import { Sheet } from './Sheet'
import { Icon } from './Icon'
import { Thumb } from './Thumb'
import { addDays } from './DueField'
import { printSale } from './Receipt'
import { useToast } from './Toast'

const full = (p: Product) => p.name + (p.size ? ' ' + p.size : '') + (p.color ? ', ' + p.color : '')
const txt = (n: number) => String(r3(n)).replace('.', ',')
const bads = (t: string, max: number, unit: string) => { const v = parseNum(t); return !(v > 0) || v > max || (unit === 'dona' && v % 1 !== 0) }
function Count({ name, t, max, unit, set }: { name: string; t: string; max: number; unit: string; set: (t: string) => void }) {
  const v = t.trim() ? parseNum(t) : 0, step = unit === 'dona' || max >= 1 ? 1 : max
  return <span className="rt-q"><button type="button" className="qb" aria-label={name + ': kamaytirish'} disabled={!(v > 0)} onClick={() => set(v - step > 0 ? txt(v - step) : '')}><Icon name="minus" size={18} /></button>
    <input className="fld num" inputMode="decimal" aria-label={name + ': soni'} placeholder="0" value={t} onChange={(e) => set(e.target.value)} />
    <button type="button" className="qb" aria-label={name + ": ko'paytirish"} disabled={v >= max} onClick={() => set(txt(Math.min(max, (v || 0) + step)))}><Icon name="plus" size={18} /></button></span>
}

/** Almashtirish: qaytgan tovar omborga kiradi, yangisi chiqadi, faqat farqi olinadi yoki beriladi */
export function ExchangeSheet({ sale, onClose, onDone }: { sale: Sale; onClose: () => void; onDone: () => void }) {
  const { shop } = useShop(), toast = useToast(), rows = sale.items.filter((i) => i.qty > 0 && i.id != null)
  const [items, setItems] = useState<Product[] | null>(null), [n, setN] = useState<Record<string, string>>(() => rows.length === 1 && rows[0].qty === 1 ? { [rows[0].id!]: '1' } : {}), [q, setQ] = useState(''), [take, setTake] = useState<{ p: Product; t: string }[]>([])
  const [m, setM] = useState<'cash' | 'card' | 'debt'>('cash'), [bad, setBad] = useState(false), [busy, setBusy] = useState(false), lock = useRef(false), [done, setDone] = useState<ExchangeDone | null>(null)
  useEffect(() => { let on = true; api.products(shop.id).then((l) => { if (on) setItems(l) }).catch((e) => { if (on) { setItems([]); toast(errText(e), 'err') } }); return () => { on = false } }, [shop.id, toast])
  const at = (id: string) => (n[id]?.trim() ? parseNum(n[id]) : 0), back = rows.filter((i) => n[i.id!]?.trim()), wrong = back.some((i) => bads(n[i.id!], i.qty, i.unit)) || take.some((x) => bads(x.t, x.p.stock, x.p.unit))
  const add = (p: Product, k = 1) => { setQ(''); if (p.stock <= 0) return toast(`${full(p)} omborda qolmagan`, 'err'); setTake((l) => l.some((x) => x.p.id === p.id) ? l.map((x) => x.p.id === p.id ? { ...x, t: txt(Math.min(p.stock, (parseNum(x.t) || 0) + k)) } : x) : [...l, { p, t: txt(Math.min(p.stock, k)) }]) }
  useScanner((code) => { const r = resolveScan(code, items ?? []); beep(!!r); if (r) add(r.product, r.qty ?? 1); else toast('Bu kod topilmadi', 'err') }, !done)
  const s = q.trim().toLowerCase(), found = useMemo(() => { const w = s.split(/\s+/); return s ? (items ?? []).filter((p) => { const f = full(p).toLowerCase(); return w.every((x) => f.includes(x)) || p.barcode === s }).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0)).slice(0, 6) : [] }, [items, s])
  // Hisob bazadagi bilan bir xil: qaytgan pul yangi chekka o'tadi, ortgani avval qarzdan, keyin naqd, oxirida kartadan
  const old = back.length && !wrong ? (rows.every((i) => at(i.id!) === i.qty) ? sale.total : back.reduce((a, i) => a + (at(i.id!) === i.qty ? i.total : Math.round(i.total * at(i.id!) / i.qty)), 0)) : 0
  const next = wrong ? 0 : take.reduce((a, x) => a + lineSum({ qty: parseNum(x.t), price: x.p.sell_price }), 0), diff = next - old, p = paysOf(sale), debt = Math.min(old, p.debt), cash = Math.min(old - debt, p.cash), ready = back.length > 0 && take.length > 0 && !wrong
  const offDebt = Math.min(Math.max(0, -diff), debt), offCash = Math.min(Math.max(0, -diff) - offDebt, cash), offCard = Math.max(0, -diff) - offDebt - offCash

  async function go() {
    if (lock.current || !ready) return
    lock.current = true; setBusy(true)
    try {
      setDone(await api.exchange(sale.id, back.map((i) => ({ id: i.id!, qty: at(i.id!) })), take.map((x) => ({ product: x.p, qty: parseNum(x.t), price: x.p.sell_price })), m, diff > 0 && m === 'debt' ? addDays(30) : null, bad))
      window.dispatchEvent(new Event('ombor-sold'))
    } catch (e) { lock.current = false; toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function print() { try { const x = (await api.findSales(shop.id, String(done!.number))).find((y) => y.id === done!.sale); if (x) printSale(x, shop); else toast('Chek topilmadi', 'err') } catch (e) { toast(errText(e), 'err') } }
  if (done) return <Sheet title="Almashtirildi" sub={`Yangi chek #${done.number}, ${money(done.total)} so'm`} onClose={onDone} foot={<><button className="btn sec" onClick={print}><Icon name="printer" size={18} />Yangi chekni chiqarish</button><button className="btn" onClick={onDone}>Tayyor</button></>}>
    <div className="rt-sum num">
      {done.pay > 0 && <div className="big"><span>{m === 'debt' ? 'Mijoz qarziga yozildi' : m === 'card' ? 'Mijozdan kartadan oling' : 'Mijozdan naqd oling'}</span><b>{money(done.pay)} so'm</b></div>}
      {done.cash > 0 && <div className="big"><span>Mijozga naqd bering</span><b>{money(done.cash)} so'm</b></div>}
      {done.card > 0 && <div className="big"><span>Kartasiga qaytaring</span><b>{money(done.card)} so'm</b></div>}
      {done.debt > 0 && <div><span>Qarzidan ayirildi</span><b>{money(done.debt)} so'm</b></div>}
      {!done.pay && !done.cash && !done.card && !done.debt && <p className="ask-t">Narxi teng: pul olinmaydi va berilmaydi.</p>}
    </div></Sheet>
  return <Sheet title={`Chek #${sale.number}: almashtirish`} sub="Nima qaytdi va o'rniga nima berilishini belgilang" onClose={onClose}
    foot={<button className="btn" disabled={busy || !ready} onClick={go}>{busy ? 'Yozilmoqda…' : !back.length ? 'Qaytgan tovarni belgilang' : !take.length ? "O'rniga beriladiganini tanlang" : diff > 0 ? `Almashtirish, mijoz ${money(diff)} so'm qo'shadi` : diff < 0 ? `Almashtirish, ${money(-diff)} so'm qaytadi` : 'Almashtirish'}</button>}>
    <section className="ex-s"><h3>Mijoz qaytardi</h3><div className="rt-l">{rows.map((i) => <div key={i.id} className={'rt-r' + (at(i.id!) > 0 ? ' on' : '')}><span className="rt-n"><b>{i.name}</b><small className="num">{qty(i.qty, i.unit)}, {money(i.total)} so'm</small></span><Count name={i.name} t={n[i.id!] ?? ''} max={i.qty} unit={i.unit} set={(t) => setN({ ...n, [i.id!]: t })} /></div>)}</div>
      {back.length > 0 && <label className="sw-row"><span className="sw"><input type="checkbox" checked={bad} onChange={(e) => setBad(e.target.checked)} /><i /></span><span><b>Qaytgan tovar buzilgan</b><small>Sotuvga qo'yilmaydi, chiqimga yoziladi</small></span></label>}</section>
    <section className="ex-s"><h3>O'rniga oladi</h3>
      {take.length > 0 && <div className="rt-l">{take.map((x) => <div key={x.p.id} className="rt-r get"><span className="rt-n"><b>{full(x.p)}</b><small className="num">{money(x.p.sell_price)} so'm, omborda {qty(x.p.stock, x.p.unit)}</small></span><Count name={full(x.p)} t={x.t} max={x.p.stock} unit={x.p.unit} set={(t) => setTake(t ? take.map((y) => y === x ? { ...x, t } : y) : take.filter((y) => y !== x))} /></div>)}</div>}
      <div className="search"><Icon name="search" /><input className="fld" data-scan="1" placeholder={take.length ? "Yana tovar qo'shish" : 'Tovar nomi yoki shtrix-kod'} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && found.length) { e.preventDefault(); add(found[0]) } }} aria-label="Yangi tovarni qidirish" /></div>
      {s && <div className="so-l">{found.map((x) => <button type="button" key={x.id} disabled={x.stock <= 0} onClick={() => add(x)}><Thumb p={x} size={40} /><span><b>{full(x)}</b><small className="num">{x.stock > 0 ? `${money(x.sell_price)} so'm, omborda ${qty(x.stock, x.unit)}` : 'Qolmagan'}</small></span>{x.stock > 0 && <Icon name="plus" size={18} />}</button>)}{!found.length && <p className="muted">{items ? 'Topilmadi' : 'Yuklanmoqda…'}</p>}</div>}</section>
    {wrong && <p className="rt-bad" role="alert">Son chekdagidan yoki ombordagidan ko'p, yoki noto'g'ri yozilgan</p>}
    {ready && <div className="rt-sum num"><div><span>Qaytgan tovar</span><b>{money(old)}</b></div><div><span>Yangi tovar</span><b>{money(next)}</b></div>
      <div className="big"><span>{diff > 0 ? "Mijoz qo'shadi" : diff < 0 ? 'Mijozga qaytadi' : "Farqi yo'q"}</span><b>{money(Math.abs(diff))} so'm</b></div>
      {diff < 0 && <small>{[offDebt && `qarzidan ${money(offDebt)}`, offCash && `naqd ${money(offCash)}`, offCard && `kartasiga ${money(offCard)}`].filter(Boolean).join(', ')}{offDebt > 0 && ". Qarzini to'lab bo'lgan bo'lsa, ortig'i naqd qaytadi"}</small>}</div>}
    {ready && diff > 0 && <div className="lb">Farqini qanday to'laydi<div className="seg-chips">{([['cash', 'Naqd'], ['card', 'Karta'], ...(sale.contact_id ? [['debt', 'Qarzga, 30 kun']] : [])] as [typeof m, string][]).map(([k, t]) => <button type="button" key={k} className={'chip' + (m === k ? ' on' : '')} aria-pressed={m === k} onClick={() => setM(k)}>{t}</button>)}</div></div>}
  </Sheet>
}

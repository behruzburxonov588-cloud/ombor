import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { DayRow, ProfitItem } from '../lib/types'
import { money, qty } from '../lib/format'
import { downloadXlsx } from '../lib/xlsx'
import { downloadPdf } from '../lib/pdf'
import { useShop } from '../session'
import { PageHead } from '../components/PageHead'
import { daysOf, usePeriod } from '../components/PeriodBar'
import { BarChart, Share } from '../components/Chart'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { useToast } from '../components/Toast'

const MO = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']
type Num = Exclude<keyof DayRow, 'day'>
const dm = (s: string) => s.split('-').reverse().join('.')
const useDays = (shopId: string, from: Date, to: Date) => {
  const [rows, setRows] = useState<DayRow[] | null>(null), [err, setErr] = useState('')
  useEffect(() => { let on = true; setErr(''); setRows(null); api.dayReport(shopId, from, to).then((r) => on && setRows(r)).catch((e) => on && setErr(errText(e))); return () => { on = false } }, [shopId, from, to])
  return { rows, err }
}
const total = (rows: DayRow[], k: Num) => rows.reduce((a, r) => a + (r[k] ?? 0), 0)
/** Uzoq davr oyma-oy, qisqasi kunma-kun */
function bars(rows: DayRow[], a: string, b: string, val: (r: DayRow) => number) {
  const by = new Map(rows.map((r) => [r.day, r])), all = daysOf(a, b)
  if (all.length <= 62) return all.map((d) => { const r = by.get(d); return { key: d, label: String(+d.slice(8)) + '.' + d.slice(5, 7), full: dm(d), value: r ? val(r) : 0, sub: `${r?.checks ?? 0} ta chek` } })
  const m = new Map<string, { v: number; n: number }>()
  for (const d of all) { const k = d.slice(0, 7), x = m.get(k) ?? { v: 0, n: 0 }, r = by.get(d); if (r) { x.v += val(r); x.n += r.checks } m.set(k, x) }
  return [...m].map(([k, x]) => ({ key: k, label: MO[+k.slice(5) - 1], full: `${MO[+k.slice(5) - 1]} ${k.slice(0, 4)}`, value: x.v, sub: `${x.n} ta chek` }))
}

export function Reports() {
  const { shop, role } = useShop(), owner = role === 'owner', toast = useToast()
  const p = usePeriod('week'), { rows, err } = useDays(shop.id, p.from, p.to)
  const [top, setTop] = useState<ProfitItem[]>([])
  const [m, setM] = useState<'revenue' | 'profit' | 'checks'>('revenue')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (!owner) return; let on = true; setTop([]); api.profitReport(shop.id, p.from, p.to).then((r) => on && setTop(r.items)).catch(() => {}); return () => { on = false } }, [shop.id, owner, p.from, p.to])
  const l = useMemo(() => rows ?? [], [rows]), rev = total(l, 'revenue'), n = total(l, 'checks'), profit = total(l, 'profit'), exp = total(l, 'expenses'), loss = total(l, 'loss'), net = profit - exp - loss
  const chart = useMemo(() => bars(l, p.a, p.b, (r) => m === 'profit' ? r.profit ?? 0 : r.revenue), [l, p.a, p.b, m])
  const best = [...top].sort((a, b) => b.revenue - a.revenue)
  const head = ['Sana', 'Savdo', 'Cheklar', 'Naqd', 'Karta', 'Qarzga', 'Chegirma', 'Qaytgan qarz', ...(owner ? ['Foyda', 'Xarajat', 'Chiqim'] : [])]
  const line = (r: DayRow) => [r.revenue, r.checks, r.cash, r.card, r.debt, r.off, r.debt_in, ...(owner ? [r.profit ?? 0, r.expenses ?? 0, r.loss ?? 0] : [])]
  const sums = l.length ? l.map(line).reduce((a, b) => a.map((x, i) => x + b[i])) : []
  const desc = [...l].sort((a, b) => b.day.localeCompare(a.day))
  const stats: [string, string][] = [['Savdo', money(rev)], ['Cheklar', String(n)], ["O'rtacha chek", money(n ? rev / n : 0)], ...(owner ? [['Tovardan foyda', money(profit)], ['Xarajatlar', money(exp)], ['Sof foyda', money(net)]] as [string, string][] : [])]
  function excel() {
    downloadXlsx(`hisobot-${p.a}-${p.b}.xlsx`, [head, ...desc.map((r) => [dm(r.day), ...line(r)]), ['Jami', ...sums], ...(best.length ? [[], ['Tovar', 'Soni', 'Birligi', 'Savdo', 'Tannarx', 'Foyda'], ...best.map((i) => [i.name, i.qty, i.unit, i.revenue, i.cost, i.profit])] : [])]); toast('Excel fayl tayyor')
  }
  async function pdf() {
    setBusy(true)
    try {
      await downloadPdf(`hisobot-${p.a}-${p.b}.pdf`, { title: shop.name + ': hisobot', sub: p.text, stats: stats.map(([k, v]) => [k, k === 'Cheklar' ? v : v + " so'm"]), tables: [
        { title: 'Kunlar', head, w: head.map((_, i) => i ? 1 : 1.15), rows: [...desc.map((r) => [dm(r.day), ...line(r).map(money)]), ['Jami', ...sums.map(money)]] },
        ...(best.length ? [{ title: 'Tovarlar', head: ['Tovar', 'Sotildi', 'Savdo', 'Tannarx', 'Foyda'], w: [3, 1.2, 1.3, 1.3, 1.3], rows: best.map((i) => [i.name, qty(i.qty, i.unit), money(i.revenue), money(i.cost), money(i.profit)]) }] : [])] })
      toast('PDF fayl tayyor')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead title="Hisobotlar" sub={p.text} back="/menyu"><button className="btn sec" disabled={!l.length} onClick={excel}><Icon name="download" size={18} />Excel</button><button className="btn sec" disabled={!l.length || busy} onClick={pdf}><Icon name="file" size={18} />PDF</button></PageHead>
      {p.bar}
      {err && <div className="banner err"><Icon name="alert" />{err}</div>}
      <div className="stats">
        <Stat icon="chart" label="Savdo" value={money(rev)} sub={`${n} ta chek`} />
        <Stat icon="receipt" label="O'rtacha chek" value={money(n ? rev / n : 0)} sub="so'm" />
        {owner && <Stat icon="up" tone="teal" label="Tovardan foyda" value={money(profit)} sub={rev ? `savdoning ${Math.round(profit / rev * 100)}%` : "so'm"} />}
        {owner && <Stat icon="wallet" tone="gold" label="Xarajat va chiqim" value={money(exp + loss)} sub={loss ? `chiqim ${money(loss)}` : "so'm"} />}
        {owner && <Stat icon="trophy" tone={net < 0 ? 'red' : 'teal'} label="Sof foyda" value={(net < 0 ? '−' : '') + money(Math.abs(net))} sub="foyda − xarajat − chiqim" />}
      </div>
      <div className="rp-2">
        <section className="card pad">
          <div className="hm-h"><h2>{m === 'profit' ? 'Foyda' : 'Savdo'}</h2>{owner && <div className="seg2">{([['revenue', 'Savdo'], ['profit', 'Foyda']] as const).map(([k, t]) => <button key={k} aria-pressed={m === k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{t}</button>)}</div>}</div>
          {rows ? <BarChart data={chart} name={m === 'profit' ? 'Foyda' : 'Savdo'} /> : !err && <div className="skel" style={{ height: 240 }} />}
        </section>
        <section className="card pad"><div className="hm-h"><h2>To'lov turlari</h2></div>
          <Share parts={[{ name: 'Naqd pul', value: total(l, 'cash'), tone: 'a' }, { name: 'Plastik karta', value: total(l, 'card'), tone: 'b' }, { name: 'Qarzga', value: total(l, 'debt'), tone: 'c' }]} />
        </section>
      </div>
      {best.length > 0 && <section className="card" style={{ overflow: 'hidden' }}><div className="sec-h"><h2>Eng ko'p sotilgan tovarlar</h2><Link to="/foyda">Foydasi</Link></div>
        {best.slice(0, 8).map((i, k) => <div className="rank" key={i.name + i.unit}><span className="rank-n num">{k + 1}</span><div style={{ flex: 1, minWidth: 0 }}><div className="rk-h"><b>{i.name}</b><b className="num">{money(i.revenue)}</b></div><div className="bar"><i style={{ width: Math.max(2, i.revenue / best[0].revenue * 100) + '%' }} /></div><small className="muted num">{qty(i.qty, i.unit)}, foyda {money(i.profit)}</small></div></div>)}
      </section>}
      {l.length > 0 && <section className="card" style={{ overflow: 'hidden' }}><div className="sec-h"><h2>Kunma-kun</h2></div><div className="scroll-x"><table className="tbl tbl-n"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{desc.map((r) => <tr key={r.day}><td className="num">{dm(r.day)}</td>{line(r).map((v, i) => <td key={i} className="num">{money(v)}</td>)}</tr>)}</tbody>
        <tfoot><tr><td>Jami</td>{sums.map((v, i) => <td key={i} className="num">{money(v)}</td>)}</tr></tfoot></table></div></section>}
    </>
  )
}

/** Kassaga haqiqatan tushgan pul: savdodan va qaytgan qarzdan */
export function Income() {
  const { shop } = useShop(), p = usePeriod('today'), { rows, err } = useDays(shop.id, p.from, p.to)
  const l = useMemo(() => rows ?? [], [rows]), cash = total(l, 'cash'), card = total(l, 'card'), back = total(l, 'debt_in')
  const chart = useMemo(() => bars(l, p.a, p.b, (r) => r.cash + r.card + r.debt_in), [l, p.a, p.b])
  return (
    <>
      <PageHead title="Daromadlar" sub="Kassaga haqiqatan tushgan pul" back="/menyu" />
      {p.bar}
      {err && <div className="banner err"><Icon name="alert" />{err}</div>}
      <div className="stats">
        <Stat icon="wallet" tone="teal" label="Jami tushum" value={money(cash + card + back)} sub={p.text} />
        <Stat icon="cash" label="Savdodan naqd" value={money(cash)} sub="so'm" />
        <Stat icon="card" label="Savdodan karta" value={money(card)} sub="so'm" />
        <Stat icon="handcoin" tone="gold" label="Qaytgan qarzlar" value={money(back)} sub="yangi savdo emas" />
      </div>
      {p.a !== p.b && <section className="card pad"><div className="hm-h"><h2>Tushum</h2></div>{rows ? <BarChart data={chart} name="Tushum" /> : <div className="skel" style={{ height: 240 }} />}</section>}
      <section className="card pad"><div className="hm-h"><h2>Qayerdan tushdi</h2></div><Share parts={[{ name: 'Savdodan naqd', value: cash, tone: 'a' }, { name: 'Savdodan karta', value: card, tone: 'b' }, { name: 'Qaytgan qarzlar', value: back, tone: 'c' }]} /></section>
      <p className="muted sh-t">Qarzga sotilgan tovar puli bu yerga mijoz to'lagandagina tushadi.{total(l, 'debt') > 0 ? ` Shu davrda qarzga sotildi: ${money(total(l, 'debt'))} so'm.` : ''}</p>
    </>
  )
}

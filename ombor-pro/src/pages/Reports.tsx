import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { DayRow, ProfitItem } from '../lib/types'
import { money, qty } from '../lib/format'
import { downloadXlsx } from '../lib/xlsx'
import { downloadPdf } from '../lib/pdf'
import { loadDebts } from '../lib/debt'
import { useShop } from '../session'
import { canDo, type Perm } from '../net/types'
import { PageHead } from '../components/PageHead'
import { ReportTabs } from '../components/ReportTabs'
import { daysOf, usePeriod } from '../components/PeriodBar'
import { BarChart, Share } from '../components/Chart'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { useToast } from '../components/Toast'

const MO = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']
type Num = Exclude<keyof DayRow, 'day'>
const dm = (s: string) => s.split('-').reverse().join('.')
/** Hisobot ko'rinadigan filiallar: bittasi yoki "Barcha filiallar" */
const useMine = (k: Perm = 'report') => { const { shop, all, branches } = useShop(); return useMemo(() => all ? branches.filter((b) => canDo(b, k)).map((b) => ({ id: b.shop.id, name: b.shop.name, profit: canDo(b, 'profit') })) : [{ id: shop.id, name: shop.name, profit: canDo(branches.find((b) => b.shop.id === shop.id), 'profit') }], [shop.id, shop.name, all, branches, k]) }
type Mine = ReturnType<typeof useMine>
const KEYS: Num[] = ['revenue', 'profit', 'checks', 'cash', 'card', 'debt', 'off', 'debt_in', 'debt_out', 'expenses', 'loss']
const useDays = (shops: Mine, from: Date, to: Date) => {
  const [per, setPer] = useState<{ s: Mine[number]; rows: DayRow[] }[] | null>(null), [err, setErr] = useState(''), ids = shops.map((s) => s.id).join()
  useEffect(() => { let on = true; setErr(''); setPer(null); Promise.all(shops.map((s) => api.dayReport(s.id, from, to).then((rows) => ({ s, rows })))).then((r) => on && setPer(r)).catch((e) => on && setErr(errText(e))); return () => { on = false } }, [ids, from, to])
  const rows = useMemo(() => {
    if (!per || per.length < 2) return per?.[0]?.rows ?? (per ? [] : null)
    const m = new Map<string, DayRow>()
    for (const { rows } of per) for (const r of rows) { const o = m.get(r.day); if (!o) m.set(r.day, { ...r }); else for (const k of KEYS) (o as unknown as Record<string, number>)[k] = (o[k] ?? 0) + (r[k] ?? 0) }
    return [...m.values()].sort((a, b) => a.day.localeCompare(b.day))
  }, [per])
  return { rows, err, per }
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
  const { shop, all } = useShop(), mine = useMine(), owner = mine.every((s) => s.profit), toast = useToast()
  const p = usePeriod('week'), { rows, err, per } = useDays(mine, p.from, p.to)
  const [top, setTop] = useState<ProfitItem[]>([])
  const [m, setM] = useState<'revenue' | 'profit' | 'checks'>('revenue')
  const [busy, setBusy] = useState(false)
  const ids = mine.map((s) => s.id).join()
  useEffect(() => { if (!owner) return; let on = true; setTop([]); Promise.all(mine.map((s) => api.profitReport(s.id, p.from, p.to))).then((l) => { if (!on) return
    const m = new Map<string, ProfitItem>(); for (const i of l.flatMap((r) => r.items)) { const k = i.name + '|' + i.unit, o = m.get(k); if (o) { o.qty += i.qty; o.revenue += i.revenue; o.cost += i.cost; o.profit += i.profit } else m.set(k, { ...i }) }
    setTop([...m.values()]) }).catch(() => {}); return () => { on = false } }, [ids, owner, p.from, p.to])
  // Hozirgi holat: davrga bog'liq emas
  const [nowS, setNow] = useState<{ debt: number | null; till: number | null } | null>(null)
  useEffect(() => { let on = true; setNow(null); void Promise.all(mine.map(async (s) => [await loadDebts(s.id, 'customer').then((d) => d.total, () => null), await api.shiftCurrent(s.id).then((h) => h?.stats.expected ?? null, () => null)] as const)).then((l) => { if (!on) return; const add = (i: 0 | 1) => l.every((x) => x[i] == null) ? null : l.reduce((a, x) => a + (x[i] ?? 0), 0); setNow({ debt: add(0), till: add(1) }) }); return () => { on = false } }, [ids])
  const l = useMemo(() => rows ?? [], [rows]), rev = total(l, 'revenue'), n = total(l, 'checks'), profit = total(l, 'profit'), exp = total(l, 'expenses'), loss = total(l, 'loss'), cost = rev - profit, net = profit - exp - loss
  // Kelish narxi yozilmagan tovar bo'lsa, foyda haqiqiydan katta chiqadi: buni sof foyda deb atamaymiz
  const blind = top.filter((i) => i.revenue > 0 && i.cost <= 0), netName = blind.length ? "Foyda (to'liq emas)" : 'Sof foyda'
  const sheet: [string, number | null, string?][] = [['Jami savdo', rev, 't'], ...(owner ? [['Shu tovarlar sizga tushgani', -cost], ['Tovardan foyda', profit, 't'], ['Xarajatlar', -exp], ['Chiqim (buzilgan, yo\'qolgan)', -loss], [netName, net, 't']] as [string, number, string?][] : []), ['Naqd tushgan', total(l, 'cash')], ['Kartaga tushgan', total(l, 'card')], ['Qarzga sotilgan', total(l, 'debt')], ['Mijozlar qaytargan qarz', total(l, 'debt_in')], ['Berilgan chegirma', total(l, 'off')], ['Mijozlar qarzi, hozir', nowS?.debt ?? null], ['Kassadagi naqd, hozir', nowS?.till ?? null]]
  const show = (v: number | null) => v == null ? '–' : (v < 0 ? '−' : '') + money(Math.abs(v))
  const chart = useMemo(() => bars(l, p.a, p.b, (r) => m === 'profit' ? r.profit ?? 0 : r.revenue), [l, p.a, p.b, m])
  const best = [...top].sort((a, b) => b.revenue - a.revenue)
  const head = ['Sana', 'Savdo', 'Cheklar', 'Naqd', 'Karta', 'Qarzga', 'Chegirma', 'Qaytgan qarz', ...(owner ? ['Foyda', 'Xarajat', 'Chiqim'] : [])]
  const line = (r: DayRow) => [r.revenue, r.checks, r.cash, r.card, r.debt, r.off, r.debt_in, ...(owner ? [r.profit ?? 0, r.expenses ?? 0, r.loss ?? 0] : [])]
  const sums = l.length ? l.map(line).reduce((a, b) => a.map((x, i) => x + b[i])) : []
  const title = all ? 'Barcha filiallar' : shop.name, shops = mine.length > 1 ? (per ?? []).map(({ s, rows }) => ({ name: s.name, sum: head.slice(1).map((_, i) => rows.reduce((a, r) => a + line(r)[i], 0)) })).sort((a, b) => b.sum[0] - a.sum[0]) : []
  const desc = [...l].sort((a, b) => b.day.localeCompare(a.day))
  const stats: [string, string][] = [['Savdo', money(rev)], ['Cheklar', String(n)], ["O'rtacha chek", money(n ? rev / n : 0)], ...(owner ? [['Tovardan foyda', money(profit)], ['Xarajatlar', money(exp)], [netName, (net < 0 ? '−' : '') + money(Math.abs(net))]] as [string, string][] : [])]
  function excel() {
    downloadXlsx(`hisobot-${p.a}-${p.b}.xlsx`, [[title, p.text], [], ...sheet.map(([a, v]) => [a, v ?? '']), [], ...(shops.length ? [['Filial', ...head.slice(1)], ...shops.map((x) => [x.name, ...x.sum]), []] : []), head, ...desc.map((r) => [dm(r.day), ...line(r)]), ['Jami', ...sums], ...(best.length ? [[], ['Tovar', 'Soni', 'Birligi', 'Savdo', 'Olingan narxi', 'Foyda'], ...best.map((i) => [i.name, i.qty, i.unit, i.revenue, i.cost, i.profit])] : [])]); toast('Excel fayl tayyor')
  }
  async function pdf() {
    setBusy(true)
    try {
      await downloadPdf(`hisobot-${p.a}-${p.b}.pdf`, { title: title + ': hisobot', sub: p.text, stats: stats.map(([k, v]) => [k, k === 'Cheklar' ? v : v + " so'm"]), tables: [
        { title: 'Pul hisobi', head: ['Ko\'rsatkich', "So'm"], w: [3, 1.4], rows: sheet.map(([a, v]) => [a, show(v)]) },
        ...(shops.length ? [{ title: 'Filiallar', head: ['Filial', ...head.slice(1)], w: head.map((_, i) => i ? 1 : 1.5), rows: shops.map((x) => [x.name, ...x.sum.map(money)]) }] : []),
        { title: 'Kunlar', head, w: head.map((_, i) => i ? 1 : 1.15), rows: [...desc.map((r) => [dm(r.day), ...line(r).map(money)]), ['Jami', ...sums.map(money)]] },
        ...(best.length ? [{ title: 'Tovarlar', head: ['Tovar', 'Sotildi', 'Savdo', 'Olingan narxi', 'Foyda'], w: [3, 1.2, 1.3, 1.3, 1.3], rows: best.map((i) => [i.name, qty(i.qty, i.unit), money(i.revenue), money(i.cost), money(i.profit)]) }] : [])] })
      toast('PDF fayl tayyor')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead title="Hisobotlar" sub={p.text} back="/menyu"><button className="btn sec" disabled={!l.length} onClick={excel}><Icon name="download" size={18} />Excel</button><button className="btn sec" disabled={!l.length || busy} onClick={pdf}><Icon name="file" size={18} />PDF</button></PageHead><ReportTabs />
      {p.bar}
      {err && <div className="banner err"><Icon name="alert" />{err}</div>}
      <div className="stats">
        <Stat icon="chart" label="Savdo" value={money(rev)} sub={`${n} ta chek`} />
        <Stat icon="receipt" label="O'rtacha chek" value={money(n ? rev / n : 0)} sub="so'm" />
        {owner && <Stat icon="up" tone="teal" label="Tovardan foyda" value={money(profit)} sub={rev ? `savdoning ${Math.round(profit / rev * 100)}%` : "so'm"} />}
        {owner && <Stat icon="wallet" tone="gold" label="Xarajat va chiqim" value={money(exp + loss)} sub={loss ? `chiqim ${money(loss)}` : "so'm"} />}
        {owner && <Stat icon="trophy" tone={net < 0 ? 'red' : 'teal'} label={netName} value={(net < 0 ? '−' : '') + money(Math.abs(net))} sub={blind.length ? 'kelish narxi yozilmagan tovar bor' : 'hamma xarajatdan keyin'} />}
      </div>
      {blind.length > 0 && <div className="banner"><Icon name="alert" /><span>{blind.length} ta tovarning kelish narxi yozilmagan ({blind.slice(0, 3).map((i) => i.name).join(', ')}{blind.length > 3 ? ' va boshqalar' : ''}). Narxi yozilmaguncha sof foydani aniq hisoblab bo'lmaydi.</span></div>}
      <div className="rp-2">
        <section className="card pad">
          <div className="hm-h"><h2>{m === 'profit' ? 'Foyda' : 'Savdo'}</h2>{owner && <div className="seg2">{([['revenue', 'Savdo'], ['profit', 'Foyda']] as const).map(([k, t]) => <button key={k} aria-pressed={m === k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{t}</button>)}</div>}</div>
          {rows ? <BarChart data={chart} name={m === 'profit' ? 'Foyda' : 'Savdo'} /> : !err && <div className="skel" style={{ height: 240 }} />}
        </section>
        <section className="card pad"><div className="hm-h"><h2>To'lov turlari</h2></div>
          <Share parts={[{ name: 'Naqd pul', value: total(l, 'cash'), tone: 'a' }, { name: 'Plastik karta', value: total(l, 'card'), tone: 'b' }, { name: 'Qarzga', value: total(l, 'debt'), tone: 'c' }]} />
        </section>
      </div>
      <section className="card pad"><div className="hm-h"><h2>Pul hisobi</h2></div><dl className="rp-s num">{sheet.map(([a, v, t]) => <div key={a} className={(t ?? '') + ((v ?? 0) < 0 && t ? ' neg' : '')}><dt>{a}</dt><dd>{show(v)}</dd></div>)}</dl><p className="muted sh-n">Qaytgan qarz savdoga qo'shilmaydi: u savdo kuni hisoblangan. {nowS && nowS.till == null ? 'Smena ochilmagani uchun kassadagi pul ko\'rsatilmadi.' : ''}</p></section>
      {shops.length > 0 && <section className="card" style={{ overflow: 'hidden' }}><div className="sec-h"><h2>Filiallar bo'yicha</h2></div><div className="scroll-x"><table className="tbl tbl-n"><thead><tr><th>Filial</th>{head.slice(1).map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{shops.map((x) => <tr key={x.name}><td><b>{x.name}</b></td>{x.sum.map((v, i) => <td key={i} className="num">{money(v)}</td>)}</tr>)}</tbody></table></div></section>}
      {best.length > 0 && <section className="card" style={{ overflow: 'hidden' }}><div className="sec-h"><h2>Eng ko'p sotilgan tovarlar</h2>{!all && <Link to="/foyda">Foydasi</Link>}</div>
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
  const p = usePeriod('today'), { rows, err } = useDays(useMine(), p.from, p.to)
  const l = useMemo(() => rows ?? [], [rows]), cash = total(l, 'cash'), card = total(l, 'card'), back = total(l, 'debt_in')
  const chart = useMemo(() => bars(l, p.a, p.b, (r) => r.cash + r.card + r.debt_in), [l, p.a, p.b])
  return (
    <>
      <PageHead title="Hisobotlar" sub="Kassaga haqiqatan tushgan pul" back="/menyu" /><ReportTabs />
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

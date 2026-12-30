import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { api, errText } from '../lib/api'
import type { ReceiptDoc, Sale } from '../lib/types'
import { money, qty, timeOf } from '../lib/format'
import { PAY_NAME } from '../lib/pay'
import { useShop } from '../session'
import { ReportTabs } from '../components/ReportTabs'
import { Thumb } from '../components/Thumb'
import { usePhotos } from '../lib/photos'
import { DatePick } from '../components/DateField'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { useFresh } from '../lib/fresh'
import { Empty } from '../components/Empty'

// Tarix: har kuni nima sotildi va qanday yuk keldi
const DAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']
const SHORT = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const localDay = (s: string) => iso(new Date(s))
const ofDay = (s: string) => new Date(s + 'T12:00:00')

export function History() {
  const { shop, can } = useShop()
  const photo = usePhotos(shop.id)
  const owner = can('buy') // kelish narxi ko'rinadimi
  const today = iso(new Date())
  const [day, setDay] = useState(today)
  const [sales, setSales] = useState<Sale[]>([])
  const [recs, setRecs] = useState<ReceiptDoc[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(true)

  const strip = useMemo(() => Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return iso(d) }), [])
  useEffect(() => {
    setBusy(true); setErr('')
    Promise.all([api.sales(shop.id, day), api.receiptsList(shop.id)])
      .then(([s, r]) => { setSales(s); setRecs(r.filter((x) => localDay(x.created_at) === day && !x.canceled_at)) })
      .catch((e) => setErr(errText(e))).finally(() => setBusy(false))
  }, [shop.id, day])

  useFresh(() => { api.sales(shop.id, day).then(setSales).catch(() => {}) })
  const ok = sales.filter((s) => !s.returned_at)
  const sum = ok.reduce((a, s) => a + s.total, 0)
  const sold = useMemo(() => {
    const m = new Map<string, { name: string; unit: string; qty: number; sum: number }>()
    for (const s of ok) for (const it of s.items) {
      const k = it.name + '|' + it.unit; const o = m.get(k) ?? { name: it.name, unit: it.unit, qty: 0, sum: 0 }
      o.qty += it.qty; o.sum += it.total; m.set(k, o)
    }
    return [...m.values()].sort((a, b) => b.sum - a.sum)
  }, [ok])
  const came = useMemo(() => {
    const m = new Map<string, { name: string; unit: string; qty: number }>()
    for (const r of recs) for (const it of r.items) { const k = it.name + '|' + it.unit; const o = m.get(k) ?? { name: it.name, unit: it.unit, qty: 0 }; o.qty += it.qty; m.set(k, o) }
    return [...m.values()].sort((a, b) => b.qty - a.qty)
  }, [recs])
  const recSum = recs.reduce((a, r) => a + r.total, 0)
  const events = useMemo(() => [
    ...sales.map((s) => ({ at: s.created_at, kind: s.returned_at ? 'ret' : 'sale', s })),
    ...recs.map((r) => ({ at: r.created_at, kind: 'rec', r })),
  ].sort((a, b) => b.at.localeCompare(a.at)) as ({ at: string; kind: 'sale' | 'ret'; s: Sale } | { at: string; kind: 'rec'; r: ReceiptDoc })[], [sales, recs])

  const d = ofDay(day)
  const title = day === today ? 'Bugun' : day === strip[1] ? 'Kecha' : DAYS[d.getDay()]
  const pm = (m: Sale['pay_method']) => PAY_NAME[m].toLowerCase()

  return (
    <>
      <div className="head">
        <Link className="back" to="/menyu" aria-label="Orqaga"><Icon name="back" size={22} /></Link>
        <div><h1>Hisobotlar</h1><div className="muted" style={{ marginTop: 4 }}>Har kuni nima sotildi va qanday yuk keldi</div></div>
        <div className="lb hist-pick">Boshqa kun<DatePick label="Boshqa kun" max={today} value={day} onChange={setDay} /></div>
      </div>
      <ReportTabs />

      <div className="day-strip" role="tablist" aria-label="Kunlar">
        {strip.map((x, i) => { const dd = ofDay(x); return (
          <button key={x} role="tab" aria-selected={day === x} className={day === x ? 'on' : ''} onClick={() => setDay(x)}>
            <small>{i === 0 ? 'Bugun' : i === 1 ? 'Kecha' : SHORT[dd.getDay()]}</small><b className="num">{dd.getDate()}</b><span>{MONTHS[dd.getMonth()].slice(0, 3)}</span>
          </button>) })}
      </div>

      <div className="hist-title"><h2>{title}, {d.getDate()}-{MONTHS[d.getMonth()]}</h2>{busy && <span className="muted">Yuklanmoqda…</span>}</div>
      {err && <div className="banner err">{err}</div>}

      <div className="stats">
        <Stat icon="cart" tone="teal" label="Sotildi" value={<>{money(sum)} <small>so'm</small></>} sub={`${ok.length} ta chek${sales.length > ok.length ? `, ${sales.length - ok.length} ta qaytarilgan` : ''}`} />
        <Stat icon="box" label="Kelgan yuk" value={owner ? <>{money(recSum)} <small>so'm</small></> : <>{recs.length} <small>ta kirim</small></>} sub={recs.length ? `${recs.length} ta kirim${came.length ? `, ${came.length} xil tovar` : ''}` : 'Yuk kelmagan'} />
        <Stat icon="chart" tone="gold" label="Eng ko'p sotilgan" value={sold[0]?.name ?? '—'} sub={sold[0] ? `${qty(sold[0].qty, sold[0].unit)} · ${money(sold[0].sum)} so'm` : 'Sotuv yo\'q'} />
      </div>

      {!busy && !events.length ? (
        <div className="card"><Empty icon="clock" title="Bu kuni harakat bo'lmagan" text="Sotuv ham, kelgan yuk ham yo'q. Yuqoridan boshqa kunni tanlang." /></div>
      ) : (
        <div className="hist-cols">
          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="hist-h"><Icon name="cart" size={18} /><h3>Sotilgan tovarlar</h3><span className="muted num">{sold.length} xil</span></div>
            {!sold.length ? <div className="empty" style={{ padding: 24 }}>Bu kuni sotuv yo'q</div> : (
              <table className="tbl">
                <thead><tr><th>Tovar</th><th style={{ textAlign: 'right' }}>Soni</th><th style={{ textAlign: 'right' }}>Summa</th></tr></thead>
                <tbody>{sold.map((x) => <tr key={x.name + x.unit}><td><span className="nm-ph"><Thumb p={photo(x.name)} size={36} /><b>{x.name}</b></span></td><td className="num" style={{ textAlign: 'right' }}>{qty(x.qty, x.unit)}</td><td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{money(x.sum)}</td></tr>)}</tbody>
              </table>
            )}
          </section>
          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="hist-h"><Icon name="box" size={18} /><h3>Kelgan yuklar</h3><span className="muted num">{recs.length} ta kirim</span></div>
            {!recs.length ? <div className="empty" style={{ padding: 24 }}>Bu kuni yuk kelmagan</div> : !came.length ? (
              <table className="tbl"><tbody>{recs.map((r) => <tr key={r.id}><td><b>{timeOf(r.created_at)} · {r.supplier_name ?? 'Kirim'}</b></td>{owner && <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{money(r.total)}</td>}</tr>)}</tbody></table>
            ) : (
              <table className="tbl">
                <thead><tr><th>Tovar</th><th style={{ textAlign: 'right' }}>Keldi</th></tr></thead>
                <tbody>{came.map((x) => <tr key={x.name + x.unit}><td><span className="nm-ph"><Thumb p={photo(x.name)} size={36} /><b>{x.name}</b></span></td><td className="num" style={{ textAlign: 'right', color: 'var(--teal-d)', fontWeight: 700 }}>+{qty(x.qty, x.unit)}</td></tr>)}</tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {events.length > 0 && (
        <section className="card pad">
          <div className="hist-h" style={{ padding: 0, border: 0, marginBottom: 8 }}><Icon name="clock" size={18} /><h3>Kun davomida</h3></div>
          <ol className="tl">
            {events.map((e, i) => e.kind === 'rec' ? (
              <li key={'r' + i} className="rec">
                <time className="num">{timeOf(e.at)}</time>
                <div><b>Yuk keldi{e.r.supplier_name ? ` · ${e.r.supplier_name}` : ''}</b><span>{e.r.items.slice(0, 4).map((it) => `${it.name} +${qty(it.qty, it.unit)}`).join(', ')}{e.r.items.length > 4 ? ` va yana ${e.r.items.length - 4} ta` : ''}</span></div>
                {owner && <em className="num">{money(e.r.total)}</em>}
              </li>
            ) : (
              <li key={'s' + i} className={e.kind}>
                <time className="num">{timeOf(e.at)}</time>
                <div><b>Chek #{e.s.number} · {pm(e.s.pay_method)}{e.s.contact_name ? ` · ${e.s.contact_name}` : ''}{e.kind === 'ret' ? ' · qaytarilgan' : ''}</b><span>{e.s.items.slice(0, 4).map((it) => `${it.name} × ${qty(it.qty || it.returned || 0, it.unit)}`).join(', ')}{e.s.items.length > 4 ? ` va yana ${e.s.items.length - 4} ta` : ''}</span></div>
                <em className="num">{e.kind === 'ret' ? '−' : ''}{money(e.s.total)}</em>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}

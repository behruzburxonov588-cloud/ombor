import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Picker } from '../components/Picker'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { openShop } from '../lib/branch'
import { dateOf, money, parseNum, qty, timeOf, unitLabel } from '../lib/format'
import type { NetReport, Product, Transfer } from '../lib/types'
import { useSession, useShop } from '../session'

type Tab = 'hisobot' | 'filiallar' | 'kochirish'
type Period = 'today' | 'week' | 'month' | 'prev'
const PERIODS: [Period, string][] = [['today', 'Bugun'], ['week', '7 kun'], ['month', 'Shu oy'], ['prev', "O'tgan oy"]]
function range(p: Period): [Date, Date] {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth(), t = d.getDate()
  return p === 'today' ? [new Date(y, m, t), new Date(y, m, t + 1)] : p === 'week' ? [new Date(y, m, t - 6), new Date(y, m, t + 1)] : p === 'month' ? [new Date(y, m, 1), new Date(y, m, t + 1)] : [new Date(y, m - 1, 1), new Date(y, m, 1)]
}

// 3-versiya: filiallar, umumiy hisobot va tovar ko'chirish
export function Branches() {
  const { role } = useShop()
  const [tab, setTab] = useState<Tab>('hisobot')
  if (role !== 'owner') return <div className="banner err"><Icon name="alert" />Filiallarni faqat do'kon egasi boshqaradi.</div>
  return (
    <>
      <div className="head">
        <Link className="back" to="/menyu" aria-label="Orqaga"><Icon name="back" size={22} /></Link>
        <div><h1>Filiallar</h1><div className="sub">Hamma do'koningiz bitta joyda</div></div>
        <div className="head-acts"><div className="tabs">{([['hisobot', 'Umumiy hisobot'], ['filiallar', "Do'konlar"], ['kochirish', "Ko'chirish"]] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div></div>
      </div>
      {tab === 'hisobot' ? <Report /> : tab === 'filiallar' ? <List /> : <Move />}
    </>
  )
}

function Report() {
  const { shop } = useShop()
  const [p, setP] = useState<Period>('month')
  const [r, setR] = useState<NetReport | null>(null)
  const [err, setErr] = useState('')
  const [from, to] = useMemo(() => range(p), [p])
  useEffect(() => { let on = true; setErr(''); api.networkReport(shop.id, from, to).then((x) => on && setR(x)).catch((e) => on && setErr(errText(e))); return () => { on = false } }, [shop.id, from, to])
  const sum = (f: (s: NetReport['shops'][number]) => number) => (r?.shops ?? []).reduce((a, s) => a + f(s), 0)
  const rev = sum((s) => s.revenue), profit = sum((s) => s.revenue - s.cost - s.expenses)
  const max = Math.max(1, ...(r?.days ?? []).map((d) => d.revenue))
  return (
    <>
      <div className="seg-chips">{PERIODS.map(([k, l]) => <button key={k} className={'chip' + (p === k ? ' on' : '')} onClick={() => setP(k)}>{l}</button>)}</div>
      {err && <div className="banner err"><Icon name="alert" />{err}</div>}
      {!r ? !err && <div className="card empty">Hisoblanmoqda…</div> : <>
        <div className="net-kpi">
          <div className="stat"><small>Savdo</small><b className="num">{money(rev)}</b></div>
          <div className="stat teal"><small>Sof foyda (xarajatdan keyin)</small><b className="num">{money(profit)}</b></div>
          <div className="stat"><small>Cheklar</small><b className="num">{sum((s) => s.checks)}</b></div>
          <div className="stat"><small>Ombordagi tovar</small><b className="num">{money(sum((s) => s.stock_value))}</b></div>
          <div className="stat red"><small>Mijozlar qarzi</small><b className="num">{money(sum((s) => s.debts))}</b></div>
        </div>
        <section className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px' }}><h2>Do'konlar solishtirilishi</h2></div>
          <div className="scroll-x"><table className="tbl stack">
            <thead><tr><th>Do'kon</th><th style={{ textAlign: 'right' }}>Savdo</th><th style={{ textAlign: 'right' }}>Foyda</th><th style={{ textAlign: 'right' }}>Xarajat</th><th style={{ textAlign: 'right' }}>Chek</th><th style={{ textAlign: 'right' }}>Naqd / karta / qarz</th><th style={{ textAlign: 'right' }}>Tugayapti</th></tr></thead>
            <tbody>{r.shops.map((s) => (
              <tr key={s.id}>
                <td className="c-main"><b>{s.name}</b>{s.main && <span className="tag info" style={{ marginLeft: 8 }}>Bosh do'kon</span>}<div className="net-bar"><i style={{ width: (rev ? s.revenue / rev * 100 : 0) + '%' }} /></div></td>
                <td className="num" data-l="savdo" style={{ textAlign: 'right', fontWeight: 700 }}>{money(s.revenue)}</td>
                <td className="num" data-l="foyda" style={{ textAlign: 'right', color: s.revenue - s.cost < 0 ? 'var(--red)' : 'var(--teal-d)', fontWeight: 700 }}>{money(s.revenue - s.cost)}</td>
                <td className="num" data-l="xarajat" style={{ textAlign: 'right' }}>{money(s.expenses)}</td>
                <td className="num" data-l="chek" style={{ textAlign: 'right' }}>{s.checks}</td>
                <td className="num muted" data-l="to'lov" style={{ textAlign: 'right' }}>{money(s.cash)} / {money(s.card)} / {money(s.debt)}</td>
                <td data-l="tugayapti" style={{ textAlign: 'right' }}>{s.low ? <span className="tag warn num">{s.low} ta</span> : <span className="muted">yo'q</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
        <div className="net-two">
          <section className="card pad">
            <h2>Kunlar bo'yicha savdo</h2>
            {!r.days.length ? <div className="empty">Bu davrda savdo yo'q</div> : <div className="net-days">{r.days.map((d) => (
              <div key={d.day}><span className="num">{d.day.slice(8)}.{d.day.slice(5, 7)}</span><i><u style={{ width: d.revenue / max * 100 + '%' }} /></i><b className="num">{money(d.revenue)}</b></div>
            ))}</div>}
          </section>
          <section className="card pad">
            <h2>Eng ko'p tushum keltirgan tovarlar</h2>
            {!r.top.length ? <div className="empty">Bu davrda savdo yo'q</div> : <div className="ai-list">{r.top.slice(0, 10).map((t) => <div key={t.name + t.unit}><span><b>{t.name}</b><small className="num">{qty(t.qty)} {unitLabel(t.unit)} · foyda {money(t.profit)}</small></span><em className="num">{money(t.revenue)}</em></div>)}</div>}
          </section>
        </div>
      </>}
    </>
  )
}

function List() {
  const { shop } = useShop()
  const { shops, reload } = useSession()
  const toast = useToast()
  const [f, setF] = useState({ name: '', address: '' })
  const [busy, setBusy] = useState(false)
  const root = shop.parent_id ?? shop.id
  const mine = shops.filter((m) => m.role === 'owner' && (m.shop.id === root || m.shop.parent_id === root)).map((m) => m.shop).sort((a, b) => Number(!!a.parent_id) - Number(!!b.parent_id))
  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return toast('Filial nomini yozing', 'err')
    setBusy(true)
    try { await api.createBranch(root, f.name, f.address); await reload(); toast(`${f.name.trim()} ochildi`); setF({ name: '', address: '' }) } catch (x) { toast(errText(x), 'err') } finally { setBusy(false) }
  }
  return (
    <div className="cols">
      <section className="card col-main" style={{ overflow: 'hidden' }}>
        {mine.map((s) => (
          <div className="sh-row" key={s.id}>
            <span className="cu-av">{s.name.slice(0, 2).toUpperCase()}</span>
            <div style={{ flex: 1, minWidth: 0 }}><b>{s.name}</b>{!s.parent_id && <span className="tag info" style={{ marginLeft: 8 }}>Bosh do'kon</span>}<div className="muted" style={{ fontSize: 13 }}>{s.address || "Manzil yozilmagan"}</div></div>
            {s.id === shop.id ? <span className="tag ok">Hozir ochiq</span> : <button className="btn sec" onClick={() => openShop(s.id)}>Shu do'konni ochish</button>}
          </div>
        ))}
      </section>
      <aside className="col-side">
        <form className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={add}>
          <h2>Yangi filial</h2>
          <label className="lb">Nomi<input className="fld" value={f.name} maxLength={80} placeholder="Masalan: Chilonzor filiali" onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="lb">Manzili<input className="fld" value={f.address} maxLength={200} placeholder="Ixtiyoriy" onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <button className="btn" disabled={busy}><Icon name="plus" size={18} />{busy ? 'Ochilmoqda…' : 'Filial ochish'}</button>
          <small className="muted">Har filialning tovari, kassasi, qarzlari va xodimlari alohida. Tarif bosh do'kon bilan umumiy.</small>
        </form>
      </aside>
    </div>
  )
}

function Move() {
  const { shop } = useShop()
  const { shops } = useSession()
  const toast = useToast()
  const root = shop.parent_id ?? shop.id
  const others = shops.filter((m) => m.role === 'owner' && m.shop.id !== shop.id && (m.shop.id === root || m.shop.parent_id === root)).map((m) => m.shop)
  const [to, setTo] = useState(others[0]?.id ?? '')
  const [ps, setPs] = useState<Product[]>([])
  const [rows, setRows] = useState<{ id: string; q: string }[]>([])
  const [q, setQ] = useState('')
  const [hist, setHist] = useState<Transfer[]>([])
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { api.products(shop.id).then(setPs).catch((e) => toast(errText(e), 'err')); api.transfers(shop.id).then(setHist).catch(() => {}) }, [shop.id])
  useEffect(load, [load])
  const s = q.trim().toLowerCase()
  const found = s ? ps.filter((p) => p.stock > 0 && !rows.some((r) => r.id === p.id) && (p.name.toLowerCase().includes(s) || p.barcode === s)).slice(0, 8) : []
  const items = rows.map((r) => ({ r, p: ps.find((p) => p.id === r.id), n: parseNum(r.q) })).filter((x): x is { r: { id: string; q: string }; p: Product; n: number } => !!x.p)
  const bad = items.some((x) => !(x.n > 0) || x.n > x.p.stock)
  const nameOf = (id: string) => shops.find((m) => m.shop.id === id)?.shop.name ?? "Do'kon"
  async function send() {
    if (!confirm(`${items.length} ta tovar ${nameOf(to)} do'koniga ko'chirilsinmi?`)) return
    setBusy(true)
    try { await api.transfer(shop.id, to, items.map((x) => ({ product_id: x.p.id, qty: x.n }))); toast("Tovar ko'chirildi"); setRows([]); load() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  if (!others.length) return <div className="card empty">Tovar ko'chirish uchun avval "Do'konlar" bo'limida filial oching</div>
  return (
    <div className="cols">
      <section className="card pad col-main" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="lb" style={{ flex: '1 1 200px' }}>Qayerdan<div className="fld" style={{ display: 'flex', alignItems: 'center' }}>{shop.name}</div></div>
          <div className="lb" style={{ flex: '1 1 200px' }}>Qayerga<Picker value={to} onChange={setTo} title="Qaysi do'konga" options={others.map((o) => ({ value: o.id, label: o.name }))} /></div>
        </div>
        <span className="search"><Icon name="search" /><input className="fld" placeholder="Tovar nomi yoki shtrix-kodi" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tovar qidirish" /></span>
        {s && <div className="net-find">{found.map((p) => <button key={p.id} onClick={() => { setRows([...rows, { id: p.id, q: '1' }]); setQ('') }}><b>{p.name}{p.size ? ' ' + p.size : ''}</b><span className="num muted">{qty(p.stock, p.unit)} bor</span><Icon name="plus" size={16} /></button>)}{!found.length && <div className="muted" style={{ padding: 10 }}>Qoldig'i bor bunday tovar topilmadi</div>}</div>}
        {!items.length ? <div className="empty">Ko'chiriladigan tovarni qidirib qo'shing</div> : items.map(({ r, p, n }) => (
          <div className="net-row" key={p.id}>
            <div style={{ flex: 1, minWidth: 0 }}><b>{p.name}{p.size ? ' ' + p.size : ''}</b><small className="num" style={{ color: n > p.stock ? 'var(--red)' : 'var(--muted)', display: 'block' }}>{n > p.stock ? `Faqat ${qty(p.stock, p.unit)} bor` : `${qty(p.stock, p.unit)} bor`}</small></div>
            <input className="fld num" style={{ width: 96 }} inputMode="decimal" value={r.q} aria-label={`${p.name} soni`} onChange={(e) => setRows(rows.map((x) => x.id === p.id ? { ...x, q: e.target.value.replace(/[^\d.,]/g, '') } : x))} />
            <span className="muted" style={{ width: 40 }}>{unitLabel(p.unit)}</span>
            <button className="qb" aria-label={`${p.name}: olib tashlash`} onClick={() => setRows(rows.filter((x) => x.id !== p.id))}><Icon name="x" size={14} /></button>
          </div>
        ))}
        {items.length > 0 && <button className="btn ok big" disabled={busy || bad || !to} onClick={send}><Icon name="send" size={18} />{busy ? "Ko'chirilmoqda…" : `${items.length} ta tovarni ko'chirish`}</button>}
      </section>
      <aside className="col-side">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Oldingi ko'chirishlar</h2></div>
          {!hist.length && <div className="empty" style={{ padding: 24 }}>Hali ko'chirilmagan</div>}
          {hist.map((t) => (
            <div className="sh-row" key={t.id} style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}><b>{t.from_shop === shop.id ? `${nameOf(t.to_shop)}ga ketdi` : `${nameOf(t.from_shop)}dan keldi`}</b><div className="muted" style={{ fontSize: 13 }}>{t.items.map((i) => `${i.name} ${qty(i.qty)} ${unitLabel(i.unit)}`).join(', ')}</div><div className="muted num" style={{ fontSize: 12.5 }}>{dateOf(t.created_at)} {timeOf(t.created_at)}</div></div>
              <b className="num">{money(t.total)}</b>
            </div>
          ))}
        </section>
      </aside>
    </div>
  )
}

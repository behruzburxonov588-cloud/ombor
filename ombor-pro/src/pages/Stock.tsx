import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Contact, Product, StockMove } from '../lib/types'
import { dateOf, formatPhone, initials, matchPerson, money, parseNum, phoneDigits, qty, tint, unitLabel } from '../lib/format'
import { catLabel, expiryState, expiryText, kindOf, useKind } from '../lib/kind'
import { resolveScan } from '../lib/barcode'
import { beep, useScanner } from '../lib/scanner'
import { downloadXlsx } from '../lib/xlsx'
import { useShop } from '../session'
import { ProductsHeader } from '../components/ProductsTabs'
import { ContactForm } from '../components/ContactForm'
import { Sheet } from '../components/Sheet'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Stat } from '../components/Stat'
import { Thumb } from '../components/Thumb'
import { Empty } from '../components/Empty'
import { useFresh } from '../lib/fresh'
import { useToast } from '../components/Toast'

export const stockState = (p: Pick<Product, 'stock' | 'min_stock'>): ['ok' | 'warn' | 'bad', string] => p.stock <= 0 ? ['bad', 'Tugagan'] : p.stock <= p.min_stock ? ['warn', 'Kam qolgan'] : ['ok', 'Yetarli']
const full = (p: Product) => p.name + (p.size ? ' ' + p.size : '') + (p.color ? ', ' + p.color : '')
const useProducts = () => {
  const { shop } = useShop(), toast = useToast(), [items, setItems] = useState<Product[] | null>(null)
  const load = () => api.products(shop.id).then(setItems).catch((e) => { setItems([]); toast(errText(e), 'err') })
  useEffect(() => { void load() }, [shop.id])
  useFresh(() => { api.products(shop.id).then(setItems).catch(() => {}) })
  return { items, load }
}

/** Ombor qoldig'i: nechta bor, qancha turadi, nima tugayapti */
export function StockPage() {
  const { can } = useShop(), owner = can('buy'), kind = useKind(), { items } = useProducts()
  const [sp] = useSearchParams()
  const [f, setF] = useState<'all' | 'low' | 'out' | 'exp'>((['low', 'exp', 'out'] as const).find((x) => x === sp.get('f')) ?? 'all'), [q, setQ] = useState(''), [n, setN] = useState(60)
  const l = useMemo(() => items ?? [], [items])
  const exp = l.filter((p) => p.stock > 0 && (expiryState(p.expires_on)?.tone ?? 'ok') !== 'ok')
  useEffect(() => { const x = sp.get('f'); if (x === 'low' || x === 'exp' || x === 'out') setF(x) }, [sp])
  const low = l.filter((p) => p.stock > 0 && p.stock <= p.min_stock), out = l.filter((p) => p.stock <= 0)
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return l.filter((p) => (f === 'all' || (f === 'exp' ? exp.includes(p) : f === 'out' ? p.stock <= 0 : p.stock <= p.min_stock)) && (!s || full(p).toLowerCase().includes(s) || p.barcode === s)).sort((a, b) => f === 'all' ? b.stock * b.sell_price - a.stock * a.sell_price : f === 'exp' ? (a.expires_on ?? '').localeCompare(b.expires_on ?? '') : a.stock - b.stock) }, [l, f, q])
  const sum = (k: 'buy_price' | 'sell_price') => l.reduce((a, p) => a + Math.max(0, p.stock) * p[k], 0)
  const excel = () => downloadXlsx(`qoldiq-${new Date().toISOString().slice(0, 10)}.xlsx`, [['Tovar', 'Shtrix-kod', 'Kategoriya', 'Qoldiq', 'Birligi', 'Kamida', ...(owner ? ['Kirim narxi'] : []), 'Sotuv narxi', 'Holati'], ...shown.map((p) => [full(p), p.barcode ?? '', catLabel(kind, p.category) ?? '', p.stock, unitLabel(p.unit), p.min_stock, ...(owner ? [p.buy_price] : []), p.sell_price, stockState(p)[1]])])
  return (
    <>
      <ProductsHeader />
      <div className="stats">
        <Stat icon="box" label="Tovar turlari" value={l.length} sub={`${l.length - out.length} tasi omborda bor`} />
        {owner && <Stat icon="wallet" tone="teal" label="Ombor qiymati" value={money(sum('buy_price'))} sub="kirim narxida" />}
        <Stat icon="cash" label="Sotilsa bo'ladi" value={money(sum('sell_price'))} sub="sotuv narxida" />
        <Stat icon="alert" tone={low.length + out.length ? 'gold' : 'teal'} label="Kam yoki tugagan" value={low.length + out.length} sub={`${out.length} tasi tugagan`} />
      </div>
      <div className="toolbar">
        <div className="grow search"><Icon name="search" /><input className="fld" placeholder="Nomi yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" /></div>
        <div className="seg-chips">{([['all', 'Hammasi', l.length], ['low', 'Kam qolgan', low.length + out.length], ['out', 'Tugagan', out.length], ...(kind.expiry || exp.length ? [['exp', 'Muddati yaqin', exp.length] as const] : [])] as const).map(([k, t, c]) => <button key={k} ref={f === k ? ((el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })) : undefined} className={'chip' + (f === k ? ' on' : '')} aria-pressed={f === k} onClick={() => setF(k)}>{t} <span className="num">{c}</span></button>)}</div>
        <button className="btn sec" disabled={!shown.length} onClick={excel}><Icon name="download" size={18} />Excel</button>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {!items ? <div className="skel" style={{ height: 200, margin: 16 }} /> : !shown.length ? <Empty icon={l.length ? 'check' : 'box'} title={l.length ? 'Bunday tovar yo\'q' : "Ombor bo'sh"} /> : shown.slice(0, n).map((p) => { const [t, s] = stockState(p); return (
          <div className="sk-r" key={p.id}><Thumb p={p} size={42} /><div className="sk-n"><b>{full(p)}</b><small className="num">{owner ? `qiymati ${money(Math.max(0, p.stock) * p.buy_price)} so'm` : `${money(p.sell_price)} so'm`}</small>{p.expires_on && p.stock > 0 && expiryState(p.expires_on)?.tone !== 'ok' && <span className={'exp ' + expiryState(p.expires_on)!.tone}>{expiryText(p.expires_on)}</span>}</div>
            <div className="sk-q num"><b>{qty(p.stock, p.unit)}</b><small>kamida {qty(p.min_stock)}</small></div><span className={'tag ' + t}>{s}</span></div>) })}
        {shown.length > n && <button className="btn ghost wide" onClick={() => setN(n + 60)}>Yana ko'rsatish ({shown.length - n})</button>}
      </div>
    </>
  )
}

const WHY = ['Buzilgan', "Muddati o'tgan", "Yo'qolgan", 'O\'zimizga olindi', 'Yetkazib beruvchiga qaytdi', 'Boshqa']
/** Chiqim: sotilmagan, lekin ombordan ketgan tovar */
export function StockOutPage() {
  const { shop, can } = useShop(), owner = can('buy'), toast = useToast(), { items, load } = useProducts()
  const [q, setQ] = useState(''), [rows, setRows] = useState<{ p: Product; t: string }[]>([])
  const [why, setWhy] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [log, setLog] = useState<StockMove[]>([])
  const loadLog = () => api.stockOuts(shop.id).then(setLog).catch(() => {})
  useEffect(() => { void loadLog() }, [shop.id])
  const add = (p: Product, n = 1) => { setQ(''); if (p.stock <= 0) return toast(`${full(p)} omborda yo'q`, 'err'); setRows((l) => l.some((r) => r.p.id === p.id) ? l.map((r) => r.p.id === p.id ? { ...r, t: qty(Math.min(p.stock, parseNum(r.t) + n)) } : r) : [...l, { p, t: qty(Math.min(p.stock, n)) }]) }
  useScanner((code) => { const r = resolveScan(code, items ?? []); beep(!!r); if (r) add(r.product, r.qty ?? 1); else toast('Bu kod topilmadi', 'err') }, true)
  const s = q.trim().toLowerCase(), found = s ? (items ?? []).filter((p) => full(p).toLowerCase().includes(s) || p.barcode?.includes(s)).slice(0, 8) : []
  const bad = rows.some((r) => !(parseNum(r.t) > 0) || parseNum(r.t) > r.p.stock), cost = rows.reduce((a, r) => a + parseNum(r.t) * r.p.buy_price, 0)
  async function save() {
    if (busy || !rows.length || bad) return
    if (!why) return toast('Sababini tanlang', 'err')
    if (why === 'Boshqa' && !note.trim()) return toast('Izohda sababini yozing', 'err')
    setBusy(true)
    try { const r = await api.stockOut(shop.id, rows.map((x) => ({ product_id: x.p.id, qty: parseNum(x.t) })), why, note.trim() || null); toast(`${r.items} ta tovar ombordan chiqarildi`); setRows([]); setWhy(''); setNote(''); await load(); await loadLog() }
    catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return (
    <>
      <ProductsHeader sub="Buzilgan, yo'qolgan yoki o'zingiz olgan tovar. Bu savdo hisoblanmaydi" />
      <div className="lb-cols">
        <section className="card pad so-f">
          <div className="search"><Icon name="search" /><input className="fld" data-scan="1" placeholder="Tovar nomi yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && found.length === 1) add(found[0]) }} aria-label="Tovar qidirish" /></div>
          {s && <div className="so-l">{found.map((p) => <button key={p.id} onClick={() => add(p)}><Thumb p={p} size={36} /><span><b>{full(p)}</b><small className="num">omborda {qty(p.stock, p.unit)}</small></span><Icon name="plus" size={18} /></button>)}{!found.length && <p className="muted">Topilmadi</p>}</div>}
          {!rows.length ? !s && <Empty icon="out" title="Tovarni tanlang" text="Qidiring yoki skanerlang." /> : rows.map((r) => { const v = parseNum(r.t), over = v > r.p.stock; return (
            <div className="so-r" key={r.p.id}><Thumb p={r.p} size={40} /><span><b>{full(r.p)}</b><small className={'num' + (over ? ' bad' : '')}>omborda {qty(r.p.stock, r.p.unit)}</small></span>
              <input className="fld num" inputMode="decimal" aria-label={full(r.p) + ' soni'} aria-invalid={over} value={r.t} onChange={(e) => setRows(rows.map((x) => x === r ? { ...r, t: e.target.value } : x))} /><button className="qb" aria-label="Olib tashlash" onClick={() => setRows(rows.filter((x) => x !== r))}><Icon name="x" size={16} /></button></div>) })}
          {rows.length > 0 && <>
            <div className="lb">Sababi<div className="row" style={{ gap: 6 }}>{WHY.map((w) => <button key={w} className={'chip' + (why === w ? ' on' : '')} aria-pressed={why === w} onClick={() => setWhy(w)}>{w}</button>)}</div></div>
            <input className="fld" placeholder={why === 'Boshqa' ? 'Sababini yozing' : 'Izoh (shart emas)'} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Izoh" />
            {owner && cost > 0 && <div className="so-c num"><span>Kirim narxida</span><b>{money(cost)} so'm</b></div>}
            <button className="btn big wide" disabled={busy || bad} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Ombordan chiqarish'}</button></>}
        </section>
        <section className="card"><div className="sec-h"><h2>Oxirgi chiqimlar</h2></div>
          {!log.length ? <Empty icon="clock" title="Hali chiqim yo'q" /> : log.slice(0, 40).map((x) => <div className="hm-r" key={x.id}><span className="hm-n"><b>{x.name}</b><small className="num">{dateOf(x.created_at)}{x.note ? `, ${x.note}` : ''}</small></span><b className="num">−{qty(x.qty, x.unit)}</b></div>)}
        </section>
      </div>
    </>
  )
}

export function CategoriesPage() {
  const { shop, role, reload } = useShop(), owner = role === 'owner', kind = useKind(), toast = useToast(), { items } = useProducts()
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null), [busy, setBusy] = useState(false)
  const own = shop.settings?.cats ?? [], built = kindOf(shop.shop_type).cats.map((c) => c.id)
  const count = (id: string) => (items ?? []).filter((p) => p.category === id).length, none = (items ?? []).filter((p) => !kind.cats.some((c) => c.id === p.category)).length
  async function store(cats: { id: string; name: string }[], ok: string) { setBusy(true); try { await api.saveSettings(shop.id, { cats }); await reload(); setEdit(null); toast(ok) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  function save() {
    if (!edit) return
    const name = edit.name.trim()
    if (!name) return toast('Nomini yozing', 'err')
    if (kind.cats.some((c) => c.id !== edit.id && c.label.toLowerCase() === name.toLowerCase())) return toast('Bunday kategoriya bor', 'err')
    const id = edit.id || 'c' + Date.now().toString(36)
    void store([...own.filter((c) => c.id !== id), { id, name }], 'Saqlandi')
  }
  return (
    <>
      <ProductsHeader sub="Tovarlarni guruhlash: kassada tez topiladi" />
      {owner && <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit({ id: '', name: '' })}><Icon name="plus" size={18} />Yangi kategoriya</button>}
      <div className="cg">{kind.cats.map((c) => <div className="card cg-c" key={c.id}><i><Icon name="folder" /></i><div><b>{c.label}</b><small className="num">{count(c.id)} ta tovar</small></div>
        {owner && <><button className="qb" aria-label={c.label + ' nomini o\'zgartirish'} onClick={() => setEdit({ id: c.id, name: c.label })}><Icon name="edit" size={16} /></button>{!built.includes(c.id) && <button className="qb" disabled={busy} aria-label={c.label + " ni o'chirish"} onClick={() => count(c.id) ? toast(`Avval ichidagi ${count(c.id)} ta tovarni boshqa kategoriyaga o'tkazing`, 'err') : void ask({ title: `"${c.label}" o'chirilsinmi?`, ok: "O'chirish", danger: true }).then((y) => { if (y) void store(own.filter((x) => x.id !== c.id), "O'chirildi") })}><Icon name="trash" size={16} /></button>}</>}</div>)}</div>
      {!kind.cats.length && <div className="card"><Empty icon="folder" title="Hali kategoriya yo'q" text={owner ? 'Masalan: Ichimliklar, Shirinliklar.' : undefined} /></div>}
      {none > 0 && kind.cats.length > 0 && <p className="muted sh-t num">{none} ta tovar kategoriyasiz. <Link to="/mahsulotlar">Mahsulotlar</Link> ro'yxatida belgilab, birdan o'tkazsangiz bo'ladi.</p>}
      {edit && <Sheet title={edit.id ? 'Nomini o\'zgartirish' : 'Yangi kategoriya'} onClose={() => setEdit(null)} onSubmit={save} foot={<><button type="button" className="btn sec" onClick={() => setEdit(null)}>Bekor</button><button className="btn" disabled={busy}>Saqlash</button></>}><label className="lb">Nomi<input className="fld" autoFocus maxLength={40} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label></Sheet>}
    </>
  )
}

export function SuppliersPage() {
  const { shop } = useShop(), toast = useToast(), { items } = useProducts()
  const [list, setList] = useState<Contact[] | null>(null), [q, setQ] = useState(''), [form, setForm] = useState<string | null>(null)
  const load = () => api.contacts(shop.id, 'supplier').then(setList).catch((e) => { setList([]); toast(errText(e), 'err') })
  useEffect(() => { void load() }, [shop.id])
  useFresh(() => { api.contacts(shop.id, 'supplier').then(setList).catch(() => {}) })
  const l = (list ?? []).filter((c) => matchPerson(c, q)), n = (id: string) => (items ?? []).filter((p) => p.supplier_id === id).length
  return (
    <>
      <ProductsHeader sub="Kimdan tovar olasiz va ularga qancha qarzingiz bor" />
      <div className="toolbar"><div className="grow search"><Icon name="search" /><input className="fld" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" /></div><button className="btn" onClick={() => setForm('')}><Icon name="plus" size={18} />Qo'shish</button></div>
      {!list ? <div className="card skel" style={{ height: 160 }} /> : !l.length ? <div className="card"><Empty icon="truck" title={list.length ? 'Topilmadi' : "Yetkazib beruvchi yo'q"} text={list.length ? undefined : "Shu yerda qo'shing yoki tovar qabul qilishda «Kimdan keldi» ga yozing."} /></div>
        : <div className="dbt-grid">{l.map((c) => <article className="card dbt-c" key={c.id}>
          <button className="dbt-open" onClick={() => setForm(c.id)}><span className="dbt-av" style={{ background: tint(c.name), width: 46, height: 46 }}>{c.photo_url ? <img src={c.photo_url} alt="" /> : initials(c.name)}</span><span className="dbt-n"><b>{c.name}</b><small className="num">{formatPhone(c.phone) || c.address || "telefon yo'q"}</small></span></button>
          <div className="dbt-meta num"><span>{n(c.id) ? `${n(c.id)} ta tovar` : 'Tovar biriktirilmagan'}</span><span className={c.balance > 0 ? 'bad' : ''}>{c.balance > 0 ? `qarzimiz ${money(c.balance)}` : "qarz yo'q"}</span></div>
          <div className="dbt-acts"><Link className="btn sec" to={`/qarzlar?kim=yetkazib&id=${c.id}`}><Icon name="book" size={18} />Hisob daftari</Link>{c.phone && <a className="btn sec" href={'tel:+' + phoneDigits(c.phone)} aria-label={c.name + "ga qo'ng'iroq qilish"}><Icon name="phone" size={18} /></a>}</div>
        </article>)}</div>}
      {form !== null && <ContactForm id={form || undefined} kind="supplier" onClose={() => setForm(null)} onSaved={async () => { setForm(null); await load() }} />}
    </>
  )
}

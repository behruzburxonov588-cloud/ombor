import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import type { WebItem } from '../shop/types'
import { money, parseMoney, parseNum, qty, unitLabel } from '../lib/format'
import { useShop } from '../session'
import { useKind } from '../lib/kind'
import { Icon } from '../components/Icon'
import { Thumb } from '../components/Thumb'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { Picker } from '../components/Picker'
import { DatePick } from '../components/DateField'
import { PhotoPicker } from '../components/PhotoPicker'
import { useToast } from '../components/Toast'
import { useFresh } from '../lib/fresh'
import { ask } from '../components/Ask'
import { Opt, Opts } from '../components/Opt'
import { Switch } from './bits'

export const PER = 60
export function Goods() {
  const { shop } = useShop(), toast = useToast(), kind = useKind(), [ps, setPs] = useState<Product[] | null>(null), [ws, setWs] = useState<Map<string, WebItem>>(new Map()), [q, setQ] = useState(''), [f, setF] = useState<'all' | 'on' | 'off'>('all'), [cat, setCat] = useState(''), [busy, setBusy] = useState(false), [edit, setEdit] = useState<Product | null>(null), [n, setN] = useState(PER)
  const load = () => Promise.all([api.products(shop.id), api.web.items(shop.id)]).then(([p, w]) => { setPs(p); setWs(new Map(w.map((x) => [x.product_id, x]))) }).catch((e) => { setPs((x) => x ?? []); toast(errText(e), 'err') })
  useEffect(() => { load() }, [shop.id])
  useFresh(() => { Promise.all([api.products(shop.id), api.web.items(shop.id)]).then(([p, w]) => { setPs(p); setWs(new Map(w.map((x) => [x.product_id, x]))) }).catch(() => {}) })
  const on = (id: string) => !!ws.get(id)?.on_sale, l = useMemo(() => (ps ?? []).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()) && (f === 'all' || (f === 'on') === on(p.id)) && (!cat || p.category === cat)), [ps, ws, q, f, cat]), count = (ps ?? []).filter((p) => on(p.id)).length
  async function pub(ids: string[], v: boolean) {
    setBusy(true)
    try { const k = await api.web.publish(shop.id, ids, v); toast(k < ids.length ? `${k} ta tovar qo'yildi. ${ids.length - k} tasida sotuv narxi yo'q` : v ? `${k} ta tovar internetga qo'yildi` : `${k} ta tovar internetdan olindi`, k ? 'ok' : 'err'); await load() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  if (!ps) return <div className="skel" style={{ height: 320 }} />
  if (!ps.length) return <Empty icon="box" title="Omborda tovar yo'q" text="Avval omborga tovar kiriting, keyin internetga qo'yasiz." to="/mahsulotlar/qabul" action="Tovar qabul qilish" />
  const off = l.filter((p) => !on(p.id)), live = l.filter((p) => on(p.id))
  const bulk = async (v: boolean) => { const t = v ? off : live; if (await ask({ title: v ? `${t.length} ta tovar internetga qo'yilsinmi?` : `${t.length} ta tovar internetdan olinsinmi?`, text: v ? "Mijozlar ularni ko'radi va buyurtma bera oladi." : "Mijozlar ularni ko'rmaydi. Omboringizda va kassada turaveradi.", ok: v ? "Qo'yish" : 'Olib tashlash', danger: !v })) void pub(t.map((p) => p.id), v) }
  return <div className="on-c"><div className="toolbar on-gt">{ps.length > 6 && <div className="grow search"><Icon name="search" /><input className="fld" aria-label="Tovar qidirish" placeholder="Tovar nomi" value={q} onChange={(e) => { setQ(e.target.value); setN(PER) }} /></div>}{ps.length > 12 && kind.cats.length > 0 && <Picker value={cat} title="Tovar turi" ariaLabel="Tovar turi" onChange={setCat} options={[{ value: '', label: 'Hamma turlar' }, ...kind.cats.map((c) => ({ value: c.id, label: c.label }))]} />}
    {count < ps.length ? <div className="seg-chips" role="group" aria-label="Holati">{([['all', `Hammasi ${ps.length}`], ['on', `Internetda ${count}`], ['off', `Qo'yilmagan ${ps.length - count}`]] as const).map(([k, t]) => <button key={k} className={'chip' + (f === k ? ' on' : '')} aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>)}</div> : <p className="on-all"><Icon name="check" size={18} stroke={2.6} />{ps.length} ta tovarning hammasi internetda</p>}
    {off.length > 1 && f !== 'on' ? <button className="btn on-blk" disabled={busy} onClick={() => bulk(true)}><Icon name="globe" size={18} />{off.length} tasini internetga qo'yish</button> : f === 'on' && live.length > 1 && <button className="btn sec on-blk" disabled={busy} onClick={() => bulk(false)}>{live.length} tasini olib tashlash</button>}</div>
    <div className="on-gg" key={f + cat}>{l.slice(0, n).map((p) => { const w = ws.get(p.id), base = w?.price ?? p.sell_price, free = p.stock - (p.reserved ?? 0), y = on(p.id); return <article className={'card on-g' + (y ? '' : ' off')} key={p.id}><button className="on-go" onClick={() => setEdit(p)} aria-label={p.name + ': narx va rasm'}><Thumb p={p} size={60} /><span><b>{p.name}{p.size ? ' ' + p.size : ''}</b><span className="on-pc num">{w?.off_price ? <><strong>{money(w.off_price)}</strong><s>{money(base)}</s></> : <strong>{money(base)}</strong>}<i>so'm</i></span><small className={'num' + (free > 0 ? '' : ' red')}>{free > 0 ? qty(free, p.unit) + ' bor' : 'Qolmagan'}</small></span></button>
        <span className="on-gr"><label className="sw"><input type="checkbox" aria-label={`${p.name}: internet-do'konda ko'rsatish`} checked={y} disabled={busy} onChange={(e) => pub([p.id], e.target.checked)} /><i /></label><button className="btn ghost on-ge" onClick={() => setEdit(p)}><Icon name="edit" size={16} />Narx, rasm</button></span></article> })}</div>
    {!l.length && <section className="card"><Empty icon="search" title="Topilmadi" /></section>}{l.length > n && <button className="btn sec on-more" onClick={() => setN(n + PER)}>Yana {Math.min(PER, l.length - n)} tasini ko'rsatish</button>}
    {edit && <Sheet title={edit.name} sub="Internet-do'kondagi ko'rinishi" onClose={() => setEdit(null)} wide><WebItemForm p={edit} item={ws.get(edit.id) ?? null} onSaved={() => { setEdit(null); load() }} /></Sheet>}</div>
}

/** Tovar oynasidagi "Onlayn" bo'limi: do'kon yoqilmagan bo'lsa yo'l ko'rsatadi */
export function WebItemTab({ p, onSaved }: { p: Product; onSaved: () => void }) {
  const { shop } = useShop(), [st, setSt] = useState<{ on: boolean; w: WebItem | null } | null>(null), [err, setErr] = useState('')
  useEffect(() => { api.web.admin(shop.id).then(async (a) => setSt({ on: !!a.store, w: a.store ? (await api.web.items(shop.id)).find((x) => x.product_id === p.id) ?? null : null })).catch((e) => setErr(errText(e))) }, [shop.id, p.id])
  if (err) return <div className="banner err"><Icon name="alert" />{err}</div>
  if (!st) return <div className="skel" style={{ height: 220 }} />
  return st.on ? <WebItemForm p={p} item={st.w} onSaved={onSaved} /> : <div className="empty2"><div className="empty2-ic"><Icon name="globe" size={28} /></div><b>Onlayn do'kon yoqilmagan</b><p>Yoqsangiz, bu tovarni internet orqali ham sotasiz.</p><Link to="/onlayn" className="btn">Onlayn do'kon haqida</Link></div>
}

const mon = (v: string) => (v.replace(/\D/g, '') ? money(parseMoney(v)) : '')
export function WebItemForm({ p, item, onSaved }: { p: Product; item: WebItem | null; onSaved: () => void }) {
  const { shop } = useShop(), toast = useToast(), [busy, setBusy] = useState(false)
  const [f, setF] = useState({ on_sale: item?.on_sale ?? true, price: item?.price ? money(item.price) : '', off: item?.off_price ? money(item.off_price) : '', until: item?.off_until ? new Date(Date.parse(item.off_until) + 5 * 3600000 - 1000).toISOString().slice(0, 10) : '', about: item?.about ?? '', photos: item?.photos ?? [], featured: item?.featured ?? false, max: item?.max_qty ? qty(item.max_qty) : '' })
  const base = parseMoney(f.price) || p.sell_price, off = parseMoney(f.off), low = p.buy_price > 0 && (off || base) < p.buy_price
  async function save() {
    if (busy) return
    if (off && off >= base) return toast("Chegirmali narx asosiy narxdan arzon bo'lsin", 'err')
    setBusy(true)
    try { await api.web.itemSave(shop.id, p.id, { on_sale: f.on_sale, price: parseMoney(f.price) || null, off_price: off || null, off_until: off && f.until ? new Date(Date.parse(f.until + 'T00:00:00+05:00') + 86400000).toISOString() : null, about: f.about.trim() || null, photos: f.photos, featured: f.featured, max_qty: parseNum(f.max) || null }); toast('Saqlandi'); onSaved() } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return <div className="on-if"><Switch on={f.on_sale} set={(v) => setF({ ...f, on_sale: v })} t="Internet-do'konda ko'rsatish" s={p.sell_price > 0 ? "Qoldiq tugasa, mijozga «Qolmagan» deb chiqadi" : "Avval sotuv narxini yozing"} />
    <div className="grid2"><label className="lb">Chegirmali narx, so'm<input className="fld num" inputMode="numeric" placeholder="Chegirma yo'q" value={f.off} onChange={(e) => setF({ ...f, off: mon(e.target.value) })} /></label>
      {off > 0 && <div className="lb">Chegirma qachongacha{f.until ? <span className="on-un"><DatePick label="Chegirma oxirgi kuni" value={f.until} onChange={(v) => setF({ ...f, until: v })} /><button type="button" className="qb" aria-label="Kunini olib tashlash" onClick={() => setF({ ...f, until: '' })}><Icon name="x" size={16} /></button></span> : <button type="button" className="btn sec" onClick={() => setF({ ...f, until: new Date(Date.now() + 7 * 86400000 + 5 * 3600000).toISOString().slice(0, 10) })}>Doim. Kun belgilash</button>}</div>}</div>
    {off > 0 && <p className="muted num">Mijoz ko'radi: <s>{money(base)}</s> <b>{money(off)} so'm</b>, −{Math.round((1 - off / base) * 100)}%</p>}{low && <div className="banner err"><Icon name="alert" />Bu narx kirim narxidan past: zarariga sotasiz.</div>}
    <Switch on={f.featured} set={(v) => setF({ ...f, featured: v })} t="Birinchi bo'lib ko'rsatish" s="Do'konning bosh sahifasida, tepada turadi" />
    <Opts t="Kerak bo'lsa qo'shing">
      <Opt ic="image" t="Yana rasm qo'yish" s="Tovarning boshqa tomonlari" v={f.photos.length ? `${f.photos.length} ta rasm` : ''}><div className="on-pics">{f.photos.map((u, i) => <PhotoPicker key={u + i} compact size={76} url={u} name={p.name} onChange={(v) => setF((x) => ({ ...x, photos: v ? x.photos.map((y, k) => (k === i ? v : y)) : x.photos.filter((_, k) => k !== i) }))} />)}{f.photos.length < 8 && <PhotoPicker key={'n' + f.photos.length} compact size={76} url={null} name={p.name} onChange={(v) => { if (v) setF((x) => ({ ...x, photos: [...x.photos, v] })) }} />}</div></Opt>
      <Opt ic="edit" t="Tovar haqida yozish" s="Tarkibi, qanday saqlash" v={f.about}><textarea className="fld" rows={3} maxLength={2000} aria-label="Tovar haqida" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} /></Opt>
      <Opt ic="cash" t="Internetdagi narxi" s={`Hozir kassadagidek: ${money(p.sell_price)} so'm`} v={f.price && f.price + " so'm"}><label className="lb">Internetdagi narxi, so'm<input className="fld num" inputMode="numeric" placeholder={money(p.sell_price)} value={f.price} onChange={(e) => setF({ ...f, price: mon(e.target.value) })} /></label></Opt>
      <Opt ic="bag" t="Bir kishiga nechta" s="Yozmasangiz, xohlagancha oladi" v={f.max && `${f.max} ${unitLabel(p.unit)}`}><label className="lb">Bitta buyurtmada ko'pi bilan, {unitLabel(p.unit)}<input className="fld num" inputMode="decimal" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value.replace(/[^\d.,]/g, '') })} /></label></Opt>
    </Opts>
    <button className="btn big" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>
}

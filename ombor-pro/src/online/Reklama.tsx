import { useEffect, useState, type CSSProperties } from 'react'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import type { Banner } from '../shop/types'
import { useShop } from '../session'
import { money } from '../lib/format'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { Picker } from '../components/Picker'
import { DatePick } from '../components/DateField'
import { PhotoPicker } from '../components/PhotoPicker'
import { Thumb } from '../components/Thumb'
import { useKind } from '../lib/kind'
import { useToast } from '../components/Toast'
import { CONF } from '../shop/shared'
import { LOOKS, daysTo, lookOf, seasonOf, today, untilText } from '../shop/season'
import { Seal } from '../shop/Bezak'
import { PhoneFrame, Switch } from './bits'
import type { P } from './Online'

type Place = NonNullable<Banner['place']>
const PLACE: [Place, string, string][] = [['katta', 'Katta', "Do'kon tepasida"], ['kichik', 'Kichik', 'Yonga suriladi'], ['panel', 'Aksiya', 'Tovarlar qatori bilan']]
const MAX = 12, blank: Banner = { photo: null, title: '', text: '', place: 'katta', look: 'brend' }
/** Tayyor namunalar: bosilsa maydonlar to'ladi, egasi faqat o'zgartiradi */
const READY = (): [string, Partial<Banner>][] => [
  ['Chegirma', { place: 'panel', look: 'olov', title: 'Chegirmalar', text: '' }],
  [seasonOf().id === 'yangiyil' ? 'Yangi yil' : 'Mavsum', { place: 'panel', look: seasonOf().look, title: seasonOf().title, text: seasonOf().text }],
  ['Yangi tovar', { place: 'katta', look: 'quyosh', title: 'Yangi keldi', text: 'Birinchi bo\'lib tatib ko\'ring' }],
  ["E'lon", { place: 'kichik', look: 'qor', title: '', text: '' }],
]

/** Reklama kichik ko'rinishda: do'konda qanday chiqsa, shunday */
function Mini({ b, p, col, n }: { b: Banner; p?: Product; col: string; n?: number }) {
  const l = lookOf(b.look), left = untilText(b.until)
  return <div className={'rk-m ' + (b.place ?? 'katta')} style={{ '--brand': col, '--on': '#fff', '--bg': l.bg, '--ik': l.ink, '--acc': l.acc } as CSSProperties}><span>{left && <em>{left}</em>}<b>{b.title || 'Sarlavha'}</b>{b.text && <small>{b.text}</small>}{b.place === 'panel' && <small>{n ? `${n} ta tovar` : 'Chegirmadagi hamma tovar'}</small>}</span>
    {b.place !== 'panel' && (b.photo || p) && <Seal>{b.photo ? <img src={b.photo} alt="" /> : <Thumb p={p!} size={-1} h={110} />}</Seal>}</div>
}

export function Reklama({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), s = a.store!, list = s.banners, conf = { ...CONF, ...s.conf }, [ps, setPs] = useState<Product[]>([]), [ed, setEd] = useState<{ i: number; b: Banner } | null>(null), [busy, setBusy] = useState(false), [k, setK] = useState(0)
  useEffect(() => { let on = true; Promise.all([api.products(shop.id), api.web.items(shop.id)]).then(([p, w]) => { const live = new Set(w.filter((x) => x.on_sale).map((x) => x.product_id)); if (on) setPs(p.filter((x) => live.has(x.id))) }).catch(() => {}); return () => { on = false } }, [shop.id])
  async function put(x: Parameters<typeof api.web.save>[1], msg: string) {
    if (busy) return false; setBusy(true)
    try { setA(await api.web.save(shop.id, x)); setK((n) => n + 1); toast(msg); return true } catch (e) { toast(errText(e), 'err'); return false } finally { setBusy(false) }
  }
  // Eski bannerlarda joyi yozilmagan edi: saqlashda aniq yoziladi, tartib o'zgarsa ham joyi adashmaydi
  const fix = (l: Banner[]) => l.map((b, i) => ({ ...b, place: b.place ?? (i ? 'kichik' : 'katta') } as Banner)), all = fix(list)
  const move = (i: number) => { const l = [...all]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; put({ banners: l }, "Tartib o'zgardi") }
  return <div className="on-lk"><div className="on-c">
    <section className="card"><div className="sec-h"><h2>Reklamalar</h2><button className="btn" disabled={list.length >= MAX} onClick={() => setEd({ i: -1, b: blank })}><Icon name="plus" size={18} />Reklama qo'shish</button></div>
      {all.map((b, i) => <div className="rk-r" key={i}><button className="rk-o" onClick={() => setEd({ i, b })} aria-label={(b.title || 'Reklama') + ': tahrirlash'}><Mini b={b} p={ps.find((x) => x.id === b.product)} col={s.color} n={b.items?.length} /></button>
        <span className="rk-i"><b>{PLACE.find((x) => x[0] === b.place)![1]}</b><small className={b.until && daysTo(b.until) < 0 ? 'bad' : ''}>{b.until ? (daysTo(b.until) < 0 ? "Muddati tugagan, ko'rinmayapti" : untilText(b.until)) : 'Doim turadi'}</small></span>
        {i > 0 && <button className="qb" disabled={busy} aria-label="Oldinga surish" title="Oldinga surish" onClick={() => move(i)}><Icon name="up" size={16} /></button>}</div>)}
      {!list.length && <p className="muted on-p">Hali reklama yo'q. Chegirma, yangi tovar yoki bayram haqida qo'shing: mijoz uni do'kon ochilishi bilan ko'radi.</p>}</section>
    <section className="card pad rk-s"><Switch on={conf.season !== 'off'} disabled={busy} set={(v) => put({ conf: { ...conf, season: v ? 'auto' : 'off' } }, v ? 'Bezak yoqildi' : "Bezak o'chirildi")} t="Bayram va fasl bezagi" s="Qishda qor va chiroqlar, bahorda gullar. Fasl almashsa, o'zi almashadi" />
      <Switch on={conf.ads_auto !== false} disabled={busy} set={(v) => put({ conf: { ...conf, ads_auto: v } }, v ? "O'zi chiqadigan reklama yoqildi" : "O'zi chiqadigan reklama o'chirildi")} t="Reklama o'zi chiqsin" s="Reklamangiz kam bo'lsa, bayram tabrigi va eng katta chegirma o'zi chiqadi" /></section>
  </div><aside className="on-pv"><PhoneFrame key={k} src={'/shop/' + s.slug} title="Do'koningiz ko'rinishi" /></aside>
    {ed && <Edit key={ed.i} isNew={ed.i < 0} b={ed.b} ps={ps} col={s.color} busy={busy} onClose={() => setEd(null)}
      onDel={async () => { if (await put({ banners: all.filter((_, j) => j !== ed.i) }, "Reklama o'chirildi")) setEd(null) }}
      onSave={async (b) => { if (await put({ banners: ed.i < 0 ? [...all, b] : all.map((x, j) => (j === ed.i ? b : x)) }, 'Reklama saqlandi')) setEd(null) }} />}
  </div>
}

function Edit({ b: b0, isNew, ps, col, busy, onSave, onDel, onClose }: { b: Banner; isNew: boolean; ps: Product[]; col: string; busy: boolean; onSave: (b: Banner) => void; onDel: () => void; onClose: () => void }) {
  const kind = useKind(), [b, setB] = useState(b0), [q, setQ] = useState(''), [sure, setSure] = useState(false), set = (x: Partial<Banner>) => setB((o) => ({ ...o, ...x })), panel = b.place === 'panel', items = b.items ?? []
  const ok = !!(b.title.trim() || (b.photo && !panel)), found = ps.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60)
  const go = b.product ? 'p:' + b.product : b.cat ? 'c:' + b.cat : ''
  return <Sheet title={isNew ? "Reklama qo'shish" : 'Reklama'} onClose={onClose} onSubmit={() => ok && onSave({ ...b, title: b.title.trim(), text: b.text.trim() })}
    foot={<>{!isNew && <button type="button" className={'btn ' + (sure ? 'red' : 'sec')} disabled={busy} onClick={() => (sure ? onDel() : setSure(true))}>{sure ? "Ha, o'chirilsin" : "O'chirish"}</button>}<button className="btn" disabled={!ok || busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></>}>
    <div className="rk-e">
      <Mini b={b} p={ps.find((x) => x.id === b.product)} col={col} n={items.length} />
      {isNew && <div className="rk-t" role="group" aria-label="Tayyor namunalar"><span>Tayyor namuna:</span>{READY().map(([t, x]) => <button type="button" className="chip" key={t} onClick={() => setB({ ...blank, ...x })}>{t}</button>)}</div>}
      <label className="lb">Sarlavha<input className="fld" maxLength={80} placeholder="Masalan: Mevalar arzonlashdi" value={b.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="lb">Qisqa matn (shart emas)<input className="fld" maxLength={140} placeholder="Masalan: Faqat shu hafta" value={b.text} onChange={(e) => set({ text: e.target.value })} /></label>
      <div className="lb">Turi<div className="rk-p" role="radiogroup" aria-label="Turi">{PLACE.map(([v, t, d]) => <button type="button" role="radio" aria-checked={b.place === v} className={b.place === v ? 'on' : ''} key={v} onClick={() => set({ place: v })}><b>{t}</b><small>{d}</small></button>)}</div></div>
      <div className="lb">Rangi<div className="rk-c" role="radiogroup" aria-label="Rangi">{LOOKS.map((l) => <button type="button" role="radio" aria-checked={lookOf(b.look).id === l.id} key={l.id} aria-label={l.label} title={l.label} style={{ background: l.id === 'brend' ? col : l.bg, color: l.id === 'brend' ? '#fff' : l.ink }} onClick={() => set({ look: l.id })}>{lookOf(b.look).id === l.id && <Icon name="check" size={20} stroke={3} />}</button>)}</div></div>
      {panel ? <div className="lb">Qaysi tovarlar?<small className="muted">{items.length ? `${items.length} ta tanlandi, ko'pi bilan 12 ta` : 'Tanlamasangiz, chegirmadagi hamma tovar chiqadi'}</small>
        {ps.length > 8 && <input className="fld" placeholder="Tovar nomi" aria-label="Tovar qidirish" value={q} onChange={(e) => setQ(e.target.value)} />}
        <div className="rk-g">{found.map((p) => { const on = items.includes(p.id); return <label key={p.id} className={on ? 'on' : ''}><input type="checkbox" checked={on} disabled={!on && items.length >= 12} onChange={() => set({ items: on ? items.filter((x) => x !== p.id) : [...items, p.id] })} /><Thumb p={p} size={36} /><span>{p.name}{p.size ? ' ' + p.size : ''}</span><small className="num">{money(p.sell_price)}</small></label> })}{!ps.length && <p className="muted">Avval «Mahsulotlar» bo'limida tovarni internetga qo'ying.</p>}</div></div>
        : <><div className="lb">Bosilganda nima ochiladi?<Picker value={go} title="Nima ochiladi?" ariaLabel="Bosilganda nima ochiladi" onChange={(v) => set({ product: v.startsWith('p:') ? v.slice(2) : null, cat: v.startsWith('c:') ? v.slice(2) : null })} options={[{ value: '', label: 'Hamma tovarlar' }, ...kind.cats.map((c) => ({ value: 'c:' + c.id, label: c.label })), ...ps.map((p) => ({ value: 'p:' + p.id, label: p.name + (p.size ? ' ' + p.size : ''), hint: money(p.sell_price) + " so'm" }))]} /></div>
          <div className="lb">Rasm (shart emas)<div className="rk-ph"><PhotoPicker max={1200} size={96} url={b.photo} name={b.title} onChange={(photo) => set({ photo })} /></div>{b.product && !b.photo && <small className="muted">Tovarning o'z rasmi chiqadi</small>}</div></>}
      <div className="lb">Oxirgi kuni (shart emas)<DatePick empty value={b.until ?? ''} min={today()} label="Oxirgi kuni" onChange={(v) => set({ until: v || null })} /><small className="muted">Shu kundan keyin reklama o'zi yo'qoladi</small></div>
    </div></Sheet>
}

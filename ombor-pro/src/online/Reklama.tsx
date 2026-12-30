import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import type { Banner, WebItem } from '../shop/types'
import { useShop } from '../session'
import { money, parseMoney } from '../lib/format'
import { stockPhoto } from '../lib/tovar-rasm'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { Picker } from '../components/Picker'
import { DatePick } from '../components/DateField'
import { PhotoPicker } from '../components/PhotoPicker'
import { Opt, Opts } from '../components/Opt'
import { Thumb } from '../components/Thumb'
import { useKind } from '../lib/kind'
import { useToast } from '../components/Toast'
import { CONF } from '../shop/shared'
import { LOOKS, daysTo, lookOf, running, seasonOf, today, untilText } from '../shop/season'
import { autoAds, cut, festEnd, placeOf, saves, type Auto } from '../shop/auto'
import { Seal, SeasonArt } from '../shop/Bezak'
import { PhoneFrame, Switch } from './bits'
import type { P } from './Online'

const MAX = 12, PER = 8, blank: Banner = { photo: null, title: '', text: '', place: 'katta', look: 'brend' }

/** Tovar internetdagi narxi bilan */
interface Tv { id: string; p: Product; w?: WebItem; name: string; base: number; price: number; old: number | null; until: string | null; live: boolean; has: boolean }
const lastDay = (w?: WebItem) => (w?.off_until ? new Date(Date.parse(w.off_until) + 5 * 3600000 - 1000).toISOString().slice(0, 10) : null)
function tovar(p: Product, w?: WebItem): Tv {
  const base = w?.price ?? p.sell_price, d = lastDay(w), off = w?.off_price && w.off_price < base && (!d || daysTo(d) >= 0) ? w.off_price : null
  return { id: p.id, p, w, name: p.name + (p.size ? ' ' + p.size : ''), base, price: off ?? base, old: off ? base : null, until: off ? d : null, live: !!w?.on_sale, has: p.stock - (p.reserved ?? 0) > 0 }
}
const goods = (b: Banner, ts: Tv[]) => (b.items?.length ? b.items.map((id) => ts.find((x) => x.id === id)).filter((x): x is Tv => !!x) : ts.filter((x) => (b.cat ? x.p.category === b.cat : x.old))).filter((x) => x.live && x.has)

/** Reklama kichik ko'rinishda: do'konda qanday chiqsa, shunday */
function Mini({ b, t, col, list, count }: { b: Banner; t?: Tv; col: string; list?: Tv[]; count?: string | null }) {
  const l = lookOf(b.look), left = count ?? untilText(b.until), text = b.text || (t ? saves(t) : ''), fest = seasonOf(), panel = b.place === 'panel', pic = !panel && !!(b.photo || t), art = !panel && !pic && b.look === fest.look
  return <div className={'rk-m ' + (b.place ?? 'katta') + (pic || art ? '' : ' full')} style={{ '--brand': col, '--on': '#fff', '--bg': l.bg, '--ik': l.ink, '--acc': l.acc } as CSSProperties}>
    <span className="rk-mt">{left && <em>{left}</em>}<b>{b.title || (b.photo ? '' : "Sarlavha shu yerda")}</b>{text && <small>{text}</small>}{panel && !!list?.length && <span className="rk-mg">{list.slice(0, 5).map((x) => <Thumb key={x.id} p={x.p} size={44} />)}{list.length > 5 && <i>+{list.length - 5}</i>}</span>}</span>
    {pic && <Seal>{b.photo ? <img src={b.photo} alt="" /> : <Thumb p={t!.p} size={-1} h={110} />}</Seal>}{pic && t && <span className="rk-mp num"><b>{money(t.price)} so'm</b>{t.old && <s>{money(t.old)}</s>}</span>}
    {art && <SeasonArt id={fest.id} />}</div>
}

export function Reklama({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), s = a.store!, conf = { ...CONF, ...s.conf }, [ts, setTs] = useState<Tv[] | null>(null), [ed, setEd] = useState<{ i: number; b: Banner } | null>(null), [busy, setBusy] = useState(false), [k, setK] = useState(0), [q, setQ] = useState(''), [n, setN] = useState(PER)
  const load = async () => { const [p, w] = await Promise.all([api.products(shop.id), api.web.items(shop.id)]), m = new Map(w.map((x) => [x.product_id, x])); return p.filter((x) => x.sell_price > 0).map((x) => tovar(x, m.get(x.id))) }
  useEffect(() => { let on = true; load().then((l) => { if (on) setTs(l) }).catch((e) => { if (on) { setTs([]); toast(errText(e), 'err') } }); return () => { on = false } }, [shop.id]) // eslint-disable-line react-hooks/exhaustive-deps
  async function put(x: Parameters<typeof api.web.save>[1], msg: string, before?: () => Promise<void>) {
    if (busy) return false; setBusy(true)
    try { await before?.(); const y = await api.web.save(shop.id, x); if (before) load().then(setTs).catch(() => {}); setA(y); setK((v) => v + 1); toast(msg); return true } catch (e) { toast(errText(e), 'err'); return false } finally { setBusy(false) }
  }
  const all = s.banners.map((b, i) => ({ ...b, place: placeOf(b, i) } as Banner)), l = ts ?? [], full = all.length >= MAX, fest = seasonOf()
  const autos = useMemo(() => ts && autoAds(s.banners, conf, ts.filter((x) => x.live && x.has && (x.p.photo_url || x.w?.photos.length || stockPhoto(x.p.name))).map((x) => ({ id: x.id, name: x.name, price: x.price, old: x.old }))), [ts, s]) // eslint-disable-line react-hooks/exhaustive-deps
  const ofTovar = (t: Tv): Banner => ({ ...blank, title: t.name, product: t.id, look: t.old ? 'olov' : 'brend', until: t.until })
  const ofAuto = (x: Auto): Banner => { const t = l.find((y) => y.id === x.product); return t ? ofTovar(t) : { ...blank, title: x.title, text: x.text, look: x.look, until: x.key === 'fasl' ? festEnd() : null } }
  const move = (i: number) => { const c = [...all]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; put({ banners: c }, "Tartib o'zgardi") }
  const find = l.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())).map((t, i) => ({ t, i, r: (t.has ? 4 : 0) + (t.old ? 2 : 0) + (t.live ? 1 : 0) })).sort((x, y) => y.r - x.r || x.i - y.i).map((x) => x.t)
  const state = (b: Banner): [string, boolean] => {
    if (!running(b)) return ["Muddati tugagan, ko'rinmayapti", true]
    if (ts && b.place === 'panel' && !goods(b, l).length) return ["Tovari yo'q, ko'rinmayapti", true]
    const t = b.product && ts ? l.find((x) => x.id === b.product) : null
    if (t && !t.live) return ["Tovar internetda yo'q", true]
    if (t && !t.has) return ['Tovar qolmagan', true]
    return [untilText(b.until) ?? 'Doim turadi', false]
  }
  const more: [string, string, string, Banner][] = [
    ['tag', 'Chegirmadagi tovarlar', 'Bir nechta tovar birga', { ...blank, place: 'panel', look: 'olov', title: 'Chegirmalar' }],
    ['spark', fest.id === 'yangiyil' ? 'Yangi yil tabrigi' : 'Fasl tabrigi', 'Rasmi va yozuvi tayyor', { ...blank, look: fest.look, title: fest.title, text: fest.text, until: festEnd() }],
    ['image', "O'z rasmim bilan", 'Yozuvini ham yozasiz', { ...blank }],
  ]
  return <div className="on-lk"><div className="on-c">
    <section className="card rk-n"><header><div><h2>Qaysi tovarni reklama qilamiz?</h2><p>Tovarni bosing, reklamasi o'zi tayyor bo'ladi</p></div>
      {l.length > PER && <div className="search"><Icon name="search" /><input className="fld" aria-label="Tovar qidirish" placeholder="Tovar nomi" value={q} onChange={(e) => { setQ(e.target.value); setN(PER) }} /></div>}</header>
      {full && <p className="rk-w">12 ta reklama bor, bundan ko'p qo'yilmaydi. Keraksizini o'chiring.</p>}
      {!ts ? <div className="skel" style={{ height: 190 }} /> : !l.length ? <p className="rk-w">Omborda narxi yozilgan tovar yo'q. <Link to="/mahsulotlar/qabul">Tovar qabul qilish</Link></p>
        : <div className="rk-ts">{find.slice(0, n).map((t) => <button key={t.id} className="rk-t1" disabled={full} onClick={() => setEd({ i: -1, b: ofTovar(t) })} aria-label={t.name + ': reklama qilish'}><span className="rk-tp"><Thumb p={t.p} size={-1} h={104} />{t.old ? <em>−{cut(t)}%</em> : null}<i><Icon name="plus" size={18} stroke={2.4} /></i></span><b>{t.name}</b><small className="num">{t.has ? <><span>{money(t.price)} so'm</span>{t.old && <s>{money(t.old)}</s>}</> : <span className="red">Qolmagan</span>}</small></button>)}</div>}
      {ts && !!l.length && !find.length && <p className="rk-w">Bunday tovar topilmadi</p>}
      {find.length > n && <button className="btn sec rk-mr" onClick={() => setN(n + PER * 2)}>Yana ko'rsatish</button>}
      <div className="rk-o3">{more.map(([ic, t, d, b]) => <button key={t} disabled={full} onClick={() => setEd({ i: -1, b })}><i><Icon name={ic} size={20} /></i><span><b>{t}</b><small>{d}</small></span></button>)}</div>
    </section>
    {(all.length > 0 || !!autos?.length) && <section className="rk-a"><h2>Do'kondagi reklamalar</h2><div className="rk-l">
      {all.map((b, i) => { const [st, bad] = state(b), go = () => setEd({ i, b }); return <article className={'card rk-c1' + (bad ? ' bad' : '')} key={i + b.title}><button className="rk-o" onClick={go} aria-label={(b.title || 'Reklama') + ': tuzatish'}><Mini b={b} t={l.find((x) => x.id === b.product)} col={s.color} list={goods(b, l)} /></button>
        <footer><small className={bad ? 'red' : ''}>{st}</small>{i > 0 && <button className="qb" disabled={busy} aria-label="Oldinga surish" title="Oldinga surish" onClick={() => move(i)}><Icon name="up" size={16} /></button>}<button className="btn sec" onClick={go}><Icon name="edit" size={16} />Tuzatish</button></footer></article> })}
      {autos?.map((x) => { const go = () => setEd({ i: -1, b: ofAuto(x) }); return <article className="card rk-c1" key={x.key}><button className="rk-o" disabled={full} onClick={go} aria-label={x.title + ': tuzatish'}><Mini b={{ ...blank, title: x.title, text: x.text, look: x.look }} t={l.find((y) => y.id === x.product)} col={s.color} count={x.count} /></button>
        <footer><small>Dastur o'zi qo'ygan</small><button className="btn sec" disabled={full} onClick={go}><Icon name="edit" size={16} />Tuzatish</button></footer></article> })}</div></section>}
    <section className="card pad rk-s"><Switch on={conf.ads_auto !== false} disabled={busy} set={(v) => put({ conf: { ...conf, ads_auto: v } }, v ? "Dastur reklamani o'zi qo'yadi" : "Dastur o'zi reklama qo'ymaydi")} t="Reklamani dastur o'zi qo'ysin" s="Siz qo'ymasangiz, bayram tabrigi va chegirmangiz chiqadi" />
      <Switch on={conf.season !== 'off'} disabled={busy} set={(v) => put({ conf: { ...conf, season: v ? 'auto' : 'off' } }, v ? 'Bezak yoqildi' : "Bezak o'chirildi")} t="Bayram va fasl bezagi" s="Qishda qor va archa, bahorda gullar. O'zi almashadi" /></section>
  </div><aside className="on-pv"><PhoneFrame key={k} src={'/shop/' + s.slug} title="Do'koningiz ko'rinishi" /></aside>
    {ed && <Edit key={ed.i + (ed.b.product ?? ed.b.title)} isNew={ed.i < 0} b={ed.b} ts={l} col={s.color} busy={busy} onClose={() => setEd(null)}
      onDel={async () => { const t = l.find((x) => x.id === ed.b.product); if (await put({ banners: all.filter((_, j) => j !== ed.i) }, t?.old ? "Reklama o'chirildi. Tovar narxi chegirmada qoldi" : "Reklama o'chirildi")) setEd(null) }}
      onSave={async (b, item) => { if (await put({ banners: ed.i < 0 ? [...all, b] : all.map((x, j) => (j === ed.i ? b : x)) }, ed.i < 0 ? "Reklama do'konga chiqdi" : 'Reklama saqlandi', item && b.product ? () => api.web.itemSave(shop.id, b.product!, item) : undefined)) setEd(null) }} />}
  </div>
}

type Item = Parameters<typeof api.web.itemSave>[2]
const round = (v: number) => { const s = v >= 50000 ? 500 : v >= 1000 ? 100 : 10; return Math.max(1, Math.round(v / s) * s) }

function Edit({ b: b0, isNew, ts, col, busy, onSave, onDel, onClose }: { b: Banner; isNew: boolean; ts: Tv[]; col: string; busy: boolean; onSave: (b: Banner, item?: Item) => void; onDel: () => void; onClose: () => void }) {
  const kind = useKind(), [b, setB] = useState(b0), [q, setQ] = useState(''), [sure, setSure] = useState(false), set = (x: Partial<Banner>) => setB((o) => ({ ...o, ...x })), panel = b.place === 'panel', items = b.items ?? []
  const t0 = b.product ? ts.find((x) => x.id === b.product) : undefined, start = (t?: Tv) => (t?.old ? money(t.price) : '')
  const [off, setOff] = useState(start(t0)), [day, setDay] = useState(false), sum = parseMoney(off)
  // Narx oynada o'zgarsa, namuna darrov yangi narxni ko'rsatadi
  const cheap = !!t0 && sum > 0 && sum < t0.base, t = t0 && { ...t0, price: cheap ? sum : t0.base, old: cheap ? t0.base : null }, wrong = !!t0 && sum > 0 && sum >= t0.base, loss = !!t && t.p.buy_price > 0 && t.price < t.p.buy_price
  const list = goods(b, ts), ok = !!(b.title.trim() || (b.photo && !panel)) && !wrong && (!panel || list.length > 0), found = ts.filter((x) => x.live && x.has && x.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60)
  const pick = (id: string) => { const x = ts.find((y) => y.id === id); if (!x) return; set({ product: id, title: x.name, photo: null, look: x.old ? 'olov' : b.look, until: x.until ?? b.until }); setOff(start(x)); setDay(false) }
  function save() {
    if (!ok) return
    let item: Item | undefined
    if (t0) {
      const priced = off !== start(t0), dated = cheap && day
      if (priced || dated || !t0.live) item = { on_sale: true, price: t0.w?.price ?? null, off_price: cheap ? sum : null, off_until: !cheap ? null : priced || dated ? (b.until ? new Date(Date.parse(b.until + 'T00:00:00+05:00') + 86400000).toISOString() : null) : t0.w?.off_until ?? null, about: t0.w?.about ?? null, photos: t0.w?.photos ?? [], featured: t0.w?.featured ?? false, max_qty: t0.w?.max_qty ?? null }
    }
    onSave({ ...b, title: b.title.trim(), text: b.text.trim() }, item)
  }
  const place = (['katta', 'kichik'] as const), photo = <div className="rk-ph"><PhotoPicker max={1200} size={96} url={b.photo} name={b.title} onChange={(v) => set({ photo: v })} /></div>
  return <Sheet title={isNew ? 'Yangi reklama' : 'Reklamani tuzatish'} onClose={onClose} onSubmit={save}
    foot={<>{!isNew && <button type="button" className={'btn ' + (sure ? 'red' : 'sec')} disabled={busy} onClick={() => (sure ? onDel() : setSure(true))}>{sure ? "Ha, o'chirilsin" : "O'chirish"}</button>}<button className="btn" disabled={!ok || busy}>{busy ? 'Saqlanmoqda…' : isNew ? "Do'konga chiqarish" : 'Saqlash'}</button></>}>
    <div className="rk-e">
      <div className="rk-v"><Mini b={b} t={t} col={col} list={list} /></div>
      {b.product && <div className="lb">Tovar<Picker value={b.product} title="Tovarni tanlang" ariaLabel="Tovar" onChange={pick} options={[...(t0 ? [] : [{ value: b.product, label: "Tovar o'chirilgan" }]), ...ts.map((x) => ({ value: x.id, label: x.name, hint: money(x.price) + " so'm" }))]} /></div>}
      {t0 && !t0.live && <p className="rk-i1"><Icon name="globe" size={18} />Bu tovar internetda yo'q. Saqlasangiz, internetga ham qo'yiladi.</p>}
      {t0 && !t0.has && <p className="rk-i1 bad"><Icon name="alert" size={18} />Bu tovar omborda qolmagan. Mijoz uni sotib ololmaydi.</p>}
      {t0 && <div className="lb">Narxini tushirasizmi?<div className="rk-d"><button type="button" className={'chip' + (sum ? '' : ' on')} aria-pressed={!sum} onClick={() => setOff('')}>Yo'q</button>{[10, 20, 30].map((v) => { const x = round(t0.base * (1 - v / 100)), on = sum === x; return <button type="button" key={v} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { setOff(money(x)); if (b.look === 'brend') set({ look: 'olov' }) }}>−{v}%</button> })}
        <span className="rk-dn"><input className="fld num" inputMode="numeric" aria-label="Yangi narxi, so'm" aria-invalid={wrong} placeholder={money(t0.base)} value={off} onChange={(e) => setOff(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} /><i>so'm</i></span></div>
        {wrong ? <small className="red">Yangi narx {money(t0.base)} so'mdan arzon bo'lsin</small> : loss ? <small className="red">Bu narx kirim narxidan past: zarariga sotasiz</small> : cheap ? <small className="muted">Faqat internet-do'konda. Kassadagi narx o'zgarmaydi</small> : null}</div>}
      <label className="lb">Sarlavha<input className="fld" maxLength={80} placeholder="Masalan: Mevalar arzonlashdi" value={b.title} onChange={(e) => set({ title: e.target.value })} /></label>
      {!panel && !b.product && <div className="lb">Rasm{photo}</div>}
      {panel && <div className="lb">Qaysi tovarlar?<small className={list.length ? 'muted' : 'red'}>{items.length ? `${items.length} ta tanlandi, ko'pi bilan 12 ta` : list.length ? `Tanlamasangiz, chegirmadagi hammasi chiqadi: ${list.length} ta` : "Hozir chegirmada tovar yo'q. Pastdan tanlang"}</small>
        {ts.length > 8 && <input className="fld" placeholder="Tovar nomi" aria-label="Tovar qidirish" value={q} onChange={(e) => setQ(e.target.value)} />}
        <div className="rk-g">{found.map((p) => { const on = items.includes(p.id); return <label key={p.id} className={on ? 'on' : ''}><input type="checkbox" checked={on} disabled={!on && items.length >= 12} onChange={() => set({ items: on ? items.filter((x) => x !== p.id) : [...items, p.id] })} /><Thumb p={p.p} size={40} /><span>{p.name}</span><small className="num">{money(p.price)}</small></label> })}{!found.length && <p className="muted">{q ? 'Bunday tovar topilmadi' : "Avval «Tovarlar» bo'limida tovarni internetga qo'ying"}</p>}</div></div>}
      <div className="lb">Rangi<div className="rk-c" role="radiogroup" aria-label="Rangi">{LOOKS.map((x) => <button type="button" role="radio" aria-checked={lookOf(b.look).id === x.id} key={x.id} aria-label={x.label} title={x.label} style={{ background: x.id === 'brend' ? col : x.bg, color: x.id === 'brend' ? '#fff' : x.ink }} onClick={() => set({ look: x.id })}>{lookOf(b.look).id === x.id && <Icon name="check" size={20} stroke={3} />}</button>)}</div></div>
      <Opts t="Kerak bo'lsa qo'shing">
        <Opt ic="edit" t="Qisqa yozuv" s={t?.old ? "Yozmasangiz, qancha arzonligi chiqadi" : 'Masalan: Faqat shu hafta'} v={b.text}><input className="fld" maxLength={140} aria-label="Qisqa yozuv" value={b.text} onChange={(e) => set({ text: e.target.value })} /></Opt>
        <Opt ic="calendar" t="Oxirgi kuni" s={cheap ? "Shu kundan keyin reklama ham, chegirma ham tugaydi" : "Shu kundan keyin reklama o'zi yo'qoladi"} v={b.until ? untilText(b.until) ?? 'Muddati tugagan' : ''}><DatePick empty value={b.until ?? ''} min={today()} label="Oxirgi kuni" onChange={(v) => { set({ until: v || null }); setDay(true) }} /></Opt>
        {b.product && <Opt ic="image" t="Boshqa rasm qo'yish" s="Hozir tovarning o'z rasmi turibdi" v={b.photo ? "O'z rasmingiz" : ''}>{photo}</Opt>}
        {!panel && <Opt ic="menu" t="Qayerda tursin" v={b.place === 'kichik' ? 'Pastroqda, kichik' : 'Tepada, katta'}><div className="rk-p" role="radiogroup" aria-label="Qayerda tursin">{place.map((v) => <button type="button" role="radio" aria-checked={b.place === v} className={b.place === v ? 'on' : ''} key={v} onClick={() => set({ place: v })}><b>{v === 'katta' ? 'Katta' : 'Kichik'}</b><small>{v === 'katta' ? "Do'kon tepasida" : 'Pastroqda, yonma-yon'}</small></button>)}</div></Opt>}
        {!panel && !b.product && <Opt ic="link" t="Bosilganda nima ochiladi" v={b.cat ? kind.cats.find((c) => c.id === b.cat)?.label ?? b.cat : 'Hamma tovarlar'}><Picker value={b.cat ?? ''} title="Nima ochiladi?" ariaLabel="Bosilganda nima ochiladi" onChange={(v) => set({ cat: v || null })} options={[{ value: '', label: 'Hamma tovarlar' }, ...kind.cats.map((c) => ({ value: c.id, label: c.label }))]} /></Opt>}
      </Opts>
    </div></Sheet>
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { formatPhone, money, phoneDigits, qty as fq } from '../lib/format'
import type { OrderForm, Quote, WebAddress, WebOrder } from './types'
import { errText, lost } from './err'
import { DAYS, PAYS, openNow, owes } from './shared'
import { TelField, local } from './Login'
import { PayBox } from './Chat'
import { useStore } from './ctx'
import { Blank, Pic, Sheet, Shelf, Skel, Stepper, Top } from './bits'
import { AddressForm } from './Address'

/** Narx va qoldiqni server hisoblaydi. Savat o'zgarganda qayta so'raladi */
function useQuote(f: OrderForm) {
  const { api, slug, cart, items, me } = useStore(), [q, setQ] = useState<Quote | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0), key = JSON.stringify([cart, me?.me?.user_id, f.pay, f.kind, f.zone, f.lat, f.lng, n, items?.length])
  useEffect(() => {
    if (!cart.length) { setQ(null); return }
    let on = true; const t = setTimeout(() => api.quote(slug, cart, f).then((x) => { if (on) { setQ(x); setErr('') } }).catch((e) => { if (on) setErr(errText(e)) }), q ? 250 : 0)
    return () => { on = false; clearTimeout(t) }
  }, [key])
  return { q, err, again: () => setN((x) => x + 1) }
}
const Sum = ({ q, kind }: { q: Quote; kind: 'pickup' | 'delivery' }) => <dl className="sum"><div><dt>Tovarlar</dt><dd>{money(q.items_total + q.off)}</dd></div>{q.off > 0 && <div className="good"><dt>Chegirma</dt><dd>−{money(q.off)}</dd></div>}{kind === 'delivery' && <div><dt>Yetkazib berish</dt><dd>{q.fee ? money(q.fee) : 'bepul'}</dd></div>}<div className="tot"><dt>Jami</dt><dd key={q.total}>{money(q.total)} so'm</dd></div>{q.dep > 0 && <><div className="dep"><dt>Oldindan kartaga</dt><dd>{money(q.dep)}</dd></div>{q.dep < q.total && <div><dt>Olganda to'laysiz</dt><dd>{money(q.total - q.dep)}</dd></div>}</>}</dl>

export function Cart() {
  const s = useStore(), c = s.store.conf, base = `/shop/${s.slug}`, { q, err, again } = useQuote({ kind: c.pickup ? 'pickup' : 'delivery', pay: 'cash', zone: c.zones[0]?.name }), msgs = new Map(q?.items.map((i) => [i.id, i]))
  if (!s.items) return <><Top title="Savat" />{s.err ? <Blank icon="alert" title="Yuklanmadi" text={s.err}><button className="btn" onClick={() => s.reload()}>Qayta urinish</button></Blank> : <Skel n={2} />}</>
  if (!s.cart.length) return <><Top title="Savat" /><Blank icon="bag" title="Savat bo'sh" text="Yoqqan tovaringizdagi qo'shish tugmasini bosing."><Link className="btn" to={base + '/katalog'}>Tovarlarni ko'rish</Link></Blank><Shelf title="Ko'p sotilayotgan" list={[...s.items].filter((p) => p.has && p.pop > 0).sort((a, b) => b.pop - a.pop).slice(0, 10)} /></>
  const bad = q?.items.some((i) => i.msg), left = q && c.free_from > 0 && c.delivery && q.items_total < c.free_from ? c.free_from - q.items_total : 0, min = q && q.items_total < c.min_order ? c.min_order - q.items_total : 0
  const drop = (id: string) => { const was = s.cart; s.setQty(id, 0); s.say('Savatdan olindi', { act: { label: 'Qaytarish', run: () => s.setCart(was) } }) }
  const fix = () => { s.setCart(s.cart.flatMap((r) => { const m = msgs.get(r.id); return !m?.msg ? [r] : (m.left ?? 0) > 0 ? [{ id: r.id, qty: m.unit === 'dona' ? Math.floor(m.left!) : m.left! }] : [] })); s.reload() }
  return <><Top title="Savat"><button type="button" className="txtb" onClick={() => { const was = s.cart; s.setCart([]); s.say('Savat tozalandi', { act: { label: 'Qaytarish', run: () => s.setCart(was) } }) }}>Tozalash</button></Top>
    <div className="two"><ul className="lines">{s.cart.map((r) => { const p = s.byId.get(r.id), m = msgs.get(r.id); return <li key={r.id} className={m?.msg ? 'bad' : ''}>
      <Link to={`${base}/t/${r.id}`} className="shot" tabIndex={-1} aria-hidden><Pic src={p?.photo ?? p?.photos[0]} name={p?.name ?? 'Tovar'} /></Link>
      <div><Link to={`${base}/t/${r.id}`}>{p?.name ?? m?.name ?? 'Tovar'}</Link>{m?.msg ? <em>{m.msg}</em> : p && <small>{money(p.price)} so'm × {fq(r.qty, p.unit)}</small>}<b>{money((p?.price ?? 0) * r.qty)}</b></div>
      {p?.has ? <Stepper p={p} /> : <button type="button" className="rb" aria-label="Savatdan olish" onClick={() => drop(r.id)}><Icon name="trash" size={18} /></button>}</li> })}</ul>
      <aside className="panel">
        {q && <Sum q={q} kind="pickup" />}
        {left > 0 && <div className="free"><span>Yana {money(left)} so'mlik olsangiz, yetkazib berish bepul</span><i style={{ '--p': q!.items_total / c.free_from } as React.CSSProperties} /></div>}
        {err && <p className="err" role="alert">{err} <button type="button" onClick={again}>Qayta hisoblash</button></p>}
        {bad ? <button className="btn wide" onClick={fix}>Borini qoldirib davom etish</button> : min > 0 ? <button className="btn wide" disabled>Yana {money(min)} so'm kerak</button> : <Link className={'btn wide' + (q ? '' : ' dis')} to={base + '/rasmiy'}>Rasmiylashtirish{q && <b>{money(q.items_total)}</b>}</Link>}
        <p className="hint">{c.min_order > 0 ? `Eng kam buyurtma ${money(c.min_order)} so'm. ` : ''}Tovar buyurtma berilganda band qilinadi.</p>
      </aside></div></>
}

/** Yaqin ikki kunning ikki soatlik oraliqlari, ish vaqti ichida */
function slotsOf(hours: Record<string, [string, string]>, prep: number) {
  const out: { day: string; list: string[] }[] = [], any = Object.keys(hours).length > 0, base = Date.now() + 5 * 3600000
  for (let i = 0; i < 7 && out.length < 2; i++) {
    const d = new Date(base + i * 86400000), h = any ? hours[d.getUTCDay() || 7] : ['09:00', '21:00'] as [string, string]; if (!h) continue
    const from = Number(h[0].slice(0, 2)) + (h[0].endsWith('00') ? 0 : 1), to = Number(h[1].slice(0, 2)), min = i ? 0 : new Date(base).getUTCHours() + prep / 60 + new Date(base).getUTCMinutes() / 60, list = []
    for (let x = from; x + 2 <= to; x += 2) if (x >= min) list.push(`${String(x).padStart(2, '0')}:00–${String(x + 2).padStart(2, '0')}:00`)
    if (list.length) out.push({ day: i === 0 ? 'Bugun' : i === 1 ? 'Ertaga' : DAYS[(d.getUTCDay() || 7) - 1], list })
  }
  return out
}
export function Checkout() {
  const s = useStore(), go = useNavigate(), c = s.store.conf, base = `/shop/${s.slug}`, me = s.me?.me, KEY = 'ombor-urinish-' + s.store.id
  const [kind, setKind] = useState<'pickup' | 'delivery'>(c.pickup && !(c.delivery && me?.addresses.length) ? 'pickup' : 'delivery'), [ai, setAi] = useState(0), [pay, setPay] = useState<'cash' | 'card' | 'transfer'>(c.cash ? 'cash' : c.card ? 'card' : 'transfer'), [slot, setSlot] = useState(''), [day, setDay] = useState(''), [comment, setComment] = useState(''), [add, setAdd] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [diff, setDiff] = useState<Quote | null>(null), [done, setDone] = useState<WebOrder | null>(null), [sure, setSure] = useState(false), [tel, setTel] = useState<string | null>(null), lock = useRef(false)
  const a = me?.addresses[ai] ?? me?.addresses[0], zone = c.zones.length ? c.zones.find((z) => z.name === a?.zone)?.name : undefined
  const f: OrderForm = { kind, pay, slot: slot || undefined, comment: comment.trim() || undefined, ...(kind === 'delivery' ? { address: a?.text, zone, lat: a?.lat, lng: a?.lng } : {}) }, { q, err: qe, again } = useQuote(f), slots = useMemo(() => slotsOf(s.store.hours, c.prep_min), [s.store.hours, c.prep_min]), open = openNow(s.store.hours)
  if (done) return <Success o={done} />
  if (!s.cart.length) return <><Top title="Rasmiylashtirish" back={base + '/savat'} /><Blank icon="bag" title="Savat bo'sh"><Link className="btn" to={base + '/katalog'}>Tovarlarni ko'rish</Link></Blank></>
  async function saveAddr(x: WebAddress) {
    if (!me && !(await s.askLogin('Manzilni saqlash uchun'))) return
    const m = (await s.api.me(s.slug)).me; if (!m) return
    try { s.setMe(await s.api.saveMe(s.slug, { ...m, addresses: [x, ...m.addresses].slice(0, 10) })); setAi(0); setAdd(false) } catch (e) { s.say(errText(e), { bad: true }) }
  }
  // Avval kirish va manzil, keyin shartlar oynasi. Buyurtma faqat o'sha oynadagi rozilikdan keyin ketadi
  async function ask() {
    if (!me && !(await s.askLogin('Buyurtma berish uchun'))) return
    if (kind === 'delivery' && !a) { setAdd(true); return }
    setErr(''); setTel(null); setSure(true)
  }
  async function saveTel() {
    if (phoneDigits(tel ?? '').length !== 12) { setErr("Telefon raqamni to'liq yozing"); return }
    setBusy(true); try { s.setMe(await s.api.saveMe(s.slug, { ...me!, phone: tel! })); setTel(null); setErr('') } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  async function place(expect: number, expect_dep: number, rows = s.cart) {
    if (lock.current || !me) return
    lock.current = true; setBusy(true); setErr('')
    // Javob kelmay qolsa, keyingi urinish shu raqam bilan ketadi: buyurtma ikkita bo'lib qolmaydi
    const id = sessionStorage.getItem(KEY) ?? crypto.randomUUID(); sessionStorage.setItem(KEY, id)
    try {
      const r = await s.api.place(s.slug, id, rows, { ...f, expect, expect_dep, agree: true })
      sessionStorage.removeItem(KEY); setSure(false)
      if (r.changed && r.quote) { setDiff(r.quote); s.reload() } else if (r.order) { s.setCart([]); s.putOrder(r.order); s.reload(); if (r.again) { s.say('Oldingi urinishda buyurtma qabul qilingan ekan'); go(`${base}/b/${r.order.id}`, { replace: true }) } else { setDone(r.order); scrollTo(0, 0) } }
    } catch (e) { if (!lost(e)) sessionStorage.removeItem(KEY); setErr(errText(e)) } finally { lock.current = false; setBusy(false) }
  }
  const agree = () => { const rows = diff!.items.flatMap((i) => i.msg ? ((i.left ?? 0) > 0 ? [{ id: i.id, qty: i.unit === 'dona' ? Math.floor(i.left!) : i.left! }] : []) : [{ id: i.id, qty: i.qty }]), clean = !diff!.items.some((i) => i.msg) && !diff!.note, t = diff!.total, d = diff!.dep; s.setCart(rows); setDiff(null); if (clean) place(t, d, rows); else again() }
  const needAddr = kind === 'delivery' && !a, note = q && !needAddr ? q.note : null, bad = q?.items.some((i) => i.msg)
  return <><Top title="Rasmiylashtirish" back={base + '/savat'} />
    <div className="two"><div className="steps">
      <fieldset><legend>Qanday olasiz</legend><div className="opts">{c.delivery && <Opt on={kind === 'delivery'} set={() => setKind('delivery')} icon="truck" t="Uyga yetkazib berish" d={c.zones.length ? 'Narxi hududga qarab' : c.fee ? money(c.fee) + " so'm" : 'Bepul'} />}{c.pickup && <Opt on={kind === 'pickup'} set={() => setKind('pickup')} icon="bag" t="Do'kondan olib ketish" d={s.store.address ?? 'Bepul'} />}</div></fieldset>
      {kind === 'delivery' && <fieldset><legend>Manzil</legend>{me?.addresses.length ? <div className="opts">{me.addresses.map((x, i) => <Opt key={i} on={x === a} set={() => setAi(i)} icon="pin" t={x.name} d={[x.zone, x.text].filter(Boolean).join(', ')} />)}</div> : null}<button type="button" className="btn ghost" onClick={() => setAdd(true)}><Icon name="plus" size={18} />{me?.addresses.length ? 'Boshqa manzil' : "Manzil qo'shish"}</button></fieldset>}
      <fieldset><legend>Qachon</legend><div className="chips wrap"><button type="button" className={day ? '' : 'on'} aria-pressed={!day} onClick={() => { setDay(''); setSlot('') }}>Imkon qadar tez</button>{slots.map((d) => <button type="button" key={d.day} className={day === d.day ? 'on' : ''} aria-pressed={day === d.day} onClick={() => { setDay(d.day); setSlot(`${d.day} ${d.list[0]}`) }}>{d.day}</button>)}</div>
        {day && <select aria-label="Soat" value={slot} onChange={(e) => setSlot(e.target.value)}>{slots.find((d) => d.day === day)?.list.map((t) => <option key={t} value={`${day} ${t}`}>{t}</option>)}</select>}<p className="hint">{open && !open.open ? open.text + '. Buyurtmangizni ochilganda ko\'rishadi.' : `Odatda ${c.prep_min} daqiqada tayyor bo'ladi.`}</p></fieldset>
      <fieldset><legend>To'lov</legend><div className="opts">{c.cash && <Opt on={pay === 'cash'} set={() => setPay('cash')} icon="cash" t="Naqd pul" d={kind === 'delivery' ? 'Kuryerga berasiz' : "Do'konda berasiz"} />}{c.card && <Opt on={pay === 'card'} set={() => setPay('card')} icon="card" t={kind === 'delivery' ? 'Yetkazilganda karta orqali' : 'Karta orqali'} d="Tovarni olganda to'laysiz" />}{c.transfer && <Opt on={pay === 'transfer'} set={() => setPay('transfer')} icon="send" t="Kartaga o'tkazma" d="Buyurtmadan keyin karta raqami chiqadi, chekini chatga yuborasiz" />}</div></fieldset>
      {q && q.dep > 0 && <p className="depn"><Icon name="wallet" size={20} /><span><b>Oldindan {money(q.dep)} so'm</b>Buyurtmadan keyin karta raqami chiqadi. Pulni o'tkazib, chekini chatga yuborasiz.{q.dep < q.total && " Qolganini tovarni olganda to'laysiz."}</span></p>}
      <fieldset><legend>Izoh</legend><textarea rows={2} maxLength={500} aria-label="Izoh" placeholder="Masalan: pishgan pomidor tanlang" value={comment} onChange={(e) => setComment(e.target.value)} /></fieldset>
      {me && <p className="who"><Icon name="user" size={18} />{me.first_name}, {formatPhone(me.phone)}</p>}
    </div>
    <aside className="panel buy2">{q ? <Sum q={q} kind={kind} /> : !qe && <p className="hint">Hisoblanmoqda…</p>}
      {(note || err || qe) && <p className="err" role="alert">{err || note || qe} {(qe || err) && <button type="button" onClick={() => { setErr(''); again() }}>Yangilash</button>}</p>}
      {bad ? <Link className="btn wide" to={base + '/savat'}>Savatni to'g'rilash</Link> : <button className="btn wide" disabled={busy || !q || !!note} onClick={ask}>Buyurtma berish{q && !needAddr && <b>{money(q.total)}</b>}</button>}
    </aside></div>
    {add && <AddressForm at={null} onClose={() => setAdd(false)} onSave={saveAddr} />}
    {sure && me && !add && <Sheet title="Buyurtmani tasdiqlang" onClose={() => setSure(false)} foot={tel != null ? <><button className="btn ghost wide" onClick={() => { setTel(null); setErr('') }}>Orqaga</button><button className="btn wide" disabled={busy} onClick={saveTel}>Raqamni saqlash</button></> : <button className="btn wide" disabled={busy || !q || !!note || bad} onClick={() => q && place(q.total, q.dep)}>{busy ? 'Yuborilmoqda…' : 'Ha, buyurtma beraman'}{!busy && q && <b>{money(q.total)}</b>}</button>}>
      {tel != null ? <TelField focus value={tel} onChange={setTel} bad={!!err} /> : <div className="sure"><small>Do'kon shu raqamga qo'ng'iroq qiladi</small><b>{formatPhone(me.phone)}</b>{me.verified === false && <button type="button" className="txtb" onClick={() => { setErr(''); setTel(local(me.phone)) }}>Raqam noto'g'rimi? O'zgartirish</button>}</div>}
      {tel == null && <ul className="terms"><li><Icon name="phone" size={18} />Qo'ng'iroqqa javob bermasangiz, buyurtma bekor bo'ladi.</li>{q && q.dep > 0 && <li><Icon name="wallet" size={18} />{`Oldindan ${money(q.dep)} so'm o'tkazasiz. Pul tushgach do'kon buyurtmani qabul qiladi.`}</li>}<li><Icon name="alert" size={18} />Buyurtma berib olmasangiz, do'kon keyingi safar sizga sotmasligi mumkin.</li></ul>}
      {(err || note) && <p className="err" role="alert">{err || note}</p>}</Sheet>}
    {diff && <Sheet title="Savatda o'zgarish bor" onClose={() => { setDiff(null); again() }} foot={<>{diff.items.some((i) => !i.msg || (i.left ?? 0) > 0) ? <button className="btn wide" onClick={agree}>{diff.items.some((i) => i.msg) || diff.note ? "Shu holatda davom etish" : "Roziman, buyurtma berish"}<b>{money(diff.total)}</b></button> : <Link className="btn wide" to={base + '/katalog'} onClick={() => s.setCart([])}>Boshqa tovar tanlash</Link>}</>}>
      <p className="lead">Siz tanlayotgan paytda narx yoki qoldiq o'zgardi. Buyurtma hali berilmadi.</p>
      <ul className="diff">{diff.items.map((i) => { const was = s.byId.get(i.id)?.price; return <li key={i.id} className={i.msg ? 'bad' : ''}><span>{i.name}</span><b>{i.msg ?? `${fq(i.qty, i.unit)} × ${money(i.price ?? 0)}`}</b>{!i.msg && was != null && was !== i.price && <s>{money(was)}</s>}</li> })}</ul>{diff.dep > 0 && <p className="hint">Oldindan kartaga {money(diff.dep)} so'm to'lanadi.</p>}{diff.note && <p className="err">{diff.note}</p>}
    </Sheet>}</>
}
function Opt({ on, set, icon, t, d }: { on: boolean; set: () => void; icon: string; t: string; d?: string }) {
  return <button type="button" className={'opt' + (on ? ' on' : '')} aria-pressed={on} onClick={set}><Icon name={icon} size={22} /><span><b>{t}</b>{d && <small>{d}</small>}</span><i aria-hidden>{on && <Icon name="check" size={14} stroke={3} />}</i></button>
}
function Success({ o: o0 }: { o: WebOrder }) {
  const { slug, store, orders } = useStore(), h = useRef<HTMLHeadingElement>(null), o = orders?.find((x) => x.id === o0.id) ?? o0; useEffect(() => { h.current?.focus() }, [])
  return <section className="success"><span className="sparks" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${i * 25.7}deg`, '--d': `${90 + (i % 3) * 34}px` } as React.CSSProperties} />)}</span><svg viewBox="0 0 96 96" width="112" height="112" aria-hidden><circle cx="48" cy="48" r="44" /><path d="M29 49l13 13 26-27" /></svg>
    <h1 ref={h} tabIndex={-1}>Buyurtmangiz yuborildi!</h1><p className="no">Buyurtma raqami <b>#{o.number}</b></p>
    {owes(o) ? <PayBox o={o} /> : <><p>{`${store.name} buyurtmani ko'rib chiqadi va tasdiqlaydi. Holatini shu yerda kuzatib borasiz.`}</p><p className="hint">{money(o.total)} so'm, {PAYS[o.pay].toLowerCase()}</p></>}
    <Link className={'btn wide' + (owes(o) ? ' ghost' : '')} to={`/shop/${slug}/b/${o.id}`}>Buyurtmani kuzatish</Link><Link className="btn ghost wide" to={`/shop/${slug}`}>Xaridni davom ettirish</Link></section>
}

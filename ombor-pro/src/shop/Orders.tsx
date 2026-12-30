import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money, qty as fq, timeOf } from '../lib/format'
import type { WebOrder, WebStatus } from './types'
import { errText } from './err'
import { STATUS, over, payText, steps } from './shared'
import { PayBox } from './Chat'
import { useStore } from './ctx'
import { Live } from './Room'
import { Bought } from './Bought'
import { dayText, monthName } from './kun'
import { Blank, Pic, Sheet, Skel, Top } from './bits'

const MORE: Partial<Record<WebStatus, string>> = { new: "Do'kon ko'rib chiqmoqda", accepted: "Do'kon buyurtmani qabul qildi", preparing: "Tovarlar yig'ilmoqda", ready: 'Buyurtma tayyor', delivering: "Kuryer yo'lda", done: 'Xaridingiz uchun rahmat!' }
const TONE = (s: WebStatus) => s === 'done' ? 'ok' : s === 'canceled' || s === 'rejected' ? 'no' : 'on'
/** Ochiq buyurtma bo'lsa, holati o'zi yangilanadi */
function useWatch(on: boolean) {
  const { loadOrders } = useStore(), [err, setErr] = useState('')
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') loadOrders().then(() => setErr('')).catch((e) => setErr(errText(e))) }; f(); if (!on) return; const t = setInterval(f, 12000); document.addEventListener('visibilitychange', f); addEventListener('online', f); addEventListener('storage', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('online', f); removeEventListener('storage', f) } }, [on, loadOrders])
  return err
}
function useRepeat() {
  const s = useStore(), go = useNavigate()
  return (o: WebOrder) => {
    let miss = 0; const c = [...s.cart]
    for (const i of o.items) { const p = s.byId.get(i.product_id); if (!p?.has) { miss++; continue } const q = Math.min(i.qty, p.left ?? i.qty, p.max ?? i.qty), had = c.find((r) => r.id === p.id); if (had) had.qty = Math.max(had.qty, q); else c.push({ id: p.id, qty: q }) }
    if (miss === o.items.length) { s.say('Bu tovarlar hozir yo\'q', { bad: true }); return }
    s.setCart(c); s.say(miss ? `${miss} ta tovar hozir yo'q, qolgani savatga qo'shildi` : "Savatga qo'shildi"); go(`/shop/${s.slug}/savat`)
  }
}
/** Buyurtma raqami emas, ichidagi tovarlar aytiladi: "Kola, olma va yana 2 ta" */
const names = (o: WebOrder) => { const n = o.items.map((i) => i.name), t = n.slice(0, 2).join(', ') + (n.length > 2 ? ` va\u00A0yana\u00A0${n.length - 2}\u00A0ta` : ''); return t[0].toUpperCase() + t.slice(1) }

function Past({ o, i, rep }: { o: WebOrder; i: number; rep: (o: WebOrder) => void }) {
  const s = useStore(), l = o.items.slice(0, o.items.length > 4 ? 3 : 4)
  return <article className={'ord ' + TONE(o.status)} style={{ '--i': Math.min(i, 8) } as CSSProperties}>
    <div className={'ord-p n' + Math.min(4, o.items.length)} aria-hidden>{l.map((x) => <span key={x.id}><Pic src={x.photo ?? s.byId.get(x.product_id)?.photo} name={x.name} /></span>)}{o.items.length > 4 && <span className="more">+{o.items.length - 3}</span>}</div>
    <Link to={`/shop/${s.slug}/b/${o.id}`}>{names(o)}</Link>
    <p><span className="ord-s"><Icon name={o.status === 'done' ? 'check' : 'x'} size={13} stroke={3.2} />{STATUS[o.status]}</span><time>{dayText(o.created_at)}</time></p>
    <b className="ord-b">{money(o.total)} so'm</b>
    <button type="button" className="ord-r" onClick={() => rep(o)} aria-label={`${names(o)}: yana olish`}><Icon name="swap" size={18} /><span>Yana olish</span></button></article>
}
export function Orders() {
  const s = useStore(), base = `/shop/${s.slug}`, l = s.orders, err = useWatch(!!l?.some((o) => !over(o.status))), rep = useRepeat(), [q, setQ] = useSearchParams(), goods = q.get('b') === 'tovar'
  if (s.me && !s.me.me) return <><Top title="Buyurtmalar" /><Blank icon="receipt" title="Buyurtmalaringiz shu yerda" text="Ko'rish uchun telefon raqamingiz bilan kiring."><button className="btn" onClick={() => s.askLogin("Buyurtmalarni ko'rish uchun")}>Kirish</button></Blank></>
  if (!l) return <><Top title="Buyurtmalar" />{err ? <Blank icon="alert" title="Yuklanmadi" text={err} /> : <Skel n={2} />}</>
  if (!l.length) return <><Top title="Buyurtmalar" /><Blank icon="receipt" title="Hali buyurtma yo'q" text="Birinchi buyurtmangiz holatini shu yerda kuzatasiz."><Link className="btn" to={base + '/katalog'}>Tovar tanlash</Link></Blank></>
  const live = l.filter((o) => !over(o.status)), old = l.filter((o) => over(o.status)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), by = new Map<string, WebOrder[]>()
  for (const o of old) { const k = monthName(o.created_at); by.set(k, [...(by.get(k) ?? []), o]) }
  const tab = (on: boolean, t: string) => <button type="button" aria-pressed={goods === on} onClick={() => setQ(on ? { b: 'tovar' } : {}, { replace: true })}>{t}</button>
  return <><Top title="Buyurtmalar" /><div className={'ikki' + (goods ? ' o2' : '')} role="group" aria-label="Nimani ko'rasiz">{tab(false, 'Buyurtmalarim')}{tab(true, 'Olgan tovarlarim')}</div>{err && <p className="err" role="alert">{err}</p>}{goods ? <Bought /> : <>{live.length > 0 && <div className="lives">{live.map((o) => <Live key={o.id} o={o} />)}</div>}
    {[...by].map(([k, m]) => <section className="oy" key={k}><h2>{k}<small>{m.length} ta</small></h2><div className="ords">{m.map((o, i) => <Past key={o.id} o={o} i={i} rep={rep} />)}</div></section>)}</>}</>
}

export function OrderPage() {
  const { id } = useParams(), s = useStore(), base = `/shop/${s.slug}`, o = s.orders?.find((x) => x.id === id), err = useWatch(!o || !over(o.status)), rep = useRepeat(), [ask, setAsk] = useState(false), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), was = useRef<WebStatus | undefined>(undefined)
  useEffect(() => { if (o && was.current && was.current !== o.status) s.say(`Buyurtma #${o.number}: ${STATUS[o.status].toLowerCase()}`); was.current = o?.status }, [o?.status])
  if (!o) return <><Top title="Buyurtma" back={base + '/buyurtmalar'} />{s.orders || err || (s.me && !s.me.me) ? <Blank icon="receipt" title={err ? 'Yuklanmadi' : 'Buyurtma topilmadi'} text={err || 'Buyurtma bergan raqamingiz bilan kiring.'}>{s.me && !s.me.me && <button className="btn" onClick={() => s.askLogin("Buyurtmani ko'rish uchun")}>Kirish</button>}</Blank> : <Skel n={2} />}</>
  const end = o.status === 'canceled' || o.status === 'rejected', path = end ? o.events.map((e) => e.status).filter((x, i, l) => x !== l[i - 1]) : steps(o), at = end ? path.length - 1 : path.indexOf(o.status), can = o.pay_status === 'paid' || o.dep_status === 'paid' || o.pay_check === 'wait' ? false : o.status === 'new' ? s.store.conf.cancel !== 'never' : o.status === 'accepted' && s.store.conf.cancel === 'accepted', when = (x: WebStatus) => o.events.find((e) => e.status === x)?.at
  async function cancel() { setBusy(true); try { s.putOrder(await s.api.cancel(o!.id, why)); setAsk(false); s.reload() } catch (e) { s.say(errText(e), { bad: true }); s.loadOrders().catch(() => {}) } finally { setBusy(false) } }
  return <><Top title={`Buyurtma #${o.number}`} back={base + '/buyurtmalar'} />{err && <p className="err" role="alert">{err}</p>}
    <div className="two"><div>
      <section className={'track ' + TONE(o.status)}><h2>{STATUS[o.status]}</h2><p>{end ? o.reason ?? '' : o.status === 'ready' && o.kind === 'pickup' ? "Do'kondan olib ketishingiz mumkin" : MORE[o.status]}{!over(o.status) && o.eta && Date.parse(o.eta) > Date.now() && `, taxminan ${timeOf(o.eta)} da tayyor`}</p>
        {over(o.status) ? <p className="track-d">{dayText(when(o.status) ?? o.created_at)}</p> : <ol style={{ '--n': path.length, '--at': at } as React.CSSProperties}>{path.map((x, i) => <li key={x + i} className={i < at || (i === at && o.status === 'done') ? 'past' : i === at ? 'cur' : ''} aria-current={i === at ? 'step' : undefined}><i>{(i < at || o.status === 'done') && <Icon name="check" size={14} stroke={3} />}{i === at && end && <Icon name="x" size={14} stroke={3} />}</i><span>{STATUS[x]}</span><time>{when(x) && (i <= at) ? timeOf(when(x)!) : ''}</time></li>)}</ol>}</section>
      <ul className="lines flat">{o.items.map((i) => <li key={i.id}><span className="shot"><Pic src={i.photo ?? s.byId.get(i.product_id)?.photo} name={i.name} /></span><div><span>{i.name}</span><small>{fq(i.qty, i.unit)} × {money(i.price)}</small></div><b>{money(i.total)}</b></li>)}</ul></div>
      <aside className="panel"><PayBox o={o} /><dl className="sum"><div><dt>Tovarlar</dt><dd>{money(o.items_total)}</dd></div>{o.kind === 'delivery' && <div><dt>Yetkazib berish</dt><dd>{o.fee ? money(o.fee) : 'bepul'}</dd></div>}<div className="tot"><dt>Jami</dt><dd>{money(o.total)} so'm</dd></div></dl>
        <p className="meta"><Icon name={o.kind === 'delivery' ? 'truck' : 'bag'} size={18} />{o.kind === 'delivery' ? [o.zone, o.address].filter(Boolean).join(', ') : "Do'kondan olib ketish" + (s.store.address ? ': ' + s.store.address : '')}</p>
        <p className="meta"><Icon name="wallet" size={18} />{payText(o)}</p>{o.slot && <p className="meta"><Icon name="clock" size={18} />{o.slot}</p>}{o.comment && <p className="meta"><Icon name="edit" size={18} />{o.comment}</p>}
        <Link className="btn ghost wide" to={`${base}/chat?b=${o.id}`}><Icon name={o.status === 'done' ? 'swap' : 'chat'} size={18} />{o.status === 'done' ? 'Almashtirish yoki qaytarish' : "Do'konga yozish"}</Link>
        {s.store.phone && <a className="btn ghost wide" href={'tel:' + s.store.phone}><Icon name="phone" size={18} />Do'konga qo'ng'iroq</a>}{over(o.status) && <button className="btn wide" onClick={() => rep(o)}>Yana shuni buyurtma qilish</button>}{can && <button className="btn danger wide" onClick={() => setAsk(true)}>Buyurtmani bekor qilish</button>}</aside></div>
    {ask && <Sheet title="Buyurtma bekor qilinsinmi?" onClose={() => setAsk(false)} foot={<><button className="btn ghost wide" onClick={() => setAsk(false)}>Yo'q, qolsin</button><button className="btn danger wide" disabled={busy} onClick={cancel}>Ha, bekor qilinsin</button></>}><div className="chips wrap" role="group" aria-label="Sababi">{["Fikrim o'zgardi", 'Boshqa tovar kerak', 'Uzoq kutdim', "Adashib buyurtma berdim"].map((x) => <button type="button" key={x} className={why === x ? 'on' : ''} aria-pressed={why === x} onClick={() => setWhy(why === x ? '' : x)}>{x}</button>)}</div></Sheet>}</>
}

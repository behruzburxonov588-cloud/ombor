import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money } from '../lib/format'
import type { WebOrder } from './types'
import { due, openNow, owes, over } from './shared'
import { useStore } from './ctx'
import { Blank } from './bits'
import { Mark } from './App'
import { PayCard, Thread, useKeyboard, useThread, type Extra, type Picker, type ThreadApi } from './Thread'

/** Boshqa sahifada tanlangan chek rasmi suhbatga shu orqali o'tadi */
let hand: { f: File; order: string } | null = null
/** Bosilganda telefon galereyasi ochiladi, tanlangan chek suhbatga tushadi */
export function SendCheck({ o, ghost }: { o: WebOrder; ghost?: boolean }) {
  const s = useStore(), go = useNavigate()
  return <label className={'btn wide' + (ghost ? ' ghost' : '')}><Icon name="image" size={20} />{o.pay_check === 'no' ? 'Yangi chek yuborish' : o.pay_check === 'wait' ? 'Yana chek yuborish' : 'Chekni yuborish'}<input type="file" accept="image/*" className="vh" onChange={(e) => { const f = e.target.files?.[0]; if (f) { hand = { f, order: o.id }; go(`/shop/${s.slug}/chat`) } }} /></label>
}
/** Buyurtma sahifasi va "qabul qilindi" sahifasidagi o'tkazma qismi */
export function PayBox({ o }: { o: WebOrder }) {
  const s = useStore(); if (!owes(o) || !o.pay_to) return null
  return <PayCard no={o.pay_to.no} name={o.pay_to.name} total={o.pay_to.sum} number={o.number} say={(t, bad) => s.say(t, { bad })}>
    {o.pay_check === 'wait' ? <p className="tkc-w"><Icon name="clock" size={18} />Chekingiz do'konga yetdi. Pul tushganini tekshirib, tasdiqlashadi.</p> : <p className="tkc-t">{o.pay_check === 'no' ? 'Oldingi chek tasdiqlanmadi. Sababi suhbatda yozilgan.' : o.pay !== 'transfer' ? `Bu oldindan to'lov. Pul tushgach do'kon buyurtmani qabul qiladi.${o.dep < o.total ? ` Qolgan ${money(o.total - o.dep)} so'mni tovarni olganda berasiz.` : ''}` : "Bank ilovangizdan shu kartaga o'tkazing, keyin chek rasmini yuboring."}</p>}
    <SendCheck o={o} ghost={o.pay_check === 'wait'} /></PayCard>
}

export function Chat() {
  const s = useStore(), go = useNavigate(), base = `/shop/${s.slug}`, [q, setQ] = useSearchParams(), me = s.me?.me, { api, slug, store } = s, open = openNow(store.hours), picker = useRef<Picker | null>(null), menu = useRef<(() => void) | null>(null), st = useKeyboard()
  const t0 = useMemo<ThreadApi>(() => ({ load: (a, b) => api.chat(slug, a, b), send: (id, d) => api.say(slug, id, d), upload: (b) => api.chatUpload(store.id, b), photo: (p) => api.chatPhoto(p), cut: (ids, all) => api.chatCut(slug, ids, all), clear: (to) => api.chatClear(slug, to) }), [api, slug, store.id])
  const say = useCallback((x: string, bad?: boolean) => s.say(x, { bad }), [s.say])
  useEffect(() => { document.documentElement.classList.add('chatting'); return () => document.documentElement.classList.remove('chatting') }, [])
  const head = <header className="cht-h"><button type="button" className="rb" aria-label="Orqaga" onClick={() => (history.state?.idx > 0 ? go(-1) : go(base))}><Icon name="back" size={22} /></button><Mark s={store} size={42} /><div><h1>{store.name}</h1><small className={open?.open ? 'on' : ''}>{open ? open.text : "Do'kon bilan suhbat"}</small></div>{store.phone && <a className="rb" href={'tel:' + store.phone} aria-label="Do'konga qo'ng'iroq qilish"><Icon name="phone" size={20} /></a>}{me && <button type="button" className="rb" aria-label="Suhbat menyusi" onClick={() => menu.current?.()}><Icon name="more" size={22} stroke={2.8} /></button>}</header>
  if (!me) return <div className="cht" style={st}>{head}{s.me ? <Blank icon="chat" title="Do'konga yozing" text="Savol bering yoki to'lov chekini yuboring. Javobni sizga yetkazish uchun telefon raqamingiz kerak."><button className="btn" onClick={() => s.askLogin("Do'konga yozish uchun")}>Suhbatni boshlash</button></Blank> : null}</div>
  return <div className="cht" style={st}>{head}<Room t0={t0} me={me.user_id} say={say} picker={picker} menu={menu} tight={!!st} pid={q.get('t')} oid={q.get('b')} clear={() => setQ({}, { replace: true })} /></div>
}
function Room({ t0, me, say, picker, menu, tight, pid, oid, clear }: { t0: ThreadApi; me: string; say: (x: string, bad?: boolean) => void; picker: React.RefObject<Picker | null>; menu: React.RefObject<(() => void) | null>; tight: boolean; pid: string | null; oid: string | null; clear: () => void }) {
  const s = useStore(), go = useNavigate(), base = `/shop/${s.slug}`, t = useThread(s.store.id + me, t0), { loadOrders, setChatNew } = s, sys = t.msgs?.filter((m) => m.side !== 'c' || m.check).map((m) => m.n + (m.check ?? '')).join() ?? ''
  // Do'kon to'lovni belgilasa, buyurtma holati ham shu zahoti yangilanadi
  useEffect(() => { setChatNew(0); loadOrders().catch(() => {}) }, [sys, loadOrders, setChatNew])
  useEffect(() => { if (hand) { const h = hand; hand = null; picker.current?.(h.f, h.order) } }, [picker])
  const pays = useMemo(() => (s.orders ?? []).filter(owes).map((x) => ({ ...x, total: due(x) })), [s.orders]), pay = pays.find((o) => o.pay_check !== 'wait') ?? pays[0], p = pid ? s.byId.get(pid) : undefined, o = oid ? s.orders?.find((x) => x.id === oid) : undefined
  const about: Extra | null = p ? { product: { id: p.id, name: p.name, photo: p.photo ?? p.photos[0] ?? null, unit: p.unit, price: p.price } } : o ? { order: { id: o.id, number: o.number, total: o.total, status: o.status } } : null
  const quick = p ? [{ t: 'Bu bormi?', send: true }, { t: 'Yangi keladimi?', send: true }, { t: "Boshqa turi bormi?", send: true }] : o?.status === 'done' ? [{ t: 'Tovarni almashtirmoqchiman' }, { t: "Noto'g'ri tovar keldi" }, { t: 'Tovar buzilgan ekan' }, { t: 'Tovarni qaytarmoqchiman' }] : o && over(o.status) ? [...(o.pay_status === 'paid' || o.dep_status === 'paid' ? [{ t: 'Pulim qachon qaytadi?', send: true }] : []), { t: 'Nega bekor qilindi?', send: true }, { t: 'Qayta buyurtma bermoqchiman', send: true }] : o ? [{ t: 'Qachon tayyor bo\'ladi?', send: true }, { t: "Buyurtmani o'zgartirmoqchiman", send: true }, ...(o.kind === 'delivery' ? [{ t: 'Kuryer qayerda?', send: true }] : [])] : [{ t: 'Assalomu alaykum!', send: true }, ...(s.store.conf.delivery ? [{ t: 'Bugun yetkazasizmi?', send: true }] : []), { t: 'Hozir ochiqmisizlar?', send: true }]
  return <Thread t={t} side="c" photo={t0.photo} say={say} picker={picker} menu={menu} quick={quick} quickAlways={!!about} pays={pays} about={about} onAbout={clear} draft={'ombor-yozuv-' + s.store.id} off={s.me?.me?.blocked && !pays.length && !(s.orders ?? []).some((x) => !['done', 'canceled', 'rejected'].includes(x.status)) ? `Do'kon sizdan xabar olmayapti: ${s.me.me.block_reason ?? ''}` : undefined}
    onOrder={(id) => go(`${base}/b/${id}`)} onProduct={(id) => go(`${base}/t/${id}`)}
    empty={<><b>Savolingizni yozing</b><p>{s.store.name} shu yerda javob beradi. To'lov chekini ham shu yerga tashlaysiz.</p></>}>
    {pay?.pay_to && (tight ? null : pay.pay_check === 'wait' ? <p className="cht-w"><Icon name="clock" size={18} /><span>#{pay.number} to'lovi tekshirilmoqda<b>{money(pay.total)} so'm</b></span></p>
      : <div className="cht-p"><PayCard small no={pay.pay_to.no} name={pay.pay_to.name} total={pay.total} number={pay.number} say={say}><SendIn pick={(f) => picker.current?.(f, pay.id)} /></PayCard></div>)}
  </Thread>
}
const SendIn = ({ pick }: { pick: (f: File) => void }) => <label className="btn wide"><Icon name="image" size={20} />Chekni yuborish<input type="file" accept="image/*" className="vh" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} /></label>

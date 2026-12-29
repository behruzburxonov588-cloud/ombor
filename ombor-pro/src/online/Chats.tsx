// Do'kon tomonidagi suhbatlar: chapda mijozlar, o'ngda yozishma. Telefonda yozishma butun ekranni oladi
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { api, errText } from '../lib/api'
import type { ChatMsg, ChatOpen, ChatRow, PaySet, WebOrder } from '../shop/types'
import { dateOf, formatPhone, matchPerson, money, timeOf } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'
import { STATUS, cardNo, over } from '../shop/shared'
import { CLEAR, Thread, useHold, useKeyboard, useThread, type ThreadApi } from '../shop/Thread'
import { Face } from './People'

const KEY = 'ombor-tayyor-javoblar', DEF = ['Assalomu alaykum!', 'Ha, bor', 'Afsuski, qolmagan', 'Buyurtmangiz tayyor', "Kuryer yo'lga chiqdi", 'Rahmat, yana keling!']
const saved = (): string[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : DEF } catch { return DEF } }
const local = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10)
const when = (iso: string) => (local(iso) === local(new Date().toISOString()) ? timeOf(iso) : dateOf(iso))
const lastText = (r: ChatRow) => { const l = r.last; return !l ? '' : l.check === 'wait' ? "To'lov cheki" : l.body || (l.photo ? 'Rasm' : 'Tovar yoki buyurtma') }
function useSmall() { const [s, setS] = useState(() => matchMedia('(max-width: 900px)').matches); useEffect(() => { const m = matchMedia('(max-width: 900px)'), f = () => setS(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, []); return s }

export function Chats({ user, pick, onOrder, card }: { user: string | null; pick: (id: string | null) => void; onOrder: (id: string) => void; card: { no: string; name: string } | null }) {
  const { shop } = useShop(), [rows, setRows] = useState<ChatRow[] | null>(null), [err, setErr] = useState(''), [q, setQ] = useState(''), small = useSmall(), [del, setDel] = useState<ChatRow | null>(null), [busy, setBusy] = useState(false), toast = useToast(), hold = useHold((id) => { const r = rows?.find((x) => x.user_id === id); if (r) setDel(r) })
  const load = useCallback(() => api.web.chats(shop.id).then((l) => { setRows(l); setErr('') }).catch((e) => setErr(errText(e))), [shop.id])
  useEffect(() => { load(); const f = () => { if (!document.hidden) load() }, t = setInterval(f, 8000), EV = ['ombor-web', 'ombor-web-new', 'focus']; EV.forEach((e) => addEventListener(e, f)); return () => { clearInterval(t); EV.forEach((e) => removeEventListener(e, f)) } }, [load])
  async function drop() { if (!del || busy) return; setBusy(true); try { await api.web.chatClear(shop.id, del.user_id, del.n); if (user === del.user_id) pick(null); toast("Suhbat o'chirildi"); setDel(null); await load(); dispatchEvent(new Event('ombor-web')) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  const list = rows?.filter((r) => matchPerson({ name: r.name, phone: r.phone ?? '' }, q))
  const talk = user && <Talk key={user} user={user} card={card} back={small ? () => pick(null) : undefined} onOrder={onOrder} onRead={load} onGone={() => { pick(null); void load() }} />
  if (rows && !rows.length && !user) return <div className="card"><Empty icon="chat" title="Hali hech kim yozmagan" text="Mijozlar do'kon sahifasidagi chatdan savol va to'lov chekini yuboradi. Kelsa, ovoz chiqadi." /></div>
  return <div className="ow card">
    <aside className="ow-l">{(rows?.length ?? 0) > 5 && <div className="search"><Icon name="search" /><input className="fld" aria-label="Suhbat qidirish" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {err && <div className="banner err"><Icon name="alert" />{err}</div>}
      {!list ? !err && <div className="skel" style={{ height: 220, margin: 12 }} /> : <ul {...hold}>{list.map((r) => <li key={r.user_id} data-id={r.user_id}><button className={(r.user_id === user ? 'on' : '') + (r.new ? ' new' : '')} aria-current={r.user_id === user ? 'true' : undefined} onClick={() => pick(r.user_id)}><Face path={r.photo} name={r.name} size={46} />
        <span className="ow-n"><b>{r.name}</b><small>{r.last?.side === 's' && 'Siz: '}{lastText(r)}</small></span><span className="ow-r"><time className="num">{when(r.at)}</time>{r.wait ? <em className="tag warn">Chek keldi</em> : r.new > 0 ? <em className="on-n num" aria-label={`${r.new} ta yangi xabar`}>{r.new}</em> : null}</span></button></li>)}{!list.length && <li className="ow-0">Topilmadi</li>}</ul>}
    </aside>
    {!small && <section className="ow-t">{talk || <Empty icon="chat" title="Suhbatni tanlang" text="Chapdagi ro'yxatdan mijozni bosing." />}</section>}
    {small && talk && createPortal(talk, document.body)}
    {del && <Sheet title="Suhbat o'chirilsinmi?" sub={del.name} onClose={() => setDel(null)} foot={<><button className="btn sec" onClick={() => setDel(null)}>Bekor qilish</button><button className="btn danger" disabled={busy} onClick={drop}>Ha, o'chirish</button></>}><p className="sh-t">{CLEAR.s}</p></Sheet>}
  </div>
}

function Talk({ user, card, back, onOrder, onRead, onGone }: { user: string; card: { no: string; name: string } | null; back?: () => void; onOrder: (id: string) => void; onRead: () => void; onGone: () => void }) {
  const { shop } = useShop(), toast = useToast(), menu = useRef<(() => void) | null>(null), [d, setD] = useState<Pick<ChatOpen, 'user' | 'orders'> | null>(null), [ask, setAsk] = useState<{ m: ChatMsg; ok: boolean } | null>(null), [edit, setEdit] = useState(false), [ready, setReady] = useState(saved), kb = useKeyboard(!!back)
  const t0 = useMemo<ThreadApi>(() => ({ load: async (a, b) => { const r = await api.web.chatOpen(shop.id, user, a, b); setD((x) => { const n = { user: r.user, orders: r.orders }; return JSON.stringify(x) === JSON.stringify(n) ? x : n }); return r }, send: (id, x) => api.web.chatSend(shop.id, user, id, x), upload: (b) => api.web.chatUpload(shop.id, user, b), photo: (p) => api.web.chatPhoto(p), cut: (ids, all) => api.web.chatCut(shop.id, user, ids, all), clear: (to) => api.web.chatClear(shop.id, user, to) }), [shop.id, user])
  const t = useThread(user, t0), last = t.msgs?.at(-1)?.n, say = useCallback((x: string, bad?: boolean) => toast(x, bad ? 'err' : 'ok'), [toast]), u = d?.user
  // O'qilgach ro'yxatdagi va menyudagi belgi darhol ketadi
  useEffect(() => { if (last !== undefined) { onRead(); dispatchEvent(new Event('ombor-web')) } }, [last, onRead])
  useEffect(() => { if (!back) return; const h = document.documentElement, was = h.style.overflow; h.style.overflow = 'hidden'; return () => { h.style.overflow = was } }, [!!back])
  const quick = [...ready.map((x) => ({ t: x })), ...(card ? [{ t: 'Karta raqami', body: `Karta raqamimiz: ${cardNo(card.no)}\n${card.name}` }] : [])]
  const live = d?.orders.filter((o) => !over(o.status)) ?? []
  return <div className={'ow-w' + (back ? ' full' : '')} style={back ? kb as CSSProperties : undefined}>
    <Thread t={t} side="s" photo={t0.photo} say={say} quick={quick} quickAlways draft={`ombor-javob-${user}`} off={u?.gone ? "Mijoz hisobini o'chirgan, unga yozib bo'lmaydi" : undefined} onOrder={onOrder} onCheck={(m, ok) => setAsk({ m, ok })}
      menu={menu} extra={[{ icon: 'edit', label: 'Tayyor javoblarni tahrirlash', run: () => setEdit(true) }]} onCut={() => { onRead(); dispatchEvent(new Event('ombor-web')) }} onClear={() => { dispatchEvent(new Event('ombor-web')); onGone() }}
      empty={<><b>Birinchi bo'lib yozing</b><p>Xabaringiz mijozning do'kon sahifasidagi chatida ko'rinadi.</p></>}>
      <header className="ow-h">{back && <button className="qb" aria-label="Suhbatlar ro'yxati" onClick={back}><Icon name="back" size={20} /></button>}<Face path={u?.photo} name={u?.name ?? '?'} size={42} /><div><b>{u?.name ?? ' '}{u?.blocked && <span className="tag bad">Cheklangan</span>}</b><small className="num">{u?.phone ? formatPhone(u.phone) + (u.verified ? '' : ', tasdiqlanmagan') : ' '}</small></div>
        {u?.phone && <a className="qb" href={'tel:' + u.phone} aria-label="Qo'ng'iroq qilish" title="Qo'ng'iroq"><Icon name="phone" size={18} /></a>}<button className="qb" aria-label="Suhbat menyusi" title="Menyu" onClick={() => menu.current?.()}><Icon name="more" size={20} stroke={2.8} /></button></header>
      {live.length > 0 && <div className="ow-o" role="group" aria-label="Ochiq buyurtmalari">{live.map((o) => <button key={o.id} onClick={() => onOrder(o.id)}><b className="num">#{o.number}</b><span>{STATUS[o.status]}</span><small className="num">{money(o.total)} so'm{o.due > 0 ? `, ${money(o.due)} kutilmoqda` : o.pay_status === 'paid' ? ", to'langan" : o.dep_status === 'paid' ? ", oldindan to'langan" : ''}</small></button>)}</div>}
    </Thread>
    {ask?.m.order && <PayAsk id={ask.m.order.id} number={ask.m.order.number} total={ask.m.order.sum ?? ask.m.order.total} to={ask.ok ? 'paid' : 'no'} onClose={() => setAsk(null)} onDone={() => { setAsk(null); void t.sync(); onRead() }} />}
    {edit && <Ready list={ready} onClose={() => setEdit(false)} onSave={(l) => { localStorage.setItem(KEY, JSON.stringify(l)); setReady(l); setEdit(false) }} />}</div>
}

const WHY = ['Pul hali tushmagan', "Summa to'g'ri kelmadi", "Chek o'qilmayapti", 'Boshqa kartaga yuborilgan']
const TXT: Record<PaySet, { h: string; s: string; b: string; ok: string }> = {
  paid: { h: 'kartangizga tushdimi?', s: 'Bank ilovasidan tekshirib, keyin tasdiqlang', b: 'Ha, pul tushdi', ok: "to'lovi tasdiqlandi" }, no: { h: 'Chek tasdiqlanmaydi', s: "Mijoz sababini chatda ko'radi va qayta yuboradi", b: 'Tasdiqlamaslik', ok: 'cheki tasdiqlanmadi' },
  unpaid: { h: "To'lov tasdig'i bekor qilinsinmi?", s: "Buyurtma yana to'lanmagan bo'ladi", b: 'Bekor qilish', ok: "to'lov tasdig'i bekor qilindi" }, refunded: { h: 'mijozga qaytarildimi?', s: "Avval pulni o'zingiz o'tkazing, bu faqat belgi qo'yadi", b: 'Ha, qaytardim', ok: 'puli qaytarilgan deb belgilandi' },
  kept: { h: "do'konda qolsinmi?", s: "Mijoz buyurtmani olmagani uchun oldindan to'lov qaytarilmaydi. Buni mijoz chatda ko'radi va keyin o'zgartirib bo'lmaydi", b: 'Ha, qoladi', ok: "oldindan to'lovi do'konda qoldi" }, waive: { h: "Oldindan to'lovsiz davom etasizmi?", s: "Mijozdan oldindan pul so'ralmaydi, hammasini olganda to'laydi", b: 'Ha, davom etish', ok: "oldindan to'lovsiz davom etadi" } }
/** To'lov belgisi: pul harakatini faqat odam tasdiqlaydi */
export function PayAsk({ id, number, total, to, onClose, onDone }: { id: string; number: number; total: number; to: PaySet; onClose: () => void; onDone: (o: WebOrder) => void }) {
  const toast = useToast(), [busy, setBusy] = useState(false), [why, setWhy] = useState(''), x = TXT[to], sum = to === 'paid' || to === 'refunded' || to === 'kept'
  async function go() { if (busy) return; setBusy(true); try { const o = await api.web.paySet(id, to, why.trim() || undefined); toast(`#${number} ${x.ok}`); dispatchEvent(new Event('ombor-web')); onDone(o) } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <Sheet title={sum ? `${money(total)} so'm ${x.h}` : x.h} sub={`Buyurtma #${number}. ${x.s}`} onClose={onClose} foot={<><button className="btn sec" onClick={onClose}>Orqaga</button><button className={'btn' + (to === 'waive' ? '' : sum && to !== 'kept' ? ' ok' : ' danger')} disabled={busy || (to === 'no' && !why.trim())} onClick={go}>{x.b}</button></>}>
    {to === 'no' && <><div className="seg-chips">{WHY.map((w) => <button type="button" key={w} className={'chip' + (why === w ? ' on' : '')} aria-pressed={why === w} onClick={() => setWhy(w)}>{w}</button>)}</div><label className="lb">Sababi (mijoz ko'radi)<input className="fld" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} /></label></>}</Sheet>
}
function Ready({ list, onClose, onSave }: { list: string[]; onClose: () => void; onSave: (l: string[]) => void }) {
  const [t, setT] = useState(list.join('\n')), ta = useRef<HTMLTextAreaElement>(null)
  return <Sheet title="Tayyor javoblar" sub="Har qatorga bittadan. Bosganda yozuv joyiga tushadi" onClose={onClose} onSubmit={() => onSave(t.split('\n').map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, 20))} foot={<><button type="button" className="btn sec" onClick={() => setT(DEF.join('\n'))}>Boshlang'ich holat</button><button className="btn">Saqlash</button></>}><textarea ref={ta} className="fld" rows={9} aria-label="Tayyor javoblar" value={t} onChange={(e) => setT(e.target.value)} /></Sheet>
}

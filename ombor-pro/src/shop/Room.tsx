// Mijoz panelining bo'laklari: karta, ochiq buyurtma yo'li, tez tugmalar. Hamma son haqiqiy buyurtmalardan hisoblanadi
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { formatPhone, initials, money, timeOf } from '../lib/format'
import type { ShopItem, WebMe, WebOrder } from './types'
import { STATUS, over, owes, steps } from './shared'
import { useStore } from './ctx'
import { calm } from './bits'

/** Son noldan o'z qiymatigacha sanab chiqadi */
function useCount(to: number) {
  const [n, setN] = useState(() => (calm() ? to : 0))
  useEffect(() => {
    if (calm() || !to) { setN(to); return }
    let id = 0; const t0 = performance.now(), f = (t: number) => { const k = Math.min(1, (t - t0) / 900); setN(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(f) }
    // Oyna orqada tursa kadrlar to'xtaydi: aniq son baribir qo'yiladi
    id = requestAnimationFrame(f); const end = setTimeout(() => setN(to), 1100)
    return () => { cancelAnimationFrame(id); clearTimeout(end) }
  }, [to])
  return n
}
const Stat = ({ n, label, sum }: { n: number; label: string; sum?: boolean }) => { const v = useCount(n); return <div><dt>{label}</dt><dd aria-label={sum ? money(n) + " so'm" : String(n)}>{sum ? money(v) : v}{sum && <small>so'm</small>}</dd></div> }

/** Mijoz kartasi: do'kon pardasi ko'tariladi va ostidan karta chiqadi */
export function Pass({ me, url, onEdit, children }: { me: WebMe | null; url?: string | null; onEdit?: () => void; children?: ReactNode }) {
  const s = useStore(), done = (s.orders ?? []).filter((o) => o.status === 'done'), cut = done.reduce((n, o) => n + o.items.reduce((m, i) => m + Math.max(0, i.list * i.qty - i.total), 0), 0), full = (s.orders?.length ?? 0) >= 200
  const move = (e: PointerEvent<HTMLElement>) => { if (e.pointerType !== 'mouse' || calm()) return; const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height, st = e.currentTarget.style; st.setProperty('--rx', `${(.5 - y) * 7}deg`); st.setProperty('--ry', `${(x - .5) * 9}deg`); st.setProperty('--mx', `${x * 100}%`); st.setProperty('--my', `${y * 100}%`) }
  const rest = (e: PointerEvent<HTMLElement>) => { for (const k of ['--rx', '--ry']) e.currentTarget.style.removeProperty(k) }
  return <section className="pass" onPointerMove={move} onPointerLeave={rest}><div className="pass-in">
    {me ? <><div className="pass-n"><span className="ava">{url ? <img src={url} alt="" /> : initials(me.first_name)}</span><div><h2>{me.first_name} {me.last_name}</h2><p>{formatPhone(me.phone)}{me.verified !== false && <span className="pass-t" title="Raqam tasdiqlangan"><Icon name="check" size={13} stroke={3.2} /><span className="vh">Raqam tasdiqlangan</span></span>}</p></div>{onEdit && <button type="button" aria-label="Ma'lumotlarimni tahrirlash" onClick={onEdit}><Icon name="edit" size={19} /></button>}</div>
      <dl><Stat n={done.length} label="Xaridlar" />{!full && <Stat n={done.reduce((x, o) => x + o.total, 0)} label="Jami" sum />}{!full && cut > 0 && <Stat n={Math.round(cut)} label="Tejadingiz" sum />}</dl></> : children}
    <i className="pass-s" aria-hidden />
  </div></section>
}

/** Buyurtma yo'li: belgi bosqichdan bosqichga suriladi */
export function Road({ o }: { o: WebOrder }) {
  const p = steps(o), at = Math.max(0, p.indexOf(o.status)), ic = ({ new: 'clock', accepted: 'check', preparing: 'box', ready: 'bag', delivering: 'truck' } as Record<string, string>)[o.status] ?? 'check'
  return <div className="road" style={{ '--k': at / (p.length - 1) } as CSSProperties} role="img" aria-label={`${STATUS[o.status]}: ${p.length} bosqichdan ${at + 1}-chisi`}>{p.map((x) => <u key={x} />)}<i /><b><Icon name={ic} size={17} stroke={2.200} /></b></div>
}
export function Live({ o }: { o: WebOrder }) {
  const s = useStore(), wait = owes(o) && o.pay_check !== 'wait'
  return <Link className="live" to={`/shop/${s.slug}/b/${o.id}`}><header><span>Buyurtma #{o.number}</span><b>{money(o.total)} so'm</b></header><h2 key={o.status}>{STATUS[o.status]}</h2><Road o={o} />
    <footer className={wait ? 'pay' : ''}>{wait ? "To'lov kutilmoqda. Ochib, chekni yuboring" : o.pay_check === 'wait' && owes(o) ? "To'lov chekingiz tekshirilmoqda" : o.eta && Date.parse(o.eta) > Date.now() ? `Taxminan ${timeOf(o.eta)} da tayyor` : o.kind === 'delivery' ? 'Uyga yetkaziladi' : "Do'kondan olib ketasiz"}<Icon name="chev" size={17} /></footer></Link>
}

export function Quick() {
  const s = useStore(), b = `/shop/${s.slug}`, live = (s.orders ?? []).filter((o) => !over(o.status)).length
  const l: [string, string, string, number, string][] = [['/buyurtmalar', 'receipt', 'Buyurtmalar', live, 'ta ochiq'], ['/chat', 'chat', 'Chat', s.chatNew, 'ta yangi xabar'], ['/katalog?s=fav', 'heart', 'Sevimlilar', 0, '']]
  return <nav className="hops" aria-label="Tez o'tish">{l.map(([to, ic, t, n, w]) => <Link key={to} to={b + to} aria-label={n ? `${t}, ${n} ${w}` : t}><span><Icon name={ic} size={24} />{n > 0 && <em key={n}>{n > 99 ? '99+' : n}</em>}</span>{t}</Link>)}</nav>
}

/** Oldin olgan tovarlari, ko'p olingani birinchi. Hozir qolmaganlari chiqmaydi */
export function useOften(): ShopItem[] {
  const s = useStore(), m = new Map<string, number>()
  for (const o of s.orders ?? []) if (o.status === 'done') for (const i of o.items) m.set(i.product_id, (m.get(i.product_id) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).map(([id]) => s.byId.get(id)).filter((p): p is ShopItem => !!p?.has).slice(0, 10)
}

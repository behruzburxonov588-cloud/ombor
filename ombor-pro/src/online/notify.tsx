import './online.css'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import type { PollMsg, WebPoll } from '../shop/types'
import { money } from '../lib/format'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Switch } from './bits'

interface Prefs { sound: boolean; popup: boolean; sys: boolean; repeat: boolean; prep: boolean }
const KEY = 'ombor-onlayn-xabar', DEF: Prefs = { sound: true, popup: true, sys: false, repeat: true, prep: false }
export const prefs = (): Prefs => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEF } }

let cur: WebPoll | null | undefined; const subs = new Set<() => void>()
const share = (p: typeof cur) => { cur = p; subs.forEach((f) => f()) }
/** Buyurtmalar soni: undefined hali noma'lum, null do'kon yoqilmagan */
export const useWebState = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => cur)

let ctx: AudioContext | null = null
/** Ikki notali qo'ng'iroq: skaner tovushidan ajralib turadi */
export function ring() {
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    ;[880, 1174.7, 880, 1174.7].forEach((f, i) => { const o = ctx!.createOscillator(), g = ctx!.createGain(), t = t0 + i * .17; o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + .34) })
  } catch { /* ovozsiz qurilma */ }
}
/** Xabar kelganda bitta yumshoq tovush */
export function ding() {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); const t = ctx.currentTime; [659.3, 987.8].forEach((f, i) => { const o = ctx!.createOscillator(), g = ctx!.createGain(), a = t + i * .11; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.16, a + .015); g.gain.exponentialRampToValueAtTime(.001, a + .4); o.connect(g).connect(ctx!.destination); o.start(a); o.stop(a + .42) }) } catch { /* ovozsiz qurilma */ }
}
export function NotifyPrefs() {
  const [p, setP] = useState(prefs), toast = useToast(), put = (x: Partial<Prefs>) => { const n = { ...p, ...x }; setP(n); localStorage.setItem(KEY, JSON.stringify(n)) }
  async function sys(v: boolean) { if (!v) return put({ sys: false }); if (!('Notification' in window)) return toast("Bu brauzer bildirishnoma ko'rsata olmaydi", 'err'); const r = await Notification.requestPermission(); if (r === 'granted') put({ sys: true }); else toast("Brauzer ruxsat bermadi. Uni manzil qatoridagi sozlamadan yoqasiz", 'err') }
  return <div className="on-np"><Switch on={p.sound} set={(v) => { put({ sound: v }); if (v) ring() }} t="Ovoz" s="Yangi buyurtma va mijoz xabari kelganda" /><Switch on={p.repeat} disabled={!p.sound} set={(v) => put({ repeat: v })} t="Javob berilguncha takrorlash" s="Har daqiqada eslatadi" /><Switch on={p.popup} set={(v) => put({ popup: v })} t="Ekranda xabar" s="Qaysi sahifada bo'lsangiz ham chiqadi" /><Switch on={p.sys} set={sys} t="Kompyuter bildirishnomasi" s="Ombor Pro boshqa oyna ortida tursa ham ko'rinadi" /><Switch on={p.prep} set={(v) => put({ prep: v })} t="Yig'ish varaqasi o'zi chiqsin" s="Buyurtma tasdiqlanganda chek printeridan" /><p className="muted">Bu sozlama faqat shu qurilmaga tegishli.</p></div>
}

/** Yangi buyurtmani kuzatadi: 10 soniyada bir so'raydi, do'kon yoqilmagan bo'lsa bezovta qilmaydi */
export type Pop = { o: NonNullable<WebPoll['last']> } | { m: PollMsg }
export function useWebOrders(): { pop: Pop | null; hide: () => void } {
  const { shop } = useShop(), [pop, setPop] = useState<Pop | null>(null), msg = useRef(-1), seen = useRef<string | null | undefined>(undefined), rang = useRef(0)
  useEffect(() => {
    let on = true, t = 0, off = false; seen.current = undefined; msg.current = -1; share(undefined); setPop(null)
    const f = async () => {
      clearTimeout(t)
      try {
        const r = await api.web.poll(shop.id); if (!on) return
        off = !r; share(r); const pr = prefs(), id = r?.last?.id ?? null
        if (r?.last && seen.current !== undefined && id !== seen.current && Date.parse(r.last.at) > Date.now() - 900000) {
          if (pr.popup) setPop({ o: r.last }); if (pr.sound) { ring(); rang.current = Date.now() }
          if (pr.sys && document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(`Yangi buyurtma #${r.last.number}`, { body: `${r.last.name}, ${money(r.last.total)} so'm`, tag: r.last.id })
          window.dispatchEvent(new Event('ombor-web-new'))
        } else if (r?.new && pr.sound && pr.repeat && seen.current !== undefined && Date.now() - rang.current > 60000) { ring(); rang.current = Date.now() }
        const m = r?.msg, q = new URLSearchParams(location.search), here = !!m && !document.hidden && location.pathname === '/savdo/onlayn' && q.get('chat') === m.user_id
        if (m && msg.current >= 0 && m.n > msg.current && !here) {
          if (pr.popup) setPop((x) => (x && 'o' in x ? x : { m })); if (pr.sound) ding()
          if (pr.sys && document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(m.check ? `${m.name}: to'lov cheki` : m.name, { body: m.body ?? (m.photo ? 'Rasm yubordi' : 'Yangi xabar'), tag: 'chat-' + m.user_id })
          window.dispatchEvent(new Event('ombor-web-new'))
        }
        msg.current = Math.max(msg.current, m?.n ?? 0); setPop((x) => (!x || ('o' in x ? r?.new : m) ? x : null)); seen.current = id
      } catch { /* aloqa uzilsa keyingi safar */ }
      if (on) t = window.setTimeout(f, off ? 300000 : 10000)
    }
    f(); const now = () => { f() }, st = (e: StorageEvent) => { if (e.key?.startsWith('ombor-pro-demo')) f() }
    addEventListener('ombor-web', now); addEventListener('online', now); addEventListener('storage', st)
    return () => { on = false; clearTimeout(t); removeEventListener('ombor-web', now); removeEventListener('online', now); removeEventListener('storage', st) }
  }, [shop.id])
  return { pop, hide: () => setPop(null) }
}
export function OrderPop({ p, hide }: { p: Pop; hide: () => void }) {
  const l = useLocation(), chat = new URLSearchParams(l.search).get('chat'), o = 'o' in p ? p.o : null, m = 'm' in p ? p.m : null
  useEffect(() => { if (l.pathname === '/savdo/onlayn' && (o ? chat == null : chat === m?.user_id)) hide() }, [l.pathname, chat, o?.id, m?.n])
  if (m) return <div className="on-pop" role="status"><span><Icon name={m.check ? 'wallet' : 'chat'} size={24} /></span><div><b>{m.name}</b><small className="on-pm">{m.check ? "To'lov cheki yubordi" : m.body ?? (m.photo ? 'Rasm yubordi' : 'Yangi xabar')}</small></div><Link className="btn" to={'/savdo/onlayn?chat=' + m.user_id} onClick={hide}>Ochish</Link><button className="qb" aria-label="Yopish" onClick={hide}><Icon name="x" size={16} /></button></div>
  if (!o) return null
  return <div className="on-pop" role="alert"><span><Icon name="bag" size={24} /></span><div><b>Yangi buyurtma #{o.number}</b><small className="num">{o.name}, {o.items} xil tovar, {money(o.total)} so'm</small></div><Link className="btn" to={'/savdo/onlayn?id=' + o.id} onClick={hide}>Ochish</Link><button className="qb" aria-label="Yopish" onClick={hide}><Icon name="x" size={16} /></button></div>
}

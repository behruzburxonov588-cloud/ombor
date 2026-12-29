// Suhbat oynasi: mijoz sahifasi va do'kon paneli bir xil oynani ishlatadi
import './chat.css'
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ME, type PointerEvent as PE, type ReactNode, type RefObject } from 'react'
import { Icon } from '../components/Icon'
import { dateOf, money, timeOf, unitLabel } from '../lib/format'
import { shrinkPhoto } from '../lib/photo'
import { stockPhoto } from '../lib/stock-photo'
import type { ChatMsg, ChatPage, ChatSend, PayCheck } from './types'
import { errText, lost } from './err'
import { cardNo } from './shared'

export interface ThreadApi { load: (after?: number, before?: number) => Promise<ChatPage>; send: (id: string, d: ChatSend) => Promise<ChatMsg>; upload: (b: Blob) => Promise<string>; photo: (path: string) => Promise<string>; cut: (ids: string[], all: boolean) => Promise<void>; clear: (to: number) => Promise<void> }
/** Hali yetib bormagan xabar */
interface Out { id: string; d: ChatSend; blob?: Blob; url?: string; at: string; bad?: string; order?: ChatMsg['order']; product?: ChatMsg['product'] }
export type Extra = Pick<Out, 'order' | 'product'>

const GONE = "Xabar o'chirildi"

export function useThread(key: string, api: ThreadApi) {
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null), [seen, setSeen] = useState(0), [out, setOut] = useState<Out[]>([]), [more, setMore] = useState(false), [err, setErr] = useState('')
  const a = useRef(api), all = useRef<ChatMsg[] | null>(null), outs = useRef<Out[]>([]), line = useRef(Promise.resolve()), busy = useRef(false), past = useRef(false), hot = useRef(Date.now()), alive = useRef(0), local = useRef(new Map<string, string>()), dead = useRef(new Set<string>())
  a.current = api
  const put = useCallback((l: ChatMsg[], checks?: Record<string, PayCheck>) => {
    const old = all.current ?? [], m = new Map(old.map((x) => [x.id, x])); let ch = all.current === null || l.some((x) => !m.has(x.id))
    for (const x of l) if (!dead.current.has(x.id)) m.set(x.id, x)
    if (checks) for (const [id, c] of Object.entries(checks)) { const x = m.get(id); if (x && x.check !== c) { m.set(id, { ...x, check: c }); ch = true } }
    if (ch) { all.current = [...m.values()].sort((x, y) => x.n - y.n); setMsgs(all.current) }
    return ch
  }, [])
  /** Boshqa oynada yoki narigi tomonda o'chirilganlar shu yerda ham o'chadi */
  const trim = useCallback((from = 0, cut: Record<string, boolean> = {}) => {
    const old = all.current; if (!old) return
    const l = old.filter((x) => x.n > from && cut[x.id] !== false).map((x) => (cut[x.id] && !x.gone ? { ...x, body: GONE, photo: null, order: null, product: null, gone: true } : x))
    if (l.length !== old.length || l.some((x, i) => x !== old[i])) { all.current = l; setMsgs(l) }
  }, [])
  const sync = useCallback(async () => {
    if (busy.current) return; busy.current = true; const run = alive.current
    try {
      const first = all.current === null, p = await a.current.load(first ? undefined : all.current!.at(-1)?.n ?? 0); if (run !== alive.current) return
      if (put(p.msgs, p.checks) && !first) hot.current = Date.now()
      trim(p.from, p.cut)
      if (first) setMore(p.msgs.length >= 40)
      setSeen(p.seen); setErr('')
    } catch (e) { if (run === alive.current) setErr(errText(e)) } finally { busy.current = false }
  }, [put, trim])
  // Suhbat qizg'in paytda 3 soniyada, tinchiganda 10 soniyada bir so'raladi. Sahifa ko'rinmasa so'ralmaydi
  useEffect(() => {
    const run = ++alive.current; all.current = null; outs.current = []; busy.current = false; setMsgs(null); setOut([]); setSeen(0); setErr(''); setMore(false); hot.current = Date.now()
    let t = 0; const loop = async () => { if (document.visibilityState === 'visible') await sync(); if (run === alive.current) t = window.setTimeout(loop, Date.now() - hot.current < 120000 ? 3000 : 10000) }
    const now = () => { if (document.visibilityState === 'visible') void sync() }, st = (e: StorageEvent) => { if (e.key?.startsWith('ombor-pro-demo')) now() }, on = () => { now(); for (const o of outs.current) if (o.bad) again(o.id) }
    void loop(); document.addEventListener('visibilitychange', now); addEventListener('storage', st); addEventListener('online', on)
    return () => { alive.current++; clearTimeout(t); document.removeEventListener('visibilitychange', now); removeEventListener('storage', st); removeEventListener('online', on) }
  }, [key, sync])
  const setO = (f: (l: Out[]) => Out[]) => { outs.current = f(outs.current); setOut(outs.current) }
  const push = (id: string) => {
    const run = alive.current
    line.current = line.current.then(async () => {
      const o = outs.current.find((x) => x.id === id); if (!o || run !== alive.current) return
      try {
        if (o.blob && !o.d.photo) o.d.photo = await a.current.upload(o.blob)
        const m = await a.current.send(o.id, o.d); if (run !== alive.current) return
        if (o.url) local.current.set(o.id, o.url); put([m]); setO((l) => l.filter((x) => x.id !== id)); hot.current = Date.now(); void sync()
      } catch (e) { if (run === alive.current) setO((l) => l.map((x) => (x.id === id ? { ...x, bad: lost(e) ? "Internet yo'q, yuborilmadi" : errText(e) } : x))) }
    })
  }
  const again = (id: string) => { setO((l) => l.map((x) => (x.id === id ? { ...x, bad: undefined } : x))); push(id) }
  return {
    msgs, seen, out, more, err, sync, local: local.current,
    send(d: ChatSend, blob?: Blob, x?: Extra) { const id = crypto.randomUUID(); setO((l) => [...l, { id, d: { ...d }, blob, url: blob && URL.createObjectURL(blob), at: new Date().toISOString(), ...x }]); push(id) },
    again, drop: (id: string) => setO((l) => l.filter((x) => x.id !== id)),
    /** Xabarlarni o'chirish. fade tugagach ekrandan ketadi */
    async cut(ids: string[], on: boolean, fade: () => Promise<void>) { const run = alive.current; await a.current.cut(ids, on); ids.forEach((x) => dead.current.add(x)); await fade(); if (run === alive.current) trim(0, Object.fromEntries(ids.map((x) => [x, false]))) },
    async clear(fade: () => Promise<void>) { const run = alive.current, to = all.current?.at(-1)?.n ?? 0; await a.current.clear(to); await fade(); if (run === alive.current) { trim(to); setMore(false) } },
    async older() { const f = all.current?.[0]?.n; if (!f || past.current) return; past.current = true; const run = alive.current; try { const p = await a.current.load(undefined, f); if (run === alive.current) { setMore(p.msgs.length >= 40); put(p.msgs) } } catch (e) { if (run === alive.current) setErr(errText(e)) } finally { past.current = false } },
  }
}
export type ThreadState = ReturnType<typeof useThread>

const tk = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10)
const dayOf = (iso: string) => { const d = tk(iso), n = new Date().toISOString(); return d === tk(n) ? 'Bugun' : d === tk(new Date(Date.now() - 86400000).toISOString()) ? 'Kecha' : dateOf(iso) }
const Ticks = ({ s }: { s: 'go' | 'ok' | 'seen' }) => s === 'go' ? <Icon name="clock" size={13} /> : <svg className={'ch-tk' + (s === 'seen' ? ' two' : '')} viewBox="0 0 20 12" width="18" height="11" role="img" aria-label={s === 'seen' ? "O'qildi" : 'Yuborildi'}><path d="M1.500 6.500l3.500 3.500L12 2.500" />{s === 'seen' && <path d="M8.500 9.300l.8.700L16.500 2.500" />}</svg>
const Rich = ({ t }: { t: string }) => <>{t.split(/(https?:\/\/[^\s<>"]+)/).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer nofollow">{x}</a> : x))}</>
const CARD = /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/
export const CHECKS: Record<PayCheck, string> = { wait: 'Tekshirilmoqda', ok: "To'lov tasdiqlandi", no: 'Tasdiqlanmadi' }

function Photo({ path, url, get, open }: { path: string | null; url?: string; get: ThreadApi['photo']; open: (u: string) => void }) {
  const [u, setU] = useState(url ?? ''), [bad, setBad] = useState(false)
  const load = () => { if (path) { setBad(false); get(path).then(setU).catch(() => setBad(true)) } }
  useEffect(() => { if (!url) load() }, [path, url])
  return <button type="button" className={'ch-ph' + (u ? '' : ' load')} aria-label="Rasmni kattalashtirish" onClick={() => (bad ? load() : u && open(u))}>{u && !bad ? <img src={u} alt="Yuborilgan rasm" onError={() => setBad(true)} /> : bad ? <span><Icon name="undo" size={22} />Rasm ochilmadi, qayta yuklash</span> : null}</button>
}
export function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [big, setBig] = useState(false), x = useRef<HTMLButtonElement>(null)
  useEffect(() => { const was = document.activeElement as HTMLElement | null; x.current?.focus(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }; addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); was?.focus?.() } }, [onClose])
  return <div className={'ch-zoom' + (big ? ' big' : '')} role="dialog" aria-modal="true" aria-label="Rasm" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}><img src={src} alt="Yuborilgan rasm" onClick={() => setBig(!big)} /><button ref={x} type="button" aria-label="Yopish" onClick={onClose}><Icon name="x" size={24} /></button></div>
}

/** Klaviatura ochilganda oyna qolgan joyga sig'adi: yozuv joyi doim ko'rinadi */
export function useKeyboard(on = true) {
  const [s, setS] = useState<{ height: number; transform: string } | undefined>()
  useEffect(() => { const v = window.visualViewport; if (!v || !on) return; const f = () => setS(innerHeight - v.height > 120 || v.offsetTop > 0 ? { height: v.height, transform: `translateY(${v.offsetTop}px)` } : undefined); f(); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f) } }, [on])
  return s
}

export interface Pay { id: string; number: number; total: number }
export type Picker = (f: File, order?: string) => void
/** Barmoq hozir bosib turibdi: ko'tarilganda chiqqan oynaning tugmasi bosilib ketmaydi */
const eat = () => { const c = new AbortController(), o = { capture: true, passive: false, signal: c.signal }; addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); c.abort() }, o); addEventListener('touchcancel', () => c.abort(), o) }
/** Uzoq bosish (telefon) va o'ng tugma (kompyuter). Bosilgan joyning data-id si beriladi */
export function useHold(open: (id: string) => void) {
  const tm = useRef(0), at = useRef([0, 0]), held = useRef(false), f = useRef(open); f.current = open
  const id = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id, off = () => clearTimeout(tm.current)
  useEffect(() => off, [])
  return {
    onPointerDown: (e: PE) => { held.current = false; off(); const x = id(e); if (e.pointerType === 'mouse' || !x) return; at.current = [e.clientX, e.clientY]; tm.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(12); eat(); f.current(x) }, 420) },
    onPointerMove: (e: PE) => { if (Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 10) off() }, onPointerUp: off, onPointerCancel: off, onPointerLeave: off,
    onContextMenu: (e: ME) => { const x = id(e); if (!x || String(getSelection())) return; e.preventDefault(); off(); if (!held.current) { held.current = true; f.current(x) } },
    // Uzoq bosgandan keyin barmoq ko'tarilganda ostidagi tugma bosilib ketmaydi
    onClickCapture: (e: ME) => { if (held.current && e.detail) { held.current = false; e.preventDefault(); e.stopPropagation() } },
  }
}
/** Chat ustidagi kichik oyna: telefonda pastdan, kompyuterda o'rtada */
function Ask({ title, text, onClose, children }: { title: string; text?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), c = useRef(onClose); c.current = onClose
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null; box.current?.focus()
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); c.current() }
      if (e.key === 'Tab') { const l = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])], i = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length]?.focus() }
    }
    addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); was?.focus?.({ preventScroll: true }) }
  }, [])
  return <div className="ch-as" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}><div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{text && <p>{text}</p>}<div className="ch-al">{children}</div></div></div>
}

export interface ThreadProps {
  t: ThreadState; side: 'c' | 's'; photo: ThreadApi['photo']; children?: ReactNode; empty: ReactNode; say: (text: string, bad?: boolean) => void
  /** Bir bosishda yoziladigan gaplar. send bo'lsa darhol ketadi, bo'lmasa yozuv joyiga tushadi */
  quick?: { t: string; body?: string; send?: boolean }[]; quickAlways?: boolean
  /** To'lovi kutilayotgan buyurtmalar: rasm shu buyurtma cheki bo'lib ketadi */
  pays?: Pay[]; picker?: RefObject<Picker | null>
  /** Xabarga ilingan tovar yoki buyurtma */
  about?: Extra | null; onAbout?: () => void
  onOrder?: (id: string) => void; onProduct?: (id: string) => void; onCheck?: (m: ChatMsg, ok: boolean) => void; busy?: boolean; off?: string; draft: string
  /** Sarlavhadagi uch nuqta shu orqali menyuni ochadi */
  menu?: RefObject<(() => void) | null>; extra?: { icon: string; label: string; run: () => void }[]; /** Xabar o'chirildi */ onCut?: () => void; /** Suhbat butunlay o'chirildi */ onClear?: () => void
}
export function Thread({ t, side, photo, children, empty, say, quick = [], quickAlways, pays = [], picker, about, onAbout, onOrder, onProduct, onCheck, busy, off, draft, menu, extra = [], onCut, onClear }: ThreadProps) {
  const box = useRef<HTMLDivElement>(null), inn = useRef<HTMLDivElement>(null), ta = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null), stick = useRef(true), was0 = useRef(0), born = useRef<number | null>(null), tall = useRef(0)
  const [text, setText] = useState(() => sessionStorage.getItem(draft) ?? ''), [far, setFar] = useState(false), [below, setBelow] = useState(0), [zoom, setZoom] = useState(''), [img, setImg] = useState<{ b: Blob; u: string } | null>(null), [chek, setChek] = useState(''), [drag, setDrag] = useState(false)
  const [ask, setAsk] = useState<{ k: 'menu' | 'clear' } | { k: 'msg'; m: ChatMsg } | { k: 'del'; l: ChatMsg[] } | null>(null), [pick, setPick] = useState<string[] | null>(null), [work, setWork] = useState(false)
  const { msgs, out } = t, last = msgs?.at(-1)?.n ?? 0, was = useRef(0)
  if (msgs && born.current === null) born.current = last
  const down = (smooth?: boolean) => { stick.current = true; setFar(false); setBelow(0); box.current?.scrollTo({ top: box.current.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }) }
  // Pastda turgan odam pastda qoladi (rasm yuklansa, klaviatura ochilsa ham), yuqorini o'qiyotgan odam bezovta qilinmaydi
  useEffect(() => { const b = box.current, i = inn.current; if (!b || !i) return; const o = new ResizeObserver(() => { if (stick.current) b.scrollTop = b.scrollHeight }); o.observe(i); o.observe(b); return () => o.disconnect() }, [!!msgs])
  useLayoutEffect(() => {
    if (!msgs) return
    const n = was.current ? msgs.filter((m) => m.n > was.current && m.side !== side).length : 0; if (stick.current) down(); else if (n) setBelow((x) => x + n)
    was.current = last
  }, [last, !!msgs])
  useLayoutEffect(() => { if (out.length) down() }, [out.length])
  // Eskilari yuklanganda ko'rib turgan joy qimirlamaydi
  const top = msgs?.[0]?.n
  useLayoutEffect(() => { const b = box.current; if (b && tall.current) { b.scrollTop += b.scrollHeight - tall.current; tall.current = 0 } }, [top])
  const older = () => { const b = box.current; if (!b || !t.more || tall.current) return; tall.current = b.scrollHeight; void t.older().finally(() => setTimeout(() => { tall.current = 0 }, 60)) }
  const grow = () => { const e = ta.current; if (e) { e.style.height = 'auto'; e.style.height = Math.min(140, e.scrollHeight) + 'px' } }
  useLayoutEffect(grow, [text])
  useEffect(() => { try { if (text) sessionStorage.setItem(draft, text); else sessionStorage.removeItem(draft) } catch { /* saqlanmasa ham yoziladi */ } }, [text, draft])
  const take = async (f?: File | null, order?: string) => {
    if (!f) return
    try { if (f.size > 30e6) throw 0; const b = await shrinkPhoto(f, 1600); setImg((o) => { if (o) URL.revokeObjectURL(o.u); return { b, u: URL.createObjectURL(b) } }); setChek(order ?? (pays.length ? pays[0].id : '')) } catch { say(f.size > 30e6 ? 'Rasm juda katta' : /^image\//.test(f.type) ? 'Bu rasm ochilmadi. Boshqasini tanlang' : 'Faqat rasm yuboriladi. Chekni skrinshot qiling', true) }
  }
  if (picker) picker.current = (f, o) => void take(f, o)
  const go = (body = text) => { body = body.trim(); if (!body && !about) return; t.send({ body: body || undefined, product: about?.product?.id, order: about?.order?.id }, undefined, about ?? undefined); setText(''); onAbout?.(); ta.current?.focus({ preventScroll: true }) }
  const goImg = () => { if (!img) return; const o = pays.find((x) => x.id === chek); t.send({ body: text.trim() || undefined, order: o?.id, check: !!o }, img.b, o ? { order: { ...o, status: 'new' } } : undefined); setImg(null); setText('') }
  const list = [...(msgs ?? []).map((m) => ({ m, o: null as Out | null })), ...out.map((o) => ({ o, m: { id: o.id, n: Infinity, side, body: o.d.body?.trim() || null, photo: null, check: o.d.check ? 'wait' : null, at: o.at, order: o.order ?? null, product: o.product ?? null } as ChatMsg }))]
  const find = (id: string) => msgs?.find((m) => m.id === id), flip = (id: string) => setPick((l) => (l ?? []).includes(id) ? l!.filter((x) => x !== id) : [...(l ?? []), id])
  const hold = useHold((id) => { const m = find(id); if (!m) return; ta.current?.blur(); if (pick) flip(id); else setAsk({ k: 'msg', m }) })
  if (menu) menu.current = () => { ta.current?.blur(); setAsk({ k: 'menu' }) }
  const picked = (pick ?? []).map(find).filter((m): m is ChatMsg => !!m)
  // O'chirilgan xabarlar o'z joyida yig'ilib ketadi, qolganlari silliq suriladi
  const fade = async (ids?: string[]) => {
    const l = [...(inn.current?.querySelectorAll<HTMLElement>('[data-id]') ?? [])].filter((e) => !ids || ids.includes(e.dataset.id!)); if (!l.length || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const end = Promise.all(l.map((e) => { e.style.overflow = 'hidden'; return e.animate([{ height: e.offsetHeight + 'px', opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)', offset: .5 }, { height: 0, marginTop: 0, marginBottom: 0, opacity: 0, transform: 'scale(.94)' }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished }))
    await Promise.race([end, new Promise((r) => setTimeout(r, 500))]).catch(() => {})
  }
  const act = async (f: () => Promise<void>, ok: string, then?: () => void) => { if (work) return; setWork(true); try { await f(); setAsk(null); setPick(null); if (ok) say(ok); then?.() } catch (e) { say(errText(e), true) } finally { setWork(false) } }
  const del = (l: ChatMsg[], on: boolean) => void act(() => t.cut(l.map((m) => m.id), on, () => { setAsk(null); return fade(l.map((m) => m.id)) }), '', onCut)
  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => say('Nusxa olindi')).catch(() => say("Nusxalab bo'lmadi", true))
  const sel = (id: string) => (pick ? { role: 'checkbox', tabIndex: 0, 'aria-checked': pick.includes(id), onClick: () => flip(id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(id) } } } : {})
  const chips = quick.length > 0 && !off && !img && (quickAlways ? !text : msgs?.length === 0 && !out.length)
  return <div className={'ch' + (drag ? ' drag' : '') + (pick ? ' pick' : '')} onDragOver={(e) => { if (!off && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false) }} onDrop={(e) => { if (off) return; e.preventDefault(); setDrag(false); void take(e.dataTransfer.files[0]) }}>
    {children}
    <div className="ch-mid"><div className="ch-list" ref={box} tabIndex={0} role="log" aria-label="Suhbat" onScroll={(e) => { const b = e.currentTarget, d = b.scrollHeight - b.scrollTop - b.clientHeight; if (d < 60) { stick.current = true; setBelow(0) } else if (b.scrollTop < was0.current - 1) stick.current = false; was0.current = b.scrollTop; setFar(!stick.current && d > 300); if (b.scrollTop < 120) older() }} {...hold}><div ref={inn}>
      {t.err && !msgs && <div className="ch-emp"><Icon name="alert" size={30} /><b>Suhbat ochilmadi</b><p>{t.err}</p><button type="button" className="ch-b" onClick={() => void t.sync()}>Qayta urinish</button></div>}
      {!msgs && !t.err && <div className="ch-sk" aria-busy="true" aria-label="Yuklanmoqda"><i /><i /><i /><i /></div>}
      {t.more && <p className="ch-old">Oldingi xabarlar yuklanmoqda…</p>}
      {msgs && !list.length && <div className="ch-emp">{empty}</div>}
      {list.map(({ m, o }, i) => {
        const p = list[i - 1]?.m, x = list[i + 1]?.m, day = !p || tk(p.at) !== tk(m.at), mine = m.side === side, near = (a?: ChatMsg) => !!a && a.side === m.side && tk(a.at) === tk(m.at) && Math.abs(Date.parse(a.at) - Date.parse(m.at)) < 300000, card = !mine && m.body?.match(CARD)?.[0]
        if (m.side === 'x') return <Fragment key={m.id}>{day && <p className="ch-day"><span>{dayOf(m.at)}</span></p>}<p data-id={m.id} {...sel(m.id)} className={'ch-sys' + (pick?.includes(m.id) ? ' csel' : '') + (/qabul qilindi/.test(m.body ?? '') ? ' ok' : /tasdiqlanmadi|bekor/.test(m.body ?? '') ? ' no' : '')}><span>{m.order && <b>#{m.order.number}</b>}{m.body}<time>{timeOf(m.at)}</time></span></p></Fragment>
        return <Fragment key={m.id}>{day && <p className="ch-day"><span>{dayOf(m.at)}</span></p>}
          <div data-id={o ? undefined : m.id} {...(o ? {} : sel(m.id))} className={'ch-m ' + (pick?.includes(m.id) ? 'csel ' : '') + (m.gone ? 'cgo ' : '') + (mine ? 'cmi' : 'cyo') + (!day && near(p) ? ' csub' : '') + (near(x) ? '' : ' ctail') + (m.n > (born.current ?? 0) ? ' cin' : '') + (o?.bad ? ' cbad' : '') + (m.photo || o?.blob ? ' cpic' : '')}><div className="ch-bb" inert={!!pick}>
            {side === 's' && mine && !(!day && near(p)) && m.who && <small className="ch-who">{m.who}</small>}
            {(m.photo || o?.url) && <Photo path={m.photo} url={o?.url ?? t.local.get(m.id)} get={photo} open={setZoom} />}
            {m.product && <button type="button" className="ch-pr" onClick={() => onProduct?.(m.product!.id)}><span>{(m.product.photo ?? stockPhoto(m.product.name)) ? <img src={m.product.photo ?? stockPhoto(m.product.name)!} alt="" /> : <Icon name="box" size={22} />}</span><span><b>{m.product.name}</b><small>{money(m.product.price)} so'm{m.product.unit !== 'dona' && ' / ' + unitLabel(m.product.unit)}</small></span></button>}
            {m.order && <button type="button" className="ch-or" onClick={() => onOrder?.(m.order!.id)}><Icon name={m.check ? 'wallet' : 'receipt'} size={18} /><span><b>{m.check ? "To'lov cheki" : 'Buyurtma'} #{m.order.number}</b><small>{money(m.check ? m.order.sum ?? m.order.total : m.order.total)} so'm</small></span></button>}
            {m.check && !o && <p className={'ch-ck c-' + m.check}><Icon name={m.check === 'ok' ? 'check' : m.check === 'no' ? 'x' : 'clock'} size={15} stroke={2.6} />{CHECKS[m.check]}</p>}
            {m.body && <p className="ch-t">{m.gone && <Icon name="trash" size={15} />}<Rich t={m.body} /></p>}
            {card && <button type="button" className="ch-cp" onClick={() => navigator.clipboard.writeText(card.replace(/\D/g, '')).then(() => say('Karta raqami nusxalandi')).catch(() => say("Nusxalab bo'lmadi, raqamni belgilab oling", true))}><Icon name="copy" size={16} />Karta raqamini nusxalash</button>}
            {m.check === 'wait' && onCheck && <div className="ch-ys"><button type="button" className="y" disabled={busy} onClick={() => onCheck(m, true)}><Icon name="check" size={18} stroke={2.6} />Pul tushdi</button><button type="button" disabled={busy} onClick={() => onCheck(m, false)}>Tushmadi</button></div>}
            <span className="ch-tm"><time>{timeOf(m.at)}</time>{mine && <Ticks s={o ? 'go' : t.seen >= m.n ? 'seen' : 'ok'} />}</span>
            {!o && !pick && <button type="button" className="ch-mo" aria-label="Xabar menyusi" onClick={() => setAsk({ k: 'msg', m })}><Icon name="more" size={18} stroke={2.8} /></button>}</div>
            {o?.bad && <div className="ch-er" role="alert"><span>{o.bad}</span><button type="button" onClick={() => t.again(o.id)}>Qayta yuborish</button><button type="button" onClick={() => { if (o.d.body && !text) setText(o.d.body); t.drop(o.id) }}>O'chirish</button></div>}</div></Fragment> })}
    </div></div>
    {(far || below > 0) && <button type="button" className="ch-dn" aria-label={below ? `${below} ta yangi xabar, pastga` : 'Pastga'} onClick={() => down(true)}><Icon name="chev" size={22} stroke={2.4} />{below > 0 && <em>{below}</em>}</button>}</div>
    {t.err && msgs && <p className="ch-net" role="status"><Icon name="alert" size={16} />{t.err}</p>}
    {pick ? <div className="ch-sb"><button type="button" aria-label="Tanlashni yopish" onClick={() => setPick(null)}><Icon name="x" size={22} /></button><b role="status">{picked.length ? `${picked.length} ta tanlandi` : 'Xabarlarni bosib tanlang'}</b><button type="button" className="d" disabled={!picked.length} onClick={() => setAsk({ k: 'del', l: picked })}><Icon name="trash" size={20} />O'chirish</button></div>
      : off ? <p className="ch-off">{off}</p> : <div className="ch-in">
      {chips && <div className="ch-q" role="group" aria-label="Tayyor gaplar">{quick.map((q) => <button type="button" key={q.t} onClick={() => { if (q.send) go(q.body ?? q.t); else { setText(q.body ?? q.t); ta.current?.focus() } }}>{q.t}</button>)}</div>}
      {about && <div className="ch-ab"><Icon name={about.product ? 'tag' : 'receipt'} size={18} /><span><b>{about.product?.name ?? `Buyurtma #${about.order!.number}`}</b><small>{about.product ? 'Shu tovar haqida savol' : `${money(about.order!.total)} so'm`}</small></span><button type="button" aria-label="Olib tashlash" onClick={onAbout}><Icon name="x" size={18} /></button></div>}
      <form onSubmit={(e) => { e.preventDefault(); go() }}>
        <button type="button" className="ch-at" aria-label="Rasm yoki chek yuborish" onClick={() => file.current?.click()}><Icon name="image" size={23} /></button><input ref={file} hidden type="file" accept="image/*" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} />
        <textarea ref={ta} rows={1} maxLength={2000} value={text} aria-label="Xabar" placeholder="Xabar yozing" enterKeyHint={matchMedia('(pointer: fine)').matches ? 'send' : 'enter'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); go() } }}
          onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); void take(f) } }} />
        <button type="submit" className={'ch-go' + (text.trim() || about ? ' on' : '')} aria-label="Yuborish" disabled={!text.trim() && !about}><Icon name="send" size={21} /></button></form></div>}
    {drag && <div className="ch-drop" aria-hidden><Icon name="image" size={40} />Rasmni shu yerga tashlang</div>}
    {img && <div className="ch-pv" role="dialog" aria-modal="true" aria-label="Rasmni yuborish" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setImg(null) } }}>
      <header><b>{chek ? "To'lov cheki" : 'Rasm'}</b><button type="button" autoFocus aria-label="Yopish" onClick={() => setImg(null)}><Icon name="x" size={22} /></button></header>
      <div className="ch-pi"><img src={img.u} alt="Yuboriladigan rasm" /></div>
      {pays.length > 0 && <div className="ch-pc" role="group" aria-label="Rasm turi">{pays.map((p) => <button type="button" key={p.id} className={chek === p.id ? 'on' : ''} aria-pressed={chek === p.id} onClick={() => setChek(p.id)}><b>#{p.number} buyurtma cheki</b><small>{money(p.total)} so'm</small></button>)}<button type="button" className={chek ? '' : 'on'} aria-pressed={!chek} onClick={() => setChek('')}><b>Oddiy rasm</b><small>to'lov emas</small></button></div>}
      <form onSubmit={(e) => { e.preventDefault(); goImg() }}><input maxLength={2000} value={text} aria-label="Izoh" placeholder="Izoh (ixtiyoriy)" onChange={(e) => setText(e.target.value)} /><button type="submit" className="ch-ps"><Icon name="send" size={20} />{chek ? 'Chekni yuborish' : 'Yuborish'}</button></form></div>}
    {ask?.k === 'menu' && <Ask title="Suhbat" onClose={() => setAsk(null)}>
      {extra.map((x) => <button type="button" key={x.label} onClick={() => { setAsk(null); x.run() }}><Icon name={x.icon} size={21} />{x.label}</button>)}
      {msgs?.length ? <><button type="button" onClick={() => { setAsk(null); setPick([]) }}><Icon name="check" size={21} />Xabarlarni tanlash</button><button type="button" className="d" onClick={() => setAsk({ k: 'clear' })}><Icon name="trash" size={21} />Suhbatni o'chirish</button></> : <p>Hali xabar yo'q</p>}</Ask>}
    {ask?.k === 'msg' && <Ask title={ask.m.body && !ask.m.gone ? (ask.m.body.length > 90 ? ask.m.body.slice(0, 90) + '…' : ask.m.body) : ask.m.gone ? GONE : ask.m.check ? "To'lov cheki" : ask.m.photo ? 'Rasm' : 'Xabar'} onClose={() => setAsk(null)}>
      {ask.m.body && !ask.m.gone && <button type="button" onClick={() => { const b = ask.m.body!; setAsk(null); void copy(b) }}><Icon name="copy" size={21} />Nusxa olish</button>}
      <button type="button" onClick={() => { setPick([ask.m.id]); setAsk(null) }}><Icon name="check" size={21} />Bir nechtasini tanlash</button>
      <button type="button" className="d" onClick={() => setAsk({ k: 'del', l: [ask.m] })}><Icon name="trash" size={21} />O'chirish</button></Ask>}
    {ask?.k === 'del' && <Del l={ask.l} side={side} work={work} go={(on) => del(ask.l, on)} onClose={() => setAsk(null)} />}
    {ask?.k === 'clear' && <Ask title="Suhbat o'chirilsinmi?" text={CLEAR[side]} onClose={() => setAsk(null)}>
      <button type="button" className="d f" disabled={work} onClick={() => void act(() => t.clear(() => { setAsk(null); return fade() }), side === 's' ? "Suhbat o'chirildi" : '', onClear)}><Icon name="trash" size={21} />Ha, o'chirish</button><button type="button" className="c" onClick={() => setAsk(null)}>Bekor qilish</button></Ask>}
    {zoom && <Lightbox src={zoom} onClose={() => setZoom('')} />}
  </div>
}

export const CLEAR = { c: "Hamma xabar sizda o'chadi, do'konda qoladi. Buyurtmalaringizga ta'sir qilmaydi.", s: "Suhbat sizning ro'yxatingizdan ketadi, mijozda qoladi. Mijoz yana yozsa, qaytadan chiqadi." }
/** Qayerdan o'chishi tugmaning o'zida yoziladi. Narigi tomonda faqat o'zi yozgan xabar o'chadi */
function Del({ l, side, work, go, onClose }: { l: ChatMsg[]; side: 'c' | 's'; work: boolean; go: (on: boolean) => void; onClose: () => void }) {
  const one = l.length === 1, wait = side === 's' && l.some((m) => m.check === 'wait'), chek = l.some((m) => m.check), own = l.every((m) => m.side === side), on = own && !chek && !l.some((m) => m.gone), who = side === 'c' ? "do'konda" : 'mijozda', bu = side === 'c' ? 'menda' : 'bizda'
  return <Ask title={one ? "Xabar o'chirilsinmi?" : `${l.length} ta xabar o'chirilsinmi?`} onClose={onClose}
    text={wait ? "Bu yerda tekshirilmagan to'lov cheki bor. Avval pul tushganini belgilang, keyin o'chirasiz." : chek ? `To'lov cheki pul hujjati, u ${who} qoladi.` : on ? undefined : own ? undefined : `${one ? 'Bu xabarni' : 'Ayrimlarini'} ${side === 'c' ? "do'kon" : 'mijoz'} yozgan, shuning uchun faqat ${side === 'c' ? 'sizda' : "do'koningizda"} o'chadi.`}>
    {!wait && on && <button type="button" className="d f" disabled={work} onClick={() => go(true)}><Icon name="trash" size={21} />{side === 'c' ? 'Menda' : 'Bizda'} ham, {who} ham o'chirish</button>}
    {!wait && <button type="button" className={'d' + (on ? '' : ' f')} disabled={work} onClick={() => go(false)}><Icon name="trash" size={21} />Faqat {bu} o'chirish</button>}
    <button type="button" className="c" onClick={onClose}>{wait ? 'Tushunarli' : 'Bekor qilish'}</button></Ask>
}

/** O'tkazma uchun karta: raqam bir bosishda nusxalanadi */
export function PayCard({ no, name, total, number, say, children, small }: { no: string; name: string; total: number; number: number; say: (t: string, bad?: boolean) => void; children?: ReactNode; small?: boolean }) {
  const [ok, setOk] = useState(''), tm = useRef(0), copy = (v: string, k: string, t: string) => navigator.clipboard.writeText(v).then(() => { setOk(k); clearTimeout(tm.current); tm.current = window.setTimeout(() => setOk(''), 1800); say(t) }).catch(() => say("Nusxalab bo'lmadi, raqamni belgilab oling", true))
  return <section className={'tkc' + (small ? ' sm' : '')} aria-label={`Buyurtma #${number} to'lovi`}><div className="tkc-c"><i aria-hidden />
    <button type="button" className="tkc-s" onClick={() => copy(String(total), 's', 'Summa nusxalandi')}><small>Buyurtma #{number} uchun o'tkaziladi</small><b>{money(total)} so'm<Icon name={ok === 's' ? 'check' : 'copy'} size={17} /></b></button>
    <button type="button" className="tkc-n" onClick={() => copy(no, 'n', 'Karta raqami nusxalandi')}><span>{cardNo(no)}</span><em><Icon name={ok === 'n' ? 'check' : 'copy'} size={17} />{ok === 'n' ? 'Nusxalandi' : 'Nusxalash'}</em></button>
    <small className="tkc-h">{name}</small></div>{children}</section>
}

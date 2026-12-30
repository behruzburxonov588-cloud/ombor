import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money, qty as fq, unitLabel } from '../lib/format'
import { stockPhoto } from '../lib/stock-photo'
import { Shakl } from './Shakl'
import type { ShopItem } from './types'
import { useStore } from './ctx'
import { Mini } from './Bezak'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const stepOf = (u: string) => ['kg', 'litr', 'metr', 'm2', 'm3'].includes(u) ? .5 : 1
export const maxOf = (p: ShopItem) => Math.min(p.left ?? 1e5, p.max ?? 1e5)
export const pics = (p: ShopItem) => [...new Set([p.photo, ...p.photos].filter(Boolean) as string[])]
export const pct = (p: ShopItem) => (p.old ? Math.round((1 - p.price / p.old) * 100) : 0)

/** Savatdagi tovarlar puli (yetkazishsiz) */
export const useSum = () => { const { cart, byId } = useStore(); return Math.round(cart.reduce((n, r) => n + (byId.get(r.id)?.price ?? 0) * r.qty, 0)) }
/** Ekranga yaqinlashganda bir marta "seen" bo'ladi: tovarlar shunda terib chiqiladi */
export function useSeen<T extends Element>() {
  const [seen, setSeen] = useState(false), io = useRef<IntersectionObserver | null>(null)
  const ref = useCallback((el: T | null) => { io.current?.disconnect(); if (!el) return; io.current = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { setSeen(true); io.current?.disconnect() } }, { rootMargin: '0px 0px -8% 0px' }); io.current.observe(el) }, [])
  return [ref, seen] as const
}
/** Bosilgan tovar rasmi kattalashib, tovar sahifasidagi rasmga aylanadi. Brauzer bilmasa oddiy o'tadi */
export function morph(e: MouseEvent, el: HTMLElement | null, id: string, go: () => void) {
  if (!el || calm() || !('startViewTransition' in document) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return
  e.preventDefault(); const root = document.documentElement; el.style.viewTransitionName = 'tovar'
  const t = document.startViewTransition(async () => {
    root.classList.add('vt'); el.style.viewTransitionName = ''; go()
    for (let i = 0; i < 50 && document.querySelector<HTMLElement>('.prod')?.dataset.id !== id; i++) await new Promise((r) => setTimeout(r, 10))
    await new Promise((r) => setTimeout(r, 20))
  })
  t.ready.catch(() => {}); t.finished.catch(() => {}).finally(() => root.classList.remove('vt'))
}
/** Tovarning o'z rasmi yoki nomiga mos tayyor rasm bormi */
export const hasPic = (p: ShopItem) => !!(p.photo ?? p.photos[0] ?? stockPhoto(p.name))
export function Pic({ src, name, eager }: { src?: string | null; name: string; eager?: boolean }) {
  const [bad, setBad] = useState(false), [ok, setOk] = useState(false), u = src || stockPhoto(name)
  useEffect(() => { setBad(false) }, [u])
  return u && !bad ? <img className={'pic' + (ok ? ' ok' : '')} src={u} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" ref={(e) => { if (e?.complete && e.naturalWidth) setOk(true) }} onLoad={() => setOk(true)} onError={() => setBad(true)} /> : <Shakl name={name} />
}

let flying = 0
/** Tovar rasmi savatga uchib boradi */
export function fly(from: Element | null | undefined) {
  const to = [...document.querySelectorAll('.bag')].find((e) => e.getClientRects().length)
  if (!from || !to || calm() || flying > 2) return
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), el = from.cloneNode(true) as HTMLElement
  Object.assign(el.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', borderRadius: '20px', overflow: 'hidden', zIndex: '80', pointerEvents: 'none', margin: '0' })
  el.setAttribute('aria-hidden', 'true'); document.body.append(el); flying++
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2
  const an = el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .5}px, ${dy * .5 - 60}px) scale(.5)`, opacity: 1, offset: .5 }, { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: .3 }], { duration: 520, easing: 'cubic-bezier(.45,0,.3,1)' })
  let end = false; const f = () => { if (!end) { end = true; flying--; el.remove() } }; an.onfinish = f; an.oncancel = f; setTimeout(f, 900)
}

/** Son tanlash. Savatda yo'q bo'lsa bitta "+" tugma */
export function Stepper({ p, from, big, wide }: { p: ShopItem; from?: () => Element | null | undefined; big?: boolean; wide?: boolean }) {
  const s = useStore(), q = s.qtyOf(p.id), st = stepOf(p.unit), max = maxOf(p)
  if (!p.has && !q) return null
  const set = (n: number) => {
    if (n > q && n > max) { s.say(p.max != null && max === p.max ? `Bitta buyurtmada ko'pi bilan ${fq(max, p.unit)}` : `Faqat ${fq(max, p.unit)} qoldi`, { bad: true }); return }
    if (!q && n > 0) fly(from?.())
    s.setQty(p.id, Math.round(n * 1000) / 1000)
  }
  return <div className={'qty' + (q ? ' on' : '') + (big ? ' big' : '') + (wide ? ' full' : '')} onClick={(e) => { e.preventDefault(); e.stopPropagation() }}>
    {q > 0 && <><button type="button" aria-label={`${p.name}: kamaytirish`} onClick={() => set(q - st)}><Icon name={q <= st ? 'trash' : 'minus'} size={18} /></button><b key={q} aria-live="polite">{fq(q)}</b></>}
    <button type="button" aria-label={q ? `${p.name}: ko'paytirish` : `${p.name}: savatga qo'shish`} onClick={() => set(q + (q ? st : 1))}><Icon name={wide && !q ? 'bag' : 'plus'} size={wide && !q ? 18 : 20} stroke={wide && !q ? 2 : 2.4} />{wide && !q && 'Savatga'}</button>
  </div>
}

export function Fav({ id, name }: { id: string; name: string }) {
  const s = useStore(), on = s.favs.includes(id)
  return <button type="button" className={'fav' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? `${name}: sevimlilardan olish` : `${name}: sevimlilarga qo'shish`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); s.toggleFav(id) }}><Icon name="heart" size={20} /></button>
}
export const Price = ({ p }: { p: ShopItem }) => <span className={'price' + (p.old ? ' cut' : '')}><b>{money(p.price)}</b><small>so'm{p.unit !== 'dona' && ' / ' + unitLabel(p.unit)}</small>{p.old && <span><i>−{pct(p)}%</i><s>{money(p.old)}</s></span>}</span>

export function Card({ p, i = 0 }: { p: ShopItem; i?: number }) {
  const { slug } = useStore(), box = useRef<HTMLDivElement>(null), go = useNavigate(), to = `/shop/${slug}/t/${p.id}`
  return <article className={'item' + (p.has ? '' : ' out')} style={{ '--i': Math.min(i, 10) } as CSSProperties}>
    <div className="shot" ref={box}><Pic src={p.photo ?? p.photos[0]} name={p.name} />{!p.has && <i className="gone">Qolmagan</i>}</div>
    <div className="cap"><Price p={p} /><Link to={to} className="nm" onClick={(e) => morph(e, box.current, p.id, () => go(to))}>{p.name}</Link>{p.left != null && p.has && <em>{fq(p.left, p.unit)} qoldi</em>}</div>
    <Fav id={p.id} name={p.name} /><Stepper p={p} wide from={() => box.current} />
  </article>
}
/** Ixcham tovar qatori: rasm, nomi, narxi va savat tugmasi */
export function Line({ p, i = 0 }: { p: ShopItem; i?: number }) {
  const { slug } = useStore(), box = useRef<HTMLDivElement>(null)
  return <article className={'ln' + (p.has ? '' : ' out')} style={{ '--i': Math.min(i, 8) } as CSSProperties}><div className="shot" ref={box}><Pic src={p.photo ?? p.photos[0]} name={p.name} /></div><div><Link to={`/shop/${slug}/t/${p.id}`}>{p.name}</Link><Price p={p} /></div>{p.has ? <Stepper p={p} from={() => box.current} /> : <small>Qolmagan</small>}</article>
}
export const Grid = ({ list }: { list: ShopItem[] }) => <div className="grid seen">{list.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>
export function Shelf({ title, list, to, tone }: { title: string; list: ShopItem[]; to?: string; tone?: 'deal' | 'soft' }) {
  const [ref, seen] = useSeen<HTMLElement>(), row = useRef<HTMLDivElement>(null), [end, setEnd] = useState([true, true])
  // O'q tugmalar faqat sichqoncha bilan suriladigan joy bo'lsa chiqadi
  const look = useCallback(() => { const r = row.current; if (r) setEnd((o) => { const n = [r.scrollLeft < 8, r.scrollLeft + r.clientWidth > r.scrollWidth - 8]; return n[0] === o[0] && n[1] === o[1] ? o : n }) }, [])
  useEffect(() => { const r = row.current; if (!r) return; const o = new ResizeObserver(look); o.observe(r); look(); return () => o.disconnect() }, [look, list.length])
  if (!list.length) return null
  const roll = (d: number) => row.current?.scrollBy({ left: d * row.current.clientWidth * .8, behavior: calm() ? 'auto' : 'smooth' })
  return <section ref={ref} className={'shelf' + (tone ? ' pan ' + tone : '') + (seen ? ' seen' : '')}><header><h2>{title}<Mini n={1} /></h2><div>{to && list.length > 2 && <Link to={to}>Hammasi</Link>}{!(end[0] && end[1]) && <span className="roll"><button type="button" aria-label={`${title}: orqaga`} disabled={end[0]} onClick={() => roll(-1)}><Icon name="back" size={20} /></button><button type="button" aria-label={`${title}: oldinga`} disabled={end[1]} onClick={() => roll(1)}><Icon name="back" size={20} /></button></span>}</div></header><div className="row" ref={row} onScroll={look}>{list.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div></section>
}
export const Skel = ({ n = 6 }: { n?: number }) => <div className="grid seen" aria-busy="true" aria-label="Yuklanmoqda">{Array.from({ length: n }, (_, i) => <div className="item sk" key={i}><div className="shot" /><i /><i /></div>)}</div>

export function Top({ title, back, children }: { title: ReactNode; back?: string; children?: ReactNode }) {
  const go = useNavigate()
  return <header className="top">{back && <button type="button" className="rb" aria-label="Orqaga" onClick={() => (history.state?.idx > 0 ? go(-1) : go(back))}><Icon name="back" size={22} /></button>}{title ? <h1>{title}{!back && <Mini />}</h1> : <span className="sp" />}{children}</header>
}
export function Blank({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ReactNode }) {
  return <div className="blank"><span><Icon name={icon} size={34} stroke={1.700} /><Mini n={1} /></span><h2>{title}</h2>{text && <p>{text}</p>}{children}</div>
}

const open: symbol[] = []
/** Pastdan chiqadigan oyna. Pastga sursa yoki Esc bosilsa yopiladi */
export function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), me = useRef(Symbol()), y = useRef<number | null>(null), close = useRef(onClose); close.current = onClose
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, s = me.current; open.push(s); box.current?.focus(); document.documentElement.classList.add('lock')
    const h = (e: KeyboardEvent) => {
      if (open[open.length - 1] !== s) return
      if (e.key === 'Escape') close.current()
      if (e.key === 'Tab') { const l = [...(box.current?.querySelectorAll<HTMLElement>('button,a[href],input,textarea,select,[tabindex="0"]') ?? [])].filter((x) => !x.hasAttribute('disabled') && x.offsetParent); if (!l.length) return; const a = l[0], z = l[l.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } }
    }
    addEventListener('keydown', h); return () => { open.splice(open.indexOf(s), 1); removeEventListener('keydown', h); if (!open.length) document.documentElement.classList.remove('lock'); was?.focus?.() }
  }, [])
  return createPortal(<div className="veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
      <div className="grip" onPointerDown={(e) => { y.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={(e) => { if (y.current != null && box.current) box.current.style.transform = `translateY(${Math.max(0, e.clientY - y.current)}px)` }} onPointerUp={(e) => { const d = y.current == null ? 0 : e.clientY - y.current; y.current = null; if (d > 90) onClose(); else if (box.current) box.current.style.transform = '' }}><i /></div>
      <header><h2>{title}</h2><button type="button" className="rb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={20} /></button></header>
      <div className="body">{children}</div>{foot && <footer>{foot}</footer>}
    </div></div>, document.body)
}

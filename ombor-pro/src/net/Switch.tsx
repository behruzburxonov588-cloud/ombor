import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { branchesOf, canAll, useSession, useShop } from '../session'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import type { Membership, Shop } from '../lib/types'
import { initials, tint } from '../lib/format'
import { v3On } from '../lib/plan'
import { KINDS } from './types'
import './net.css'

export const KIND_IC = { dokon: 'home', ombor: 'box', nuqta: 'register', markaz: 'truck' } as const
/** Asosiy do'kon nomi odatda biznes nomi: yonida "Asosiy filial" deb turadi */
export const branchSub = (h: Pick<Shop, 'parent_id' | 'kind' | 'address'>) => [h.parent_id ? KINDS[h.kind ?? 'dokon'] : 'Asosiy filial', h.address].filter(Boolean).join(', ')
export const openNow = (h: Pick<Shop, 'closed' | 'archived_at'>) => !h.closed && !h.archived_at
export function BranchFace({ h, size = 36 }: { h: { name: string; photo_url?: string | null; logo?: string | null; settings?: Shop['settings'] }; size?: number }) {
  const src = h.logo ?? h.settings?.logo ?? h.photo_url
  return <span className={'br-f' + (src ? ' has' : '')} style={{ width: size, height: size, fontSize: size / 2.7, background: src ? '#fff' : tint(h.name) }}>{src ? <img src={src} alt="" /> : initials(h.name)}</span>
}
/** Filialga o'tish: savat, ro'yxat va sozlamalar shu filialniki bo'ladi */
export function useGo() {
  const { go, shops } = useSession(), nav = useNavigate(), toast = useToast()
  return (id: string, to?: string) => { go(id); if (to) nav(to); toast(id === 'all' ? 'Barcha filiallar' : shops.find((x) => x.shop.id === id)?.shop.name ?? 'Filial almashdi') }
}

/** Tanlaydigan narsa bormi: bitta do'koni bor odamga tanlagich ko'rsatilmaydi */
export const useMany = () => { const { branches, root } = useShop(), { shops } = useSession(); return branches.length > 1 || shops.some((x) => !x.shop.archived_at && (x.shop.parent_id ?? x.shop.id) !== root) }

/** Yuqoridagi filial tanlagich: ochiq filial har doim ko'rinib turadi */
export function BranchSwitch() {
  const { shop, all, root, branches, role } = useShop(), { shops } = useSession(), go = useGo(), nav = useNavigate()
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null)
  const other = shops.filter((x) => !x.shop.archived_at && (x.shop.parent_id ?? x.shop.id) !== root)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btn.current?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const l = [...box.current!.querySelectorAll<HTMLElement>('.brs-pop button')], i = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus() }
    }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', key) }
  }, [open])
  const pick = (id: string, to?: string) => { setOpen(false); if (id !== (all ? 'all' : shop.id) || to) go(id, to) }
  const row = (m: Membership) => <button key={m.shop.id} type="button" role="menuitemradio" aria-checked={!all && m.shop.id === shop.id} className={!all && m.shop.id === shop.id ? 'on' : ''} onClick={() => pick(m.shop.id)}>
    <BranchFace h={m.shop} size={34} /><span><b>{m.shop.name}</b><small>{m.shop.closed ? 'Vaqtincha yopiq' : branchSub(m.shop)}</small></span>{!all && m.shop.id === shop.id ? <Icon name="check" size={18} /> : m.shop.closed && <Icon name="lock" size={16} />}</button>
  return (
    <div className="brs" ref={box}>
      <button ref={btn} type="button" className={'brs-b' + (open ? ' on' : '')} aria-haspopup="menu" aria-expanded={open} aria-label={'Filial: ' + (all ? 'Barcha filiallar' : shop.name) + '. Almashtirish'} onClick={() => setOpen(!open)}>
        <span className="brs-i">{all ? <span className="br-f all"><Icon name="grid" size={18} /></span> : <BranchFace h={shop} size={34} />}</span>
        <span className="brs-t" key={all ? 'all' : shop.id}><b>{all ? 'Barcha filiallar' : shop.name}</b><small>{all ? `${branches.length} ta filial` : shop.closed ? 'Vaqtincha yopiq' : shop.parent_id ? KINDS[shop.kind ?? 'dokon'] : 'Asosiy filial'}</small></span><Icon name="chev" size={18} />
      </button>
      {open && <div className="brs-pop" role="menu" aria-label="Filialni tanlash">
        <div className="brs-l">
          {branches.length > 1 && canAll(branches) && <button type="button" role="menuitemradio" aria-checked={all} className={all ? 'on' : ''} onClick={() => pick('all', '/')}><span className="br-f all"><Icon name="grid" size={18} /></span><span><b>Barcha filiallar</b><small>Umumiy ko'rinish</small></span>{all && <Icon name="check" size={18} />}</button>}
          {branches.map(row)}
          {other.length > 0 && <><div className="brs-h">Boshqa do'konlar</div>{other.map(row)}</>}
        </div>
        {role === 'owner' && v3On(shop) && <button type="button" className="brs-m" onClick={() => { setOpen(false); nav('/filiallar') }}><Icon name="gear" size={18} />Filiallarni boshqarish</button>}
      </div>}
    </div>
  )
}

/** «Barcha filiallar» ochiq turganda savdo, ombor va pul ishi qaysi filialda ekanini so'raydi */
export function PickBranch({ what }: { what: string }) {
  const { branches } = useShop(), go = useGo()
  return (
    <section className="br-gate">
      <h1>{what}: qaysi filialda?</h1>
      <p className="muted">Hozir barcha filiallar ko'rinishi ochiq. Bu ish bitta filialga yoziladi, shuning uchun filialni tanlang.</p>
      <div className="br-gl">{branches.map((m) => <button key={m.shop.id} type="button" className="card" onClick={() => go(m.shop.id)}><BranchFace h={m.shop} size={46} /><span><b>{m.shop.name}</b><small>{branchSub(m.shop)}</small></span>{m.shop.closed ? <span className="tag bad">Yopiq</span> : <Icon name="chev" size={18} />}</button>)}</div>
    </section>
  )
}
export const NoPerm = ({ what }: { what: string }) => (
  <section className="br-gate"><span className="empty2-ic"><Icon name="lock" size={28} /></span><h1>{what} sizga yopiq</h1><p className="muted">Bu bo'limga ruxsatni biznes egasi beradi: Menyu, Xodimlar.</p></section>
)
export { branchesOf }

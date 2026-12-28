import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useStore } from './ctx'
import type { WebBranch } from './types'

const KEY = (l: WebBranch[]) => 'ombor-filial-' + [...l].map((x) => x.slug).sort().join('.')
const said = (k: string) => { try { return localStorage.getItem(k) } catch { return 'x' } }
/** Mijoz qaysi filialdan oladi. Narx, qoldiq va savat har filialniki o'ziniki */
export function BranchPick() {
  const s = useStore(), go = useNavigate(), [l, setL] = useState<WebBranch[]>([]), [open, setOpen] = useState(false)
  useEffect(() => { let on = true; s.api.branches(s.slug).then((x) => { if (!on || !Array.isArray(x)) return; setL(x); if (x.length > 1 && !said(KEY(x))) setOpen(true) }).catch(() => {}); return () => { on = false } }, [s.api, s.slug])
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [open])
  if (l.length < 2) return null
  const cur = l.find((x) => x.slug === s.slug)
  const pick = (x: WebBranch) => { try { localStorage.setItem(KEY(l), x.slug) } catch { /* yozilmasa yana so'raydi */ } setOpen(false); if (x.slug !== s.slug) go(`/shop/${x.slug}`) }
  const close = () => { if (cur) pick(cur); else setOpen(false) }
  return <>
    <button className="fl-b" onClick={() => setOpen(true)} aria-haspopup="dialog"><Icon name="pin" size={17} /><span>{cur?.name ?? 'Filialni tanlang'}</span><Icon name="chev" size={15} /></button>
    {open && <div className="fl-w" onClick={close}><div role="dialog" aria-modal="true" aria-label="Filialni tanlash" onClick={(e) => e.stopPropagation()}>
      <header><h2>Qaysi filialdan olasiz?</h2><button aria-label="Yopish" onClick={close}><Icon name="x" size={20} /></button></header>
      <p>Tovar bor-yo'qligi va savat har filialda alohida.</p>
      <ul>{[...l].sort((a, b) => Number(b.main) - Number(a.main)).map((x) => <li key={x.slug}><button className={x.slug === s.slug ? 'on' : ''} aria-current={x.slug === s.slug || undefined} onClick={() => pick(x)}><Icon name="pin" size={22} /><span><b>{x.name}</b><small>{x.closed ? 'Hozir vaqtincha yopiq' : x.address || 'Manzil yozilmagan'}</small></span>{x.slug === s.slug && <Icon name="check" size={20} stroke={2.6} />}</button></li>)}</ul>
    </div></div>}
  </>
}

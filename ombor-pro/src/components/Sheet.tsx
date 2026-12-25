import { useEffect, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

/** Oyna: kompyuterda o'rtada, telefonda pastdan chiqadi */
export function Sheet({ title, sub, onClose, onSubmit, wide, children, foot }: { title: ReactNode; sub?: ReactNode; onClose: () => void; onSubmit?: () => void; wide?: boolean; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true) }, [onClose])
  const inner = <>
    <div className="sh-h"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><button type="button" className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={18} /></button></div>
    <div className="sh-b">{children}</div>
    {foot && <div className="sh-f">{foot}</div>}
  </>
  const p = { className: 'modal sheet' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': true, 'aria-label': typeof title === 'string' ? title : undefined, onMouseDown: (e: { stopPropagation: () => void }) => e.stopPropagation() } as const
  return createPortal(
    <div className="modal-wrap sheet-wrap" onMouseDown={onClose}>
      {onSubmit ? <form {...p} onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>{inner}</form> : <div {...p}>{inner}</div>}
    </div>, document.body)
}

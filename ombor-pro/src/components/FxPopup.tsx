import { useEffect, useState } from 'react'
import { UsdRate } from './UsdRate'
import { Icon } from './Icon'
import { money } from '../lib/format'
import { USD_TYPES } from '../lib/usd'
import { useShop } from '../session'

// Dollar kursini ochish: istalgan joydan window.dispatchEvent(new Event('ombor-fx'))
export const openFx = () => window.dispatchEvent(new Event('ombor-fx'))
export const useUsd = () => { const { shop } = useShop(); return USD_TYPES.includes(shop.shop_type) || (shop.usd_rate ?? 0) > 0 }

export function FxPopup() {
  const [open, setOpen] = useState(false)
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('ombor-fx', f); return () => window.removeEventListener('ombor-fx', f) }, [])
  useEffect(() => { if (!open) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [open])
  if (!open) return null
  return (
    <div className="fx-pop-wrap" onClick={() => setOpen(false)}>
      <div className="fx-pop" role="dialog" aria-label="Dollar kursi" onClick={(e) => e.stopPropagation()}>
        <div className="fx-sheet-h"><i aria-hidden /><b>Dollar kursi</b><button className="qb" style={{ border: 0 }} aria-label="Yopish" onClick={() => setOpen(false)}><Icon name="x" /></button></div>
        <UsdRate onClose={() => setOpen(false)} />
      </div>
    </div>
  )
}

// Yon menyudagi kichik qator: "1 $ = 12 850 so'm"
export function FxRow({ className = '', onOpen }: { className?: string; onOpen?: () => void }) {
  const { shop } = useShop()
  if (!useUsd()) return null
  return (
    <button className={'fx-row num ' + className} onClick={() => { onOpen?.(); openFx() }} aria-haspopup="dialog">
      <span className="fp-c">$</span>
      <span className="fr-t"><small>Dollar kursi</small><b>{shop.usd_rate ? `1 $ = ${money(shop.usd_rate)} so'm` : 'Kursni kiriting'}</b></span>
      <Icon name="chev" size={16} />
    </button>
  )
}

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

type Kind = 'ok' | 'err'
const Ctx = createContext<(text: string, kind?: Kind) => void>(() => {})
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string; kind: Kind }[]>([])
  const push = useCallback((text: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random()
    // Bir paytda bitta xabar: yangisi eskisining o'rniga chiqadi, ustma-ust yig'ilmaydi
    setItems([{ id, text, kind }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'err' ? Math.min(6000, 2200 + text.length * 55) : 3000)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={'toast ' + t.kind}><i><Icon name={t.kind === 'ok' ? 'check' : 'alert'} size={18} /></i><span>{t.text}</span></div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

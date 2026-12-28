import { useEffect, useRef, useState } from 'react'
import { Sheet } from './Sheet'

export interface AskOpt { title: string; text?: string; ok: string; danger?: boolean }
let show: ((o: AskOpt) => Promise<boolean>) | null = null
/** Xavfli ishdan oldin so'raladi. Tugmada aynan nima bo'lishi yoziladi */
export const ask = (o: AskOpt): Promise<boolean> => (show ? show(o) : Promise.resolve(window.confirm([o.title, o.text].filter(Boolean).join('\n'))))

export function AskHost() {
  const [o, setO] = useState<AskOpt | null>(null), done = useRef<((v: boolean) => void) | null>(null), no = useRef<HTMLButtonElement>(null)
  useEffect(() => { show = (x) => new Promise((res) => { done.current?.(false); done.current = res; setO(x) }); return () => { show = null } }, [])
  useEffect(() => { if (o) no.current?.focus() }, [o])
  if (!o) return null
  const end = (v: boolean) => { done.current?.(v); done.current = null; setO(null) }
  return (
    <Sheet title={o.title} onClose={() => end(false)} foot={<><button ref={no} type="button" className="btn sec" onClick={() => end(false)}>Yo'q, qolsin</button><button type="button" className={'btn' + (o.danger ? ' danger' : '')} onClick={() => end(true)}>{o.ok}</button></>}>
      {o.text && <p className="ask-t">{o.text}</p>}
    </Sheet>
  )
}

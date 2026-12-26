import { useEffect, useRef, useState } from 'react'
import { calm } from '../lib/motion'
import { money } from '../lib/format'

/** Raqam sanalib chiqadi. Oxirida har doim aniq qiymat turadi. Kassadagi "Jami" da ishlatilmaydi: u darhol aniq bo'lishi kerak */
export function Count({ n }: { n: number }) {
  const [v, setV] = useState(() => calm() ? n : 0), at = useRef(v)
  useEffect(() => {
    const from = at.current
    if (from === n) return
    if (calm() || document.hidden) { at.current = n; setV(n); return }
    const t0 = performance.now(), ms = 520
    let id = 0
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms)), x = k >= 1 ? n : Math.round(from + (n - from) * (1 - (1 - k) ** 3))
      at.current = x; setV(x)
      if (k < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    // Oyna yashirilsa kadrlar to'xtaydi: raqam yarim yo'lda qolib ketmasin
    const last = window.setTimeout(() => { cancelAnimationFrame(id); at.current = n; setV(n) }, ms + 150)
    return () => { cancelAnimationFrame(id); clearTimeout(last) }
  }, [n])
  return <>{money(v)}</>
}

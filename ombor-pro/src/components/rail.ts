import { useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'

/** Yon menyu: odatda faqat belgilar. Sichqoncha ustiga borsa nomlari bilan o'zi ochiladi, ketsa o'zi yopiladi.
 *  Bosilgandan keyin sahifani to'sib turmaslik uchun darrov yig'iladi, boshqa belgiga o'tilsa yana ochiladi.
 *  Barmoq bilan ishlaydigan ekranda menyuning bo'sh joyi bosilsa ochiladi, chetga bosilsa yopiladi. Klaviaturada (Tab) yurilsa ochiq turadi */
export function useRail() {
  const [open, setOpen] = useState(false), t = useRef(0), hit = useRef<Element | null>(null)
  useEffect(() => () => clearTimeout(t.current), [])
  // Barmoqda "ketdi" degan hodisa yo'q: menyudan tashqariga bosilganda yopiladi
  useEffect(() => {
    if (!open) return
    const out = (e: globalThis.PointerEvent) => { if (e.pointerType !== 'mouse' && !(e.target as Element).closest('.rail')) setOpen(false) }
    document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out)
  }, [open])
  const plan = (v: boolean, ms: number) => { clearTimeout(t.current); t.current = window.setTimeout(() => setOpen(v), ms) }
  const item = (e: { target: EventTarget }) => (e.target as Element).closest('a, button')
  return {
    open,
    on: {
      onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') { hit.current = null; plan(true, 70) } },
      onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse' && hit.current && item(e) && item(e) !== hit.current) { hit.current = null; plan(true, 70) } },
      onPointerDown: (e: PointerEvent) => { if (e.pointerType !== 'mouse' && !item(e)) plan(true, 0) },
      onPointerLeave: (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; hit.current = null; plan(false, 160) },
      onFocus: (e: FocusEvent) => { if ((e.target as Element).matches(':focus-visible') && !hit.current) plan(true, 0) },
      onBlur: (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !e.currentTarget.matches(':hover')) plan(false, 0) },
      onClick: (e: MouseEvent) => {
        const a = (e.target as Element).closest('a')
        if (!a || !e.detail) return
        a.blur(); hit.current = a; plan(false, 120)
      },
    },
  }
}

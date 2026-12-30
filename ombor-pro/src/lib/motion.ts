// Animatsiyalar faqat ish berganda: narsa qayerga ketganini yoki nima o'zgarganini ko'rsatadi.
// Hech biri bosishni to'xtatib turmaydi. Kompyuterda "harakatni kamaytirish" yoqilgan bo'lsa, ishlamaydi.
export const calm = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches

let flying = 0
/** Bosilgan tovar rasmi savatga uchadi. Tez-tez bosilganda ekranni to'ldirmasligi uchun bir paytda uchtadan oshmaydi */
export function flyToCart(tile: HTMLElement) {
  const pic = tile.querySelector<HTMLElement>('.thumb')
  if (!pic || calm() || flying >= 3 || document.hidden || !pic.animate) return
  const a = pic.getBoundingClientRect(), bar = document.querySelector('.cart-bar')?.getBoundingClientRect()
  const box = document.querySelector('#savat h2')?.getBoundingClientRect(), phone = innerWidth <= 860
  const to = phone ? { x: bar ? bar.left + 40 : innerWidth / 2, y: bar ? bar.top + bar.height / 2 : innerHeight - 130 } : box ? { x: box.left + 30, y: Math.max(20, box.top + 10) } : null
  if (!to || !a.width) return
  const el = pic.cloneNode(true) as HTMLElement
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: '0', zIndex: '70', pointerEvents: 'none', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 10px 26px rgba(17,24,39,.22)' })
  document.body.appendChild(el); flying++
  let over = false
  const end = () => { if (!over) { over = true; flying--; el.remove() } }
  const dx = to.x - (a.left + a.width / 2), dy = to.y - (a.top + a.height / 2)
  const an = el.animate([
    { transform: 'none', opacity: .95 },
    { transform: `translate(${dx * .55}px, ${dy * .55 - 46}px) scale(.5)`, opacity: .95, offset: .55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: .2 },
  ], { duration: 420, easing: 'cubic-bezier(.4,0,.3,1)' })
  an.onfinish = end; an.oncancel = end; setTimeout(end, 700)
}

/** Tanlangan bo'lim qatorning o'rtasida ko'rinsin. Faqat shu qator suriladi, sahifa joyidan qimirlamaydi */
export function centerTab(nav: HTMLElement | null) {
  const e = nav?.querySelector<HTMLElement>(':scope > .on'); if (!nav || !e || nav.scrollWidth <= nav.clientWidth) return
  const a = nav.getBoundingClientRect(), b = e.getBoundingClientRect(); nav.scrollLeft += b.left - a.left - (a.width - b.width) / 2
}

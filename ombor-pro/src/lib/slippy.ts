import { useRef, useState } from 'react'
// Yengil xarita: kutubxonasiz. Odatda OpenStreetMap; Yandex kaliti bo'lsa VITE_MAP_TILES va VITE_MAP_NAME ga yoziladi
const TILES: string = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const MAP_BY: [string, string] = import.meta.env.VITE_MAP_TILES ? [import.meta.env.VITE_MAP_NAME || 'Xarita', import.meta.env.VITE_MAP_LINK || 'https://yandex.uz/maps'] : ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright']
export interface Pt { lat: number; lng: number }
const T = 256
export const px = (lng: number, z: number) => (lng + 180) / 360 * T * 2 ** z
export const py = (lat: number, z: number) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * T * 2 ** z }
const lngOf = (x: number, z: number) => x / (T * 2 ** z) * 360 - 180, latOf = (y: number, z: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (T * 2 ** z)))) * 180 / Math.PI
export const TASHKENT = { lat: 41.311, lng: 69.280 }
/** Yo'l ko'rsatish: telefonda Yandex xarita ilovasi ochiladi */
export const wayTo = (p: Pt) => `https://yandex.uz/maps/?rtext=~${p.lat},${p.lng}&rtt=auto`

/** Hamma nuqta sig'adigan o'rta va yaqinlik */
export function fit(l: Pt[], w: number, h: number): { c: Pt; z: number } {
  if (!l.length) return { c: TASHKENT, z: 11 }
  const a = l.map((p) => p.lat), b = l.map((p) => p.lng), c = { lat: (Math.min(...a) + Math.max(...a)) / 2, lng: (Math.min(...b) + Math.max(...b)) / 2 }
  if (l.length === 1) return { c, z: 15 }
  let z = 16; while (z > 4 && (px(Math.max(...b), z) - px(Math.min(...b), z) > w - 130 || py(Math.min(...a), z) - py(Math.max(...a), z) > h - 150)) z--
  return { c, z }
}
export function useSlippy(init: { c: Pt; z: number }, wide = 2) {
  const [c, setC] = useState(init.c), [z, setZ] = useState(init.z), [bad, setBad] = useState(false)
  const pts = useRef(new Map<number, { x: number; y: number }>()), gap = useRef(0)
  const X = px(c.lng, z), Y = py(c.lat, z), n = 2 ** z, tiles: { k: string; u: string; l: number; t: number }[] = []
  for (let i = -wide; i <= wide; i++) for (let j = -1; j <= 1; j++) { const tx = Math.floor(X / T) + i, ty = Math.floor(Y / T) + j; if (ty >= 0 && ty < n) tiles.push({ k: `${z}/${tx}/${ty}`, u: TILES.replace('{z}', String(z)).replace('{x}', String((tx % n + n) % n)).replace('{y}', String(ty)), l: tx * T - X, t: ty * T - Y }) }
  const move = (dx: number, dy: number) => setC((p) => ({ lng: lngOf(px(p.lng, z) - dx, z), lat: Math.max(-85, Math.min(85, latOf(py(p.lat, z) - dy, z))) })), zoom = (d: number) => setZ((v) => Math.max(5, Math.min(19, v + d)))
  const hand = {
    onKeyDown: (e: React.KeyboardEvent) => { const d = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (d) { e.preventDefault(); move(d[0], d[1]) } if (e.key === '+') zoom(1); if (e.key === '-') zoom(-1) },
    onPointerDown: (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button, a')) return; e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap.current = 0 },
    onPointerMove: (e: React.PointerEvent) => {
      const p = pts.current.get(e.pointerId); if (!p) return
      if (pts.current.size === 1) move(e.clientX - p.x, e.clientY - p.y)
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.current.size === 2) { const [a, b] = [...pts.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!gap.current) gap.current = d; else if (d / gap.current > 1.5) { zoom(1); gap.current = d } else if (d / gap.current < .67) { zoom(-1); gap.current = d } }
    },
    onPointerUp: (e: React.PointerEvent) => { pts.current.delete(e.pointerId) }, onPointerCancel: (e: React.PointerEvent) => { pts.current.delete(e.pointerId) },
  }
  return { c, z, setC, setZ, bad, setBad, tiles, move, zoom, hand, at: (p: Pt) => ({ left: px(p.lng, z) - X, top: py(p.lat, z) - Y }) }
}

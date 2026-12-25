import { useState } from 'react'
import type { Product } from '../lib/types'
import { initials, tint } from '../lib/format'
import { stockPhoto } from '../lib/tovar-rasm'

export function Thumb({ p, size = 40, h }: { p: Pick<Product, 'name' | 'photo_url'>; size?: number; h?: number }) {
  const [bad, setBad] = useState<string | null>(null)
  const [tall, setTall] = useState(false)
  const src = p.photo_url || stockPhoto(p.name)
  const show = src && src !== bad
  return (
    <span className={'thumb' + (show ? ' has' : '') + (show && tall ? ' tall' : '')} style={{ width: size === -1 ? '100%' : size, height: h ?? size, background: show ? '#fff' : tint(p.name), fontSize: Math.max(12, (h ?? size) / 3) }}>
      {show ? <img src={src} alt="" loading="lazy" onLoad={(e) => setTall(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth * 1.35)} onError={() => setBad(src)} /> : initials(p.name)}
    </span>
  )
}

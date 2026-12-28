import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

export const make = (url: string) => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q }
export function Qr({ url, label = "Do'kon havolasi QR kodi" }: { url: string; label?: string }) {
  const d = useMemo(() => { const q = make(url), n = q.getModuleCount(); let s = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) s += `M${c + 4} ${r + 4}h1v1h-1z`; return { s, n: n + 8 } }, [url])
  return <svg className="on-qr" viewBox={`0 0 ${d.n} ${d.n}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d={d.s} fill="#111" /></svg>
}

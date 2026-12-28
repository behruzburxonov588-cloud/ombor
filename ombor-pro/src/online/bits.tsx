import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import qrcode from 'qrcode-generator'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { SHOP_URL } from '../config'
import { shopUrl } from '../shop/shared'
import type { OwnStore } from '../shop/types'

export function Switch({ on, set, t, s, disabled }: { on: boolean; set: (v: boolean) => void; t: string; s?: ReactNode; disabled?: boolean }) {
  return <label className="sw-row"><span className="sw"><input type="checkbox" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} /><i /></span><span><b>{t}</b>{s && <small>{s}</small>}</span></label>
}
export const Line = ({ t, s, children }: { t: string; s?: ReactNode; children: ReactNode }) => <div className="s2-row"><div className="s2-l"><b>{t}</b>{s && <small>{s}</small>}</div><div className="on-in">{children}</div></div>
export const isLocal = () => /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)

/** Do'konning haqiqiy sahifasi, telefon ramkasida */
export function PhoneFrame({ src, title }: { src: string; title: string }) {
  const [ok, setOk] = useState(false), box = useRef<HTMLDivElement>(null), [k, setK] = useState(1)
  useEffect(() => { const e = box.current; if (!e) return; const o = new ResizeObserver(() => setK(e.clientWidth / 390)); o.observe(e); return () => o.disconnect() }, [])
  return <div className="on-ph"><div ref={box}>{!ok && <div className="skel" />}<iframe src={src} title={title} loading="lazy" style={{ transform: `scale(${k})` }} onLoad={() => setOk(true)} /></div></div>
}

const make = (url: string) => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q }
export function Qr({ url, label = "Do'kon havolasi QR kodi" }: { url: string; label?: string }) {
  const d = useMemo(() => { const q = make(url), n = q.getModuleCount(); let s = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) s += `M${c + 4} ${r + 4}h1v1h-1z`; return { s, n: n + 8 } }, [url])
  return <svg className="on-qr" viewBox={`0 0 ${d.n} ${d.n}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect width="100%" height="100%" fill="#fff" /><path d={d.s} fill="#111" /></svg>
}
/** Chop etish va ulashish uchun rasm: QR, do'kon nomi va havola */
function qrPng(s: OwnStore): Promise<Blob | null> {
  const url = shopUrl(s.slug), q = make(url), n = q.getModuleCount(), W = 1200, cell = Math.floor(1000 / n), side = cell * n, x0 = (W - side) / 2, c = document.createElement('canvas'); c.width = W; c.height = 1480
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, W, 1480); g.fillStyle = '#111'; g.textAlign = 'center'
  const fit = (t: string, size: number, w: number) => { do g.font = `${w} ${size}px 'Inter Variable', sans-serif`; while (g.measureText(t).width > 1060 && (size -= 2) > 20) }
  fit(s.name, 76, 700); g.fillText(s.name, W / 2, 130)
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(x0 + k * cell, 200 + r * cell, cell, cell)
  fit('Telefon kamerasini tuting', 46, 600); g.fillText('Telefon kamerasini tuting', W / 2, 1320); fit(url.replace(/^https?:\/\//, ''), 40, 500); g.fillText(url.replace(/^https?:\/\//, ''), W / 2, 1400)
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}

export function Share({ s }: { s: OwnStore }) {
  const toast = useToast(), url = shopUrl(s.slug), text = `${s.name}: onlayn buyurtma bering`
  const copy = (msg: string) => navigator.clipboard.writeText(url).then(() => toast(msg)).catch(() => toast("Nusxa olib bo'lmadi, havolani qo'lda belgilang", 'err'))
  async function save() { const b = await qrPng(s); if (!b) return toast("Rasm tayyor bo'lmadi", 'err'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `qr-${s.slug}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  return <section className="card pad on-sh"><div className="on-sh-t"><h2>Mijozlarga beriladigan havola</h2><a className="on-url" href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '')}</a>
    {SHOP_URL && <p className="muted">Bu havola faqat do'konni ochadi. O'zingiz kiradigan manzil boshqa: {location.host}. Uni mijozlarga bermang.</p>}
    {isLocal() && <p className="muted">Hozir sayt shu kompyuterda ishlayapti, havola boshqa telefonda ochilmaydi. Sayt internetga chiqsa, havola o'z domeningiz bilan chiqadi.</p>}
    <div className="on-acts"><button className="btn" onClick={() => copy('Havola nusxalandi')}><Icon name="copy" size={18} />Havolani nusxalash</button><a className="btn sec" href={url} target="_blank" rel="noreferrer"><Icon name="eye" size={18} />Do'konni ko'rish</a>
      <a className="btn sec" target="_blank" rel="noreferrer" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`}><Icon name="send" size={18} />Telegram</a><a className="btn sec" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}`}><Icon name="phone" size={18} />WhatsApp</a></div></div>
    <div className="on-sh-q"><Qr url={url} /><button className="btn sec" onClick={save}><Icon name="download" size={18} />QR-kodni yuklab olish</button></div></section>
}

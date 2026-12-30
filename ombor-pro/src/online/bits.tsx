import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { make, Qr } from '../components/Qr'
import { useToast } from '../components/Toast'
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
  // Sahifa yuklangani hali chizilgani emas: ichida narsa chiqmaguncha oq ekran ko'rsatilmaydi
  const ready = (f: HTMLIFrameElement, n = 0) => { let y = n > 60; try { y ||= !!f.contentDocument?.getElementById('root')?.innerText.trim() } catch { y = true } if (y) setOk(true); else setTimeout(() => ready(f, n + 1), 120) }
  useEffect(() => { const e = box.current; if (!e) return; const o = new ResizeObserver(() => setK(e.clientWidth / 390)); o.observe(e); return () => o.disconnect() }, [])
  return <div className="on-ph"><div ref={box}>{!ok && <div className="skel" />}<iframe className={ok ? 'on' : ''} src={src} title={title} loading="lazy" style={{ transform: `scale(${k})` }} onLoad={(e) => ready(e.currentTarget)} /></div></div>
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

export function Share({ s, children }: { s: OwnStore; children?: ReactNode }) {
  const toast = useToast(), [did, setDid] = useState(false), url = shopUrl(s.slug), text = `${s.name}: onlayn buyurtma bering`
  const copy = () => navigator.clipboard.writeText(url).then(() => { setDid(true); setTimeout(() => setDid(false), 1800) }).catch(() => toast("Nusxa olib bo'lmadi, havolani qo'lda belgilang", 'err'))
  async function save() { const b = await qrPng(s); if (!b) return toast("Rasm tayyor bo'lmadi", 'err'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `qr-${s.slug}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  return <section className="card on-sh"><div className="on-sh-t">{children}<div className="on-sh-u"><small>Mijozlarga shu havolani bering</small><a className="on-url" href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '')}</a>
    {isLocal() && <p className="muted">Hozir sayt shu kompyuterda ishlayapti, havola boshqa telefonda ochilmaydi.</p>}</div>
    <div className="on-acts"><button className={'btn on-cp' + (did ? ' did' : '')} aria-live="polite" onClick={() => copy()}><Icon key={String(did)} name={did ? 'check' : 'copy'} size={18} stroke={did ? 3 : undefined} />{did ? 'Nusxalandi' : 'Havolani nusxalash'}</button><a className="btn sec" target="_blank" rel="noreferrer" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`}><Icon name="send" size={18} />Telegramda yuborish</a><a className="btn sec" href={url} target="_blank" rel="noreferrer"><Icon name="eye" size={18} />Do'konni ko'rish</a></div></div>
    <div className="on-sh-q"><Qr url={url} /><button className="btn ghost" onClick={save}><Icon name="download" size={18} />QR rasmini olish</button></div></section>
}

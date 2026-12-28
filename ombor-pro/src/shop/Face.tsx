import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'
import { initials } from '../lib/format'
import { errText } from './err'
import { Sheet } from './bits'
import { useStore } from './ctx'

/** Yopiq papkadagi rasm: faqat egasi va shu do'kon ocha oladi */
export function useFace(path: string | null) { const { api } = useStore(), [u, setU] = useState<string | null>(null); useEffect(() => { let on = true; setU(null); if (path) api.photo(path).then((x) => on && setU(x)).catch(() => {}); return () => { on = false } }, [api, path]); return u }

export function Face({ photo, name, onChange, must }: { photo: string | null; name: string; onChange: (p: string | null) => void | Promise<void>; must?: boolean }) {
  const s = useStore(), url = useFace(photo), cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), [f, setF] = useState<ImageBitmap | null>(null), [busy, setBusy] = useState(false)
  async function pick(x?: File) { if (!x) return; try { if (x.size > 25e6) throw new Error('Rasm juda katta'); setF(await createImageBitmap(x)) } catch (e) { s.say((e as Error).message === 'Rasm juda katta' ? 'Rasm juda katta' : "Bu rasm ochilmadi. Boshqasini tanlang", { bad: true }) } }
  async function save(b: Blob) { setBusy(true); try { const old = photo, p = await s.api.uploadPhoto(s.store.id, b); await onChange(p); if (old) s.api.removePhoto(old).catch(() => {}); setF(null) } catch (e) { s.say(errText(e), { bad: true }) } finally { setBusy(false) } }
  return <div className="face"><span className="ava">{url ? <img src={url} alt="Profil rasmi" /> : name ? initials(name) : <Icon name="user" size={36} stroke={1.600} />}</span>
    <div><b>Profil rasmi{must ? '' : ' (ixtiyoriy)'}</b><p>{s.store.name} buyurtmani adashmay o'zingizga berishi uchun. Boshqa mijozlar ko'rmaydi.</p>
      <span className="acts"><button type="button" onClick={() => cam.current?.click()}><Icon name="camera" size={18} />Suratga olish</button><button type="button" onClick={() => gal.current?.click()}><Icon name="image" size={18} />{photo ? 'Almashtirish' : 'Galereya'}</button>{photo && <button type="button" onClick={async () => { const old = photo; try { await onChange(null); s.api.removePhoto(old).catch(() => {}) } catch (e) { s.say(errText(e), { bad: true }) } }}><Icon name="trash" size={18} />Olib tashlash</button>}</span></div>
    <input ref={cam} hidden type="file" accept="image/*" capture="user" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} /><input ref={gal} hidden type="file" accept="image/*" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    {f && <Crop img={f} busy={busy} onClose={() => setF(null)} onDone={save} />}</div>
}
/** Rasmni surib va kattalashtirib qirqish */
function Crop({ img, busy, onClose, onDone }: { img: ImageBitmap; busy: boolean; onClose: () => void; onDone: (b: Blob) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), [k, setK] = useState(1), [p, setP] = useState({ x: 0, y: 0 }), drag = useRef<{ x: number; y: number } | null>(null), N = 480
  const sc = N / Math.min(img.width, img.height) * k, lim = (v: number, full: number) => { const m = Math.max(0, (full * sc - N) / 2); return Math.max(-m, Math.min(m, v)) }, x = lim(p.x, img.width), y = lim(p.y, img.height)
  useEffect(() => { const c = cv.current?.getContext('2d'); if (!c) return; c.fillStyle = '#fff'; c.fillRect(0, 0, N, N); c.drawImage(img, (N - img.width * sc) / 2 + x, (N - img.height * sc) / 2 + y, img.width * sc, img.height * sc) }, [img, sc, x, y])
  return <Sheet title="Rasmni moslang" onClose={onClose} foot={<button type="button" className="btn wide" disabled={busy} onClick={() => cv.current?.toBlob((b) => b && onDone(b), 'image/jpeg', .82)}>{busy ? 'Saqlanmoqda…' : 'Shu rasmni saqlash'}</button>}>
    <canvas ref={cv} className="crop" width={N} height={N} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY } }} onPointerMove={(e) => { const d = drag.current; if (!d) return; const r = N / e.currentTarget.clientWidth, dx = (e.clientX - d.x) * r, dy = (e.clientY - d.y) * r; drag.current = { x: e.clientX, y: e.clientY }; setP({ x: x + dx, y: y + dy }) }} onPointerUp={() => { drag.current = null }} />
    <label className="range"><Icon name="image" size={16} /><input type="range" min={1} max={4} step={.02} value={k} aria-label="Kattalashtirish" onChange={(e) => setK(Number(e.target.value))} /><Icon name="image" size={24} /></label></Sheet>
}

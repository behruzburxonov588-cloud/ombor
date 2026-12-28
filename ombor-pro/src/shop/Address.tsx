import { lazy, Suspense, useState } from 'react'
import { Icon } from '../components/Icon'
import type { WebAddress } from './types'
import { useStore } from './ctx'
import { Sheet } from './bits'
const MapPick = lazy(() => import('./MapPick').then((m) => ({ default: m.MapPick })))

/** Manzil: hudud, yozma manzil va xohlasa xaritadagi joy */
export function AddressForm({ at, onSave, onClose }: { at: WebAddress | null; onSave: (a: WebAddress) => Promise<void> | void; onClose: () => void }) {
  const { store, say } = useStore(), c = store.conf, [a, setA] = useState<WebAddress>(at ?? { name: 'Uy', text: '', lat: null, lng: null, zone: c.zones[0]?.name }), [map, setMap] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  if (map) return <Sheet title="Joyni belgilang" onClose={() => setMap(false)}><Suspense fallback={<p className="hint">Xarita yuklanmoqda…</p>}><MapPick at={a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null} near={store.lat != null && store.lng != null ? { lat: store.lat, lng: store.lng } : null} say={(t) => say(t, { bad: true })} onPick={(p) => { setA({ ...a, ...p }); setMap(false) }} /></Suspense></Sheet>
  return <Sheet title={at ? 'Manzilni tahrirlash' : 'Yangi manzil'} onClose={onClose}><form className="form" noValidate onSubmit={async (e) => { e.preventDefault(); if (!a.text.trim()) { setErr("Ko'cha va uy raqamini yozing"); return } setBusy(true); try { await onSave({ ...a, text: a.text.trim(), name: a.name.trim() || 'Manzil' }) } finally { setBusy(false) } }}>
    <div className="chips" role="group" aria-label="Manzil nomi">{['Uy', 'Ish', 'Boshqa'].map((n) => <button type="button" key={n} className={a.name === n ? 'on' : ''} aria-pressed={a.name === n} onClick={() => setA({ ...a, name: n })}>{n}</button>)}</div>
    {c.zones.length > 0 && <label>Hudud<select value={a.zone ?? ''} onChange={(e) => setA({ ...a, zone: e.target.value })}><option value="" disabled>Tanlang</option>{c.zones.map((z) => <option key={z.name}>{z.name}</option>)}</select></label>}
    <label>Ko'cha, uy, xonadon<textarea rows={2} maxLength={300} autoComplete="street-address" value={a.text} aria-invalid={!!err} onChange={(e) => { setA({ ...a, text: e.target.value }); setErr('') }} /></label>
    <button type="button" className="btn ghost" onClick={() => setMap(true)}><Icon name="pin" size={18} />{a.lat == null ? 'Xaritada belgilash' : "Belgilangan joyni o'zgartirish"}</button>
    <p className="hint">{c.max_km > 0 ? `Do'kon ${c.max_km} km gacha yetkazadi, shuning uchun xaritada belgilash kerak.` : "Xaritada belgilasangiz, kuryer sizni tezroq topadi. Joylashuvni faqat do'kon ko'radi."}</p>
    {err && <p className="err" role="alert">{err}</p>}<button className="btn wide" disabled={busy}>Saqlash</button>
  </form></Sheet>
}

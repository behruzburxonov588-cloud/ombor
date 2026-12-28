import { lazy, Suspense, useState } from 'react'
import { api, errText } from '../lib/api'
import type { StorePatch } from '../shop/types'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { PhotoPicker } from '../components/PhotoPicker'
import { useToast } from '../components/Toast'
import { SHOP_URL } from '../config'
import { DAYS } from '../shop/shared'
import { Line, PhoneFrame } from './bits'
import type { P } from './Online'
const MapPick = lazy(() => import('../shop/MapPick').then((m) => ({ default: m.MapPick })))

const COLORS = ['#4F46E5', '#1D4ED8', '#0F766E', '#15803D', '#B45309', '#C2410C', '#BE123C', '#86198F', '#1F2937'], SOC = [['telegram', 'Telegram', 'https://t.me/'], ['instagram', 'Instagram', 'https://instagram.com/'], ['facebook', 'Facebook', 'https://facebook.com/'], ['youtube', 'YouTube', 'https://youtube.com/@']] as const
const HOURS = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
/** Vaqt har kompyuterda 24 soatlik ko'rinishda chiqadi */
function Hour({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  return <select className="fld num" aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{(HOURS.includes(value) ? HOURS : [value, ...HOURS]).map((x) => <option key={x}>{x}</option>)}</select>
}
export function Look({ a, setA }: P) {
  const { shop } = useShop(), toast = useToast(), s = a.store!, [f, setF] = useState(() => ({ name: s.name, slug: s.slug, logo: s.logo, banner: s.banner, about: s.about ?? '', phone: s.phone ?? '', address: s.address ?? '', lat: s.lat, lng: s.lng, color: s.color, welcome: s.welcome, hours: s.hours, social: s.social as Record<string, string> })), [was, setWas] = useState(() => JSON.stringify(f)), [busy, setBusy] = useState(false), [map, setMap] = useState(false), [k, setK] = useState(0)
  const dirty = JSON.stringify(f) !== was, set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  async function save() {
    if (busy) return; setBusy(true)
    try {
      const social = Object.fromEntries(Object.entries(f.social).map(([n, v]) => { const t = v.trim(), base = SOC.find((z) => z[0] === n)![2]; return [n, !t || base === t ? '' : /^https?:\/\//.test(t) ? t : base + t.replace(/^@/, '')] }).filter(([, v]) => v))
      const x = { ...f, social }
      setA(await api.web.save(shop.id, x as StorePatch)); setF(x); setWas(JSON.stringify(x)); setK(k + 1); toast('Saqlandi')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  return <div className="on-lk"><div className="on-c">
    <section className="card s2-card">
      <Line t="Logotip" s="Kvadrat rasm chiroyli turadi"><PhotoPicker url={f.logo} name={f.name} onChange={(logo) => set({ logo })} size={88} /></Line>
      <Line t="Do'kon nomi"><input className="fld" aria-label="Do'kon nomi" maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Line>
      <Line t="Havola" s="O'zgartirsangiz, eski havola va QR-kod ishlamay qoladi"><span className="on-slug"><i>{SHOP_URL ? new URL(SHOP_URL).host + '/' : '/shop/'}</i><input className="fld" aria-label="Havola" autoCapitalize="none" spellCheck={false} maxLength={40} value={f.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></span></Line>
      <Line t="Rang" s="Tugmalar va ochilish sahifasi shu rangda"><div className="on-col">{COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={'Rang ' + c} aria-pressed={f.color.toUpperCase() === c} onClick={() => set({ color: c })}>{f.color.toUpperCase() === c && <Icon name="check" size={18} stroke={3} />}</button>)}<label title="Boshqa rang" style={COLORS.includes(f.color.toUpperCase()) ? undefined : { background: f.color }}><Icon name="plus" size={18} /><input type="color" aria-label="Boshqa rang" value={f.color} onChange={(e) => set({ color: e.target.value })} /></label></div></Line>
      <Line t="Kutib olish so'zi" s="Do'kon ochilayotganda chiqadi"><input className="fld" aria-label="Kutib olish so'zi" maxLength={60} value={f.welcome} onChange={(e) => set({ welcome: e.target.value })} /></Line>
      <Line t="Do'kon haqida"><textarea className="fld" rows={3} maxLength={1000} aria-label="Do'kon haqida" value={f.about} onChange={(e) => set({ about: e.target.value })} /></Line>
    </section>
    <section className="card s2-card">
      <Line t="Telefon" s="Mijoz bir bosishda qo'ng'iroq qiladi"><input className="fld num" type="tel" aria-label="Telefon" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Line>
      <Line t="Manzil"><input className="fld" aria-label="Manzil" maxLength={300} value={f.address} onChange={(e) => set({ address: e.target.value })} /><div className="on-acts"><button type="button" className="btn sec" onClick={() => setMap(true)}><Icon name="pin" size={18} />{f.lat == null ? 'Xaritada belgilash' : "Joyni o'zgartirish"}</button>{f.lat != null && <button type="button" className="btn sec" onClick={() => set({ lat: null, lng: null })}>Belgini olib tashlash</button>}</div></Line>
      <Line t="Ish vaqti" s="Belgilanmasa, do'kon doim ochiq hisoblanadi"><div className="on-hr">{DAYS.map((d, i) => { const n = String(i + 1), h = f.hours[n], put = (v: [string, string] | null) => { const o = { ...f.hours }; if (v) o[n] = v; else delete o[n]; set({ hours: o }) }; return <div key={d}><label><input type="checkbox" checked={!!h} onChange={(e) => put(e.target.checked ? Object.values(f.hours)[0] ?? ['09:00', '20:00'] : null)} />{d}</label>{h ? <span><Hour label={d + ' ochilish'} value={h[0]} set={(v) => put([v, h[1]])} /><i>dan</i><Hour label={d + ' yopilish'} value={h[1]} set={(v) => put([h[0], v])} /><i>gacha</i></span> : <small className="muted">{Object.keys(f.hours).length ? 'dam olish' : ''}</small>}</div> })}</div></Line>
      {SOC.map(([n, t, b]) => <Line key={n} t={t}><input className="fld" aria-label={t} placeholder={b + 'nomi'} value={f.social[n] ?? ''} onChange={(e) => set({ social: { ...f.social, [n]: e.target.value } })} /></Line>)}
    </section>
    {dirty && <div className="on-sv"><span>Saqlanmagan o'zgarish bor</span><button className="btn sec" disabled={busy} onClick={() => setF(JSON.parse(was))}>Qaytarish</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>}
  </div>
    <aside className="on-pv"><PhoneFrame key={k + s.slug} src={'/shop/' + s.slug} title="Do'koningiz ko'rinishi" /><p className="muted">Saqlangandan keyin yangilanadi</p></aside>
    {map && <Sheet title="Do'kon joyi" onClose={() => setMap(false)}><Suspense fallback={<div className="skel" style={{ height: 320 }} />}><MapPick at={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null} say={(t) => toast(t, 'err')} onPick={(p) => { set(p); setMap(false) }} /></Suspense></Sheet>}</div>
}

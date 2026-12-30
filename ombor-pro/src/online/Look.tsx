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
import { Opt, Opts } from '../components/Opt'
import { Line, PhoneFrame } from './bits'
import type { P } from './Online'
const MapPick = lazy(() => import('../shop/MapPick').then((m) => ({ default: m.MapPick })))

const COLORS = ['#4F46E5', '#1D4ED8', '#0F766E', '#15803D', '#B45309', '#C2410C', '#BE123C', '#86198F', '#1F2937'], SOC = [['telegram', 'Telegram', 'https://t.me/'], ['instagram', 'Instagram', 'https://instagram.com/'], ['facebook', 'Facebook', 'https://facebook.com/'], ['youtube', 'YouTube', 'https://youtube.com/@']] as const
const HOURS = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
/** Vaqt har kompyuterda 24 soatlik ko'rinishda chiqadi */
function Hour({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  return <select className="fld num" aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{(HOURS.includes(value) ? HOURS : [value, ...HOURS]).map((x) => <option key={x}>{x}</option>)}</select>
}
/** Ish vaqti: ko'pchilikda hamma kuni bir xil. Farq qilsa, kunlar alohida ochiladi */
type Hrs = Record<string, [string, string]>
function Hours({ v, set }: { v: Hrs; set: (v: Hrs) => void }) {
  const l = Object.values(v), one = l[0] ?? ['09:00', '20:00'], [vary, setVary] = useState(() => l.some((x) => x[0] !== one[0] || x[1] !== one[1]))
  const put = (n: string, x: [string, string] | null) => { const o = { ...v }; if (x) o[n] = x; else delete o[n]; set(o) }, same = (x: [string, string]) => set(Object.fromEntries(Object.keys(v).map((n) => [n, x])))
  const pair = (x: [string, string], f: (x: [string, string]) => void, d: string) => <span className="on-hp"><Hour label={d + 'ochilish'} value={x[0]} set={(y) => f([y, x[1]])} /><i>dan</i><Hour label={d + 'yopilish'} value={x[1]} set={(y) => f([x[0], y])} /><i>gacha</i></span>
  return <div className="on-hr2"><div className="on-days" role="group" aria-label="Ish kunlari">{DAYS.map((d, i) => { const n = String(i + 1), y = !!v[n]; return <button type="button" key={d} className={y ? 'on' : ''} aria-pressed={y} aria-label={d} onClick={() => put(n, y ? null : one)}>{d.slice(0, /^(Ch|Sh)/.test(d) ? 3 : 2)}</button> })}</div>
    {l.length > 0 && <>{vary ? DAYS.map((d, i) => { const n = String(i + 1); return v[n] && <div className="on-hd" key={d}><b>{d}</b>{pair(v[n], (x) => put(n, x), d + ' ')}</div> }) : pair(one, same, '')}
      {l.length > 1 && <button type="button" className="on-tx" onClick={() => { if (vary) same(one); setVary(!vary) }}>{vary ? 'Hamma kun bir xil' : 'Kunlar har xil ishlaydi'}</button>}</>}</div>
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
      <Line t="Do'kon rasmi" s="Belgi yoki logotip"><PhotoPicker url={f.logo} name={f.name} onChange={(logo) => set({ logo })} size={72} /></Line>
      <Line t="Do'kon nomi"><input className="fld" aria-label="Do'kon nomi" maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Line>
      <Line t="Telefon"><input className="fld num" type="tel" aria-label="Telefon" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Line>
      <Line t="Manzil"><input className="fld" aria-label="Manzil" maxLength={300} placeholder="Ko'cha, uy yoki mo'ljal" value={f.address} onChange={(e) => set({ address: e.target.value })} /><div className="on-acts"><button type="button" className="btn sec" onClick={() => setMap(true)}><Icon name="pin" size={18} />{f.lat == null ? 'Xaritada belgilash' : "Joyni o'zgartirish"}</button>{f.lat != null && <button type="button" className="btn ghost" onClick={() => set({ lat: null, lng: null })}>Olib tashlash</button>}</div></Line>
      <Line t="Ish kunlari" s={Object.keys(f.hours).length ? 'Ishlaydigan kunlarni bosing' : "Tanlamasangiz, do'kon doim ochiq turadi"}><Hours v={f.hours} set={(hours) => set({ hours })} /></Line>
      <Line t="Rang"><div className="on-col">{COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={'Rang ' + c} aria-pressed={f.color.toUpperCase() === c} onClick={() => set({ color: c })}>{f.color.toUpperCase() === c && <Icon name="check" size={18} stroke={3} />}</button>)}<label title="Boshqa rang" style={COLORS.includes(f.color.toUpperCase()) ? undefined : { background: f.color }}><Icon name="plus" size={18} /><input type="color" aria-label="Boshqa rang" value={f.color} onChange={(e) => set({ color: e.target.value })} /></label></div></Line>
    </section>
    <Opts t="Kerak bo'lsa qo'shing">
      <Opt ic="edit" t="Do'kon haqida yozish" s="Nima sotasiz, nimasi bilan yaxshi" v={f.about}><textarea className="fld" rows={3} maxLength={1000} aria-label="Do'kon haqida" value={f.about} onChange={(e) => set({ about: e.target.value })} /></Opt>
      <Opt ic="send" t="Telegram, Instagram" s="Mijoz sahifangizga o'tadi" v={SOC.filter(([n]) => f.social[n]).map(([, t]) => t).join(', ')}>{SOC.map(([n, t, b]) => <label className="lb" key={n}>{t}<input className="fld" aria-label={t} placeholder={b + 'nomi'} value={f.social[n] ?? ''} onChange={(e) => set({ social: { ...f.social, [n]: e.target.value } })} /></label>)}</Opt>
      <Opt ic="chat" t="Salomlashish so'zi" s="Do'kon ochilayotganda chiqadi" v={f.welcome}><input className="fld" aria-label="Salomlashish so'zi" maxLength={60} value={f.welcome} onChange={(e) => set({ welcome: e.target.value })} /></Opt>
      <Opt ic="link" t="Havola nomi" v={f.slug}><span className="on-slug"><i>{SHOP_URL ? new URL(SHOP_URL).host + '/' : '/shop/'}</i><input className="fld" aria-label="Havola" autoCapitalize="none" spellCheck={false} maxLength={40} value={f.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></span><small className="muted">O'zgartirsangiz, mijozlarga bergan eski havola va QR-kod ishlamay qoladi.</small></Opt>
    </Opts>
    {dirty && <div className="on-sv"><span>Saqlanmagan o'zgarish bor</span><button className="btn sec" disabled={busy} onClick={() => setF(JSON.parse(was))}>Qaytarish</button><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button></div>}
  </div>
    <aside className="on-pv"><PhoneFrame key={k + s.slug} src={'/shop/' + s.slug} title="Do'koningiz ko'rinishi" /><p className="muted">Saqlangandan keyin yangilanadi</p></aside>
    {map && <Sheet title="Do'kon joyi" onClose={() => setMap(false)}><Suspense fallback={<div className="skel" style={{ height: 320 }} />}><MapPick at={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null} say={(t) => toast(t, 'err')} onPick={(p) => { set(p); setMap(false) }} /></Suspense></Sheet>}</div>
}

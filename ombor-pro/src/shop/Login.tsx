import { useEffect, useState, type FormEvent } from 'react'
import { formatPhone, phoneDigits } from '../lib/format'
import { errText, noSms } from './err'
import { Sheet } from './bits'
import { useStore } from './ctx'
import { Face } from './Face'

export const local = (v: string) => { const d = v.replace(/\D/g, '').replace(/^998/, '').slice(0, 9); return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7)].filter(Boolean).join(' ') }
export const TelField = ({ value, onChange, bad, focus }: { value: string; onChange: (v: string) => void; bad?: boolean; focus?: boolean }) => <label>Telefon<span className="tel"><i>+998</i><input autoFocus={focus} inputMode="tel" autoComplete="tel-national" placeholder="90 123 45 67" value={value} aria-invalid={!!bad} onChange={(e) => onChange(local(e.target.value))} /></span></label>
/** SMS xizmati ulangan bo'lsa: telefon → kod → ism. Ulanmagan bo'lsa ism va raqam bitta oynada so'raladi, raqam "tasdiqlanmagan" bo'lib qoladi */
export function Login({ why, onEnd }: { why?: string; onEnd: (ok: boolean) => void }) {
  const s = useStore(), { api, slug, store } = s, ph = store.conf.photo, [step, setStep] = useState<'wait' | 'easy' | 'phone' | 'code' | 'name'>(s.me?.phone ? 'name' : 'wait'), [tel, setTel] = useState(''), [code, setCode] = useState(''), [first, setFirst] = useState(''), [last, setLast] = useState(''), [photo, setPhoto] = useState<string | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [wait, setWait] = useState(0)
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  useEffect(() => { let on = true; if (step === 'wait') api.sms().then((x) => { if (on) setStep(x ? 'phone' : 'easy') }); return () => { on = false } }, [])
  const run = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); setErr(''); try { await f() } catch (e) { setErr(errText(e)) } finally { setBusy(false) } }
  const inside = async () => { const m = await api.me(slug); s.setMe(m); if (m.me) { s.loadOrders().catch(() => {}); onEnd(true) } else setStep('name') }
  const send = () => run(async () => { if (phoneDigits(tel).length !== 12) throw new Error("Telefon raqamni to'liq yozing"); try { await api.sendCode(tel) } catch (e) { if (noSms(e)) { setStep('easy'); return } throw e } setStep('code'); setCode(''); setWait(60) })
  const go = (e: FormEvent) => { e.preventDefault(); if (step === 'phone') send(); else if (step === 'code') run(async () => { if (code.length < 4) throw new Error('SMS dagi kodni yozing'); await api.verify(tel, code); await inside() })
    else run(async () => { if (!first.trim()) throw new Error('Ismingizni yozing'); if (step === 'easy' && phoneDigits(tel).length !== 12) throw new Error("Telefon raqamni to'liq yozing"); if (ph === 'must' && !photo) throw new Error("Bu do'kon profil rasmini so'raydi"); if (step === 'easy') await api.enter(); const m = await api.saveMe(slug, { phone: step === 'easy' ? tel : undefined, first_name: first, last_name: last || null, photo, address: null, lat: null, lng: null, addresses: [] }); s.setMe(m); s.loadOrders().catch(() => {}); onEnd(true) }) }
  return <Sheet title={step === 'name' || step === 'easy' ? 'Hisob ochish' : step === 'wait' ? 'Kirish' : step === 'code' ? 'SMS kod' : 'Telefon raqamingiz'} onClose={() => onEnd(false)}><form className="form" onSubmit={go} noValidate>
    {step === 'phone' && <><p className="lead">{why ? why + ' telefon raqamingiz kerak. ' : ''}Raqamingizga tasdiqlash kodi boradi.</p><TelField focus value={tel} onChange={setTel} bad={!!err} /></>}
    {step === 'wait' && <p className="hint">Yuklanmoqda…</p>}
    {step === 'easy' && <><p className="lead">{why ? why + ' ismingiz va telefon raqamingiz kerak.' : 'Ismingiz va telefon raqamingizni yozing.'}</p>{ph === 'must' && <Face photo={photo} name={first} onChange={setPhoto} must />}
      <label>Ism<input autoFocus autoComplete="given-name" maxLength={60} value={first} onChange={(e) => setFirst(e.target.value)} /></label><TelField value={tel} onChange={setTel} bad={!!err && !!first.trim()} />
      <p className="hint">{store.name} buyurtma bo'yicha shu raqamga qo'ng'iroq qiladi. Raqamingizni boshqa xaridorlar ko'rmaydi.</p>{!api.demo && <p className="hint">Oldin hisob ochganmisiz? Hisobingiz ochiq telefonda Profil bo'limidan «Boshqa telefonda ochish» ni bosing va o'sha havola bilan kiring.</p>}</>}
    {step === 'code' && <><p className="lead">{formatPhone('+' + phoneDigits(tel))} raqamiga SMS yubordik. <button type="button" onClick={() => setStep('phone')}>Raqamni o'zgartirish</button></p>
      <label>Kod<input autoFocus className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} aria-invalid={!!err} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
      <button type="button" className="btn ghost" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `Kodni qayta yuborish: ${wait} soniya` : 'Kodni qayta yuborish'}</button></>}
    {step === 'name' && <>{ph !== 'off' && <Face photo={photo} name={first} onChange={setPhoto} must={ph === 'must'} />}
      <label>Ism<input autoFocus={ph === 'off'} autoComplete="given-name" maxLength={60} value={first} onChange={(e) => setFirst(e.target.value)} /></label><label>Familiya (ixtiyoriy)<input autoComplete="family-name" maxLength={60} value={last} onChange={(e) => setLast(e.target.value)} /></label>
      <p className="hint">Ism va raqamingizni faqat {store.name} ko'radi. U buyurtma bo'yicha bog'lanish uchun kerak.</p></>}
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn wide" disabled={busy || step === 'wait'}>{busy ? 'Kuting…' : step === 'phone' ? 'Kod yuborish' : step === 'easy' ? 'Davom etish' : step === 'code' ? 'Tasdiqlash' : 'Tayyor'}</button>
  </form></Sheet>
}

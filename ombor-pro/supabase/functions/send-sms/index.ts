// Onlayn do'kon mijozlariga tasdiqlash kodini SMS qilib yuboradi (Supabase › Auth › Hooks › Send SMS).
// Kodni Supabase o'zi yaratadi va o'zi tekshiradi, bu yerda faqat jo'natiladi. Kod jurnalga yozilmaydi.
// Kerakli sirlar: SEND_SMS_HOOK_SECRET (v1,whsec_...), ESKIZ_EMAIL, ESKIZ_PASSWORD
// Ixtiyoriy: ESKIZ_FROM (odatda 4546), SMS_TEXT ({kod} o'rniga kod qo'yiladi; matn provayderda tasdiqlangan bo'lishi kerak)
const env = (k: string) => Deno.env.get(k) ?? ''
const API = 'https://notify.eskiz.uz/api'
let token = ''

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
/** Standard Webhooks imzosi: so'rov haqiqatan Supabase'dan kelganini tekshiradi */
async function signed(req: Request, body: string) {
  const id = req.headers.get('webhook-id'), at = req.headers.get('webhook-timestamp'), sig = req.headers.get('webhook-signature'), secret = env('SEND_SMS_HOOK_SECRET').replace(/^v1,whsec_/, '')
  if (!id || !at || !sig || !secret || !(Math.abs(Date.now() / 1000 - Number(at)) < 300)) return false
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  for (const s of sig.split(' ')) {
    const [v, h] = s.split(',')
    try { if (v === 'v1' && h && await crypto.subtle.verify('HMAC', key, bytes(h), new TextEncoder().encode(`${id}.${at}.${body}`))) return true } catch { /* buzuq imzo */ }
  }
  return false
}
const form = (o: Record<string, string>) => { const f = new FormData(); for (const k in o) f.set(k, o[k]); return f }
async function login() {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', body: form({ email: env('ESKIZ_EMAIL'), password: env('ESKIZ_PASSWORD') }), signal: AbortSignal.timeout(4000) })
  token = r.ok ? (await r.json())?.data?.token ?? '' : ''
  if (!token) throw new Error(`Eskizga kirib bo'lmadi (${r.status})`)
}
const post = (phone: string, message: string) => fetch(`${API}/message/sms/send`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form({ mobile_phone: phone, message, from: env('ESKIZ_FROM') || '4546' }), signal: AbortSignal.timeout(4000) })
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (code: number, message: string) => json({ error: { http_code: code, message } }, code)

export async function handle(req: Request) {
  if (req.method !== 'POST') return fail(405, 'POST kerak')
  const body = await req.text()
  if (!await signed(req, body)) return fail(401, "Imzo noto'g'ri")
  try {
    const d = JSON.parse(body), phone = String(d.user?.phone ?? '').replace(/\D/g, ''), otp = String(d.sms?.otp ?? '')
    if (!/^998\d{9}$/.test(phone) || !otp) return fail(400, 'Invalid phone')
    const text = (env('SMS_TEXT') || "Ombor Pro: tasdiqlash kodi {kod}. Hech kimga aytmang.").replace('{kod}', otp)
    if (!token) await login()
    let r = await post(phone, text)
    if (r.status === 401) { await login(); r = await post(phone, text) }
    if (!r.ok) { console.error('SMS ketmadi', r.status); return fail(502, 'Error sending sms') }
    return json({})
  } catch (e) { console.error('SMS xatosi', (e as Error).message); return fail(502, 'Error sending sms') }
}
Deno.serve(handle)

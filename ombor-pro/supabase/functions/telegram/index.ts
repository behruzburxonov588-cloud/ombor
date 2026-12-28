// Telegram bot: kod bilan do'konni ulash, navbatdagi xabarlarni yuborish, vaqtli hisobotlar.
// Ikki chaqiruvchi bor, har biri o'z maxfiy kaliti bilan:
//  1) Telegram webhook  — X-Telegram-Bot-Api-Secret-Token = TG_WEBHOOK_SECRET
//  2) bazadagi jadval (har daqiqa) — x-cron-secret = CRON_SECRET
// Kerakli sirlar: TG_BOT_TOKEN, TG_WEBHOOK_SECRET, CRON_SECRET
import { createClient } from 'jsr:@supabase/supabase-js@2'

const TOKEN = Deno.env.get('TG_BOT_TOKEN') ?? ''
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const same = (a: string | null, b: string | undefined) => {
  if (!a || !b || a.length !== b.length) return false
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}
// Doim ko'rinib turadigan uchta tugma. Matni bosilganda oddiy xabar bo'lib keladi
const ASK: Record<string, string> = { '📊 Bugungi savdo': 'savdo', '📦 Kam qolganlar': 'kam', '📒 Qarzdorlar': 'qarz' }
const [B1, B2, B3] = Object.keys(ASK)
const KEYS = { keyboard: [[{ text: B1 }], [{ text: B2 }, { text: B3 }]], resize_keyboard: true, is_persistent: true }
const send = (chat_id: number, text: string, reply_markup?: unknown) => fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ chat_id, text, reply_markup }),
})

async function onMessage(u: { message?: { chat?: { id: number; type?: string }; from?: { first_name?: string; last_name?: string; username?: string }; text?: string } }) {
  const m = u.message, chat = m?.chat?.id, text = (m?.text ?? '').trim()
  if (!chat || !text) return
  if (m?.chat?.type !== 'private') return void await send(chat, 'Bot faqat shaxsiy suhbatda ishlaydi.')
  if (/^\/stop\b/.test(text)) {
    await sb.rpc('tg_unlink', { p_chat: chat })
    return void await send(chat, "Uzildi. Endi xabar kelmaydi. Qayta ulash uchun saytdan yangi kod oling.", { remove_keyboard: true })
  }
  const code = text.replace(/^\/start\s*/, '').trim()
  if (!/^[0-9a-f]{10}$/i.test(code)) {
    // Ulanmagan suhbatga baza null qaytaradi
    const { data, error } = await sb.rpc('tg_ask', { p_chat: chat, p_what: ASK[text] ?? '' })
    if (error) { console.log('tg_ask', error.message); return void await send(chat, "Hozir ma'lumot olib bo'lmadi. Birozdan keyin qayta bosing.") }
    if (data?.length) { for (const t of data as string[]) await send(chat, t, KEYS); return }
    if (data) return void await send(chat, "Kerakli tugmani bosing.\nXabarlarni to'xtatish: /stop", KEYS)
    return void await send(chat, "Salom! Do'koningizni ulash uchun saytda Sozlamalar → Telegram bo'limini oching va u yerdagi kodni shu yerga yuboring.", { remove_keyboard: true })
  }
  const name = [m?.from?.first_name, m?.from?.last_name].filter(Boolean).join(' ') || m?.from?.username || 'Telegram'
  const { data, error } = await sb.rpc('tg_link', { p_code: code, p_chat: chat, p_name: name })
  if (error) { console.log('tg_link', error.message); return void await send(chat, "Hozir ulab bo'lmadi. Birozdan keyin qayta urinib ko'ring.") }
  await send(chat, data ? `✅ "${data}" ulandi. Hisobot va ogohlantirishlar shu yerga keladi. Pastdagi tugmalar bilan istagan paytda so'raysiz.\nTo'xtatish: /stop` : "Kod noto'g'ri yoki muddati o'tgan. Saytdan yangi kod oling.", data ? KEYS : undefined)
}

async function drain() {
  const { data } = await sb.from('tg_outbox').select('id, chat_id, body, tries').is('sent_at', null).lt('tries', 5).order('id').limit(200)
  const stop = Date.now() + 45000; let n = 0
  for (const x of data ?? []) {
    if (Date.now() > stop) break
    // Band qilish: ikkita ishga tushirish bitta xabarni ikki marta yubormasin
    const { data: mine } = await sb.from('tg_outbox').update({ tries: x.tries + 1 }).eq('id', x.id).eq('tries', x.tries).is('sent_at', null).select('id')
    if (!mine?.length) continue
    try {
      const r = await send(x.chat_id, x.body, KEYS)
      if (r.ok) { await sb.from('tg_outbox').update({ sent_at: new Date().toISOString() }).eq('id', x.id); n++ }
      else if (r.status === 403) await sb.rpc('tg_unlink', { p_chat: x.chat_id }) // odam botni bloklagan
      else if (r.status === 429) { await sb.from('tg_outbox').update({ tries: x.tries }).eq('id', x.id); break }
      else console.log('telegram', r.status, (await r.text()).slice(0, 200))
    } catch (e) { console.log('telegram xato', String(e).slice(0, 100)) }
    await new Promise((res) => setTimeout(res, 40)) // Telegram: soniyasiga 30 tagacha
  }
  return n
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')
  if (!TOKEN) return new Response('TG_BOT_TOKEN yo\'q', { status: 500 })
  if (same(req.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET'))) {
    const { error } = await sb.rpc('tg_tick'); if (error) console.log('tg_tick', error.message)
    return Response.json({ sent: await drain() })
  }
  if (!same(req.headers.get('x-telegram-bot-api-secret-token'), Deno.env.get('TG_WEBHOOK_SECRET'))) return new Response('ruxsat yo\'q', { status: 401 })
  try { await onMessage(await req.json()) } catch (e) { console.log('webhook', String(e).slice(0, 200)) }
  return new Response('ok')
})

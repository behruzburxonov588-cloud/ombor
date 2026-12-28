// Telegram bot: havola bilan do'konni ulash, navbatdagi xabarlarni yuborish, vaqtli hisobotlar.
// Ikki chaqiruvchi bor, har biri o'z maxfiy kaliti bilan:
//  1) Telegram webhook  — X-Telegram-Bot-Api-Secret-Token: bot kalitidan hosil qilinadi, alohida saqlanmaydi
//  2) bazadagi jadval (har daqiqa) — x-cron-secret: baza o'zi yaratgan va Vault'da saqlaydigan so'z (tg_cron_ok tekshiradi)
// Qo'lda qo'yiladigan bitta sir: TG_BOT_TOKEN. Webhook'ni ham funksiya o'zi ulaydi.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const TOKEN = (Deno.env.get('TG_BOT_TOKEN') ?? '').trim()
const HOOK = `${Deno.env.get('SUPABASE_URL')}/functions/v1/telegram`
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const hookSecret = async () => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ombor-webhook:' + TOKEN)))].map((x) => x.toString(16).padStart(2, '0')).join('')
const same = (a: string | null, b: string | undefined) => {
  if (!a || !b || a.length !== b.length) return false
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}
// Tarmoq xatosi matnida to'liq manzil, ya'ni bot kaliti ham bo'ladi: jurnalga kalitsiz yoziladi
const safe = (e: unknown) => (TOKEN ? String(e).replaceAll(TOKEN, '***') : String(e)).slice(0, 200)
// Ulanmagan odamga saytdagi ulash oynasini ochadigan tugma: do'kon havoladan taniladi, kod yozilmaydi
const PANEL = (Deno.env.get('PANEL_URL') ?? 'https://ombor-pro-yangi.joylash.workers.dev').replace(/\/$/, '')
const JOIN = { inline_keyboard: [[{ text: "Do'konimni ulash", url: `${PANEL}/sozlamalar?b=Telegram` }]] }
// Doim ko'rinib turadigan uchta tugma. Matni bosilganda oddiy xabar bo'lib keladi
const ASK: Record<string, string> = { '📊 Bugungi savdo': 'savdo', '📦 Kam qolganlar': 'kam', '📒 Qarzdorlar': 'qarz' }
const [B1, B2, B3] = Object.keys(ASK)
const KEYS = { keyboard: [[{ text: B1 }], [{ text: B2 }, { text: B3 }]], resize_keyboard: true, is_persistent: true }
const send = (chat_id: number, text: string, reply_markup?: unknown) => fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify({ chat_id, text, reply_markup }),
})

const tg = async (method: string, body: unknown = {}) => await (await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000), body: JSON.stringify(body),
})).json() as { ok: boolean; description?: string; result?: { url?: string; last_error_date?: number } }
// Bot Telegram'ga ulanganini tekshiradi. Manzil boshqa bo'lsa yoki yaqinda xato bergan bo'lsa (masalan kalit almashgan), qayta ulaydi
let checked = 0
async function connect() {
  if (Date.now() - checked < 600000) return 'ok'
  const i = await tg('getWebhookInfo')
  if (!i.ok) return i.description ?? 'xato'
  if (i.result?.url !== HOOK || (i.result?.last_error_date ?? 0) > Date.now() / 1000 - 180) {
    const r = await tg('setWebhook', { url: HOOK, secret_token: await hookSecret(), allowed_updates: ['message'], max_connections: 10 })
    if (!r.ok) return r.description ?? 'xato'
    await tg('setMyCommands', { commands: [{ command: 'start', description: 'Tugmalarni chiqarish' }, { command: 'stop', description: "Xabarlarni to'xtatish" }] })
  }
  checked = Date.now(); return 'ok'
}

async function onMessage(u: { message?: { chat?: { id: number; type?: string }; from?: { first_name?: string; last_name?: string; username?: string }; text?: string } }) {
  const m = u.message, chat = m?.chat?.id, text = (m?.text ?? '').trim()
  if (!chat || !text) return
  if (m?.chat?.type !== 'private') return void await send(chat, 'Bot faqat shaxsiy suhbatda ishlaydi.')
  if (/^\/stop\b/.test(text)) {
    await sb.rpc('tg_unlink', { p_chat: chat })
    return void await send(chat, "Uzildi. Endi xabar kelmaydi. Qayta ulash: saytda Sozlamalar › Telegram bo'limidagi tugmani bosing.", { remove_keyboard: true })
  }
  const code = text.replace(/^\/start\s*/, '').trim()
  if (!/^[0-9a-f]{10}$/i.test(code)) {
    // Ulanmagan suhbatga baza null qaytaradi
    const { data, error } = await sb.rpc('tg_ask', { p_chat: chat, p_what: ASK[text] ?? '' })
    if (error) { console.log('tg_ask', error.message); return void await send(chat, "Hozir ma'lumot olib bo'lmadi. Birozdan keyin qayta bosing.") }
    if (data?.length) { for (const t of data as string[]) await send(chat, t, KEYS); return }
    if (data) return void await send(chat, "Kerakli tugmani bosing.\nXabarlarni to'xtatish: /stop", KEYS)
    return void await send(chat, "Salom! Do'koningizni ulash uchun pastdagi tugmani bosing. Ochilgan sahifada «Telegramni ulash» ni bossangiz bo'ldi.", JOIN)
  }
  const name = [m?.from?.first_name, m?.from?.last_name].filter(Boolean).join(' ') || m?.from?.username || 'Telegram'
  const { data, error } = await sb.rpc('tg_link', { p_code: code, p_chat: chat, p_name: name })
  if (error) { console.log('tg_link', error.message); return void await send(chat, "Hozir ulab bo'lmadi. Birozdan keyin qayta urinib ko'ring.") }
  await send(chat, data ? `✅ "${data}" ulandi. Hisobot va ogohlantirishlar shu yerga keladi. Pastdagi tugmalar bilan istagan paytda so'raysiz.\nTo'xtatish: /stop` : "Bu havola eskirgan yoki ishlatib bo'lingan. Pastdagi tugmani bosib, qaytadan ulang.", data ? KEYS : JOIN)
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
    } catch (e) { console.log('telegram xato', safe(e)) }
    await new Promise((res) => setTimeout(res, 40)) // Telegram: soniyasiga 30 tagacha
  }
  return n
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')
  const cron = req.headers.get('x-cron-secret')
  if (cron) {
    const { data: good } = await sb.rpc('tg_cron_ok', { p_secret: cron })
    if (good !== true) return new Response('ruxsat yo\'q', { status: 401 })
    const { error } = await sb.rpc('tg_tick'); if (error) console.log('tg_tick', error.message)
    if (!TOKEN) return Response.json({ bot: "kalit yo'q" })
    const bot = await connect().catch(() => 'aloqa yo\'q'); if (bot !== 'ok') console.log('ulash', bot)
    return Response.json({ bot, sent: bot === 'ok' ? await drain() : 0 })
  }
  if (!TOKEN || !same(req.headers.get('x-telegram-bot-api-secret-token'), await hookSecret())) return new Response('ruxsat yo\'q', { status: 401 })
  try { await onMessage(await req.json()) } catch (e) { console.log('webhook', safe(e)) }
  return new Response('ok')
})

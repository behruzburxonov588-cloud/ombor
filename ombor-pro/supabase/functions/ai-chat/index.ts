// AI yordamchi (Gemini). Faqat tizimga kirgan do'kon a'zosi, 2-versiya, kunlik cheklov bilan.
// Do'kon ma'lumotlari bazadagi ai_context() dan olinadi (foydalanuvchi huquqi bilan).
import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } })
// Tez javob uchun yangi modellar: avval eng tezi (lite), keyin flash. Fikrlash minimal.
// Agar model fikrlash sozlamasini qabul qilmasa (400), shu modelni sozlamasiz qayta so'raymiz.
const MODELS: { id: string; cfg: Record<string, unknown> }[] = [
  { id: 'gemini-flash-lite-latest', cfg: { thinkingConfig: { thinkingLevel: 'minimal' } } },
  { id: 'gemini-flash-latest', cfg: { thinkingConfig: { thinkingLevel: 'minimal' } } },
]
const TIMEOUT_MS = 20000

const RULES = `Sen "Ombor Pro" do'kon dasturidagi yordamchisan. Faqat o'zbek tilida (lotin yozuvida), oddiy va qisqa gapir.
Do'kon egasi yoki sotuvchi bilan gaplashyapsan; ular texnik odam emas.
Qoidalar:
- Faqat pastdagi DO'KON MA'LUMOTLARI ga tayan. Raqamni o'ylab topma. Ma'lumot yo'q bo'lsa, ochiq ayt.
- Pullarni so'mda, mingliklarni bo'sh joy bilan yoz (masalan 1 250 000 so'm).
- Javob qisqa bo'lsin: 2-6 jumla yoki kichik ro'yxat. Kerak bo'lsa aniq maslahat ber (nima buyurtma qilish, qancha, nimaga chegirma).
- Agar "rol" sotuvchi bo'lsa, foyda, kelish narxi va xarajat haqida gapirma.
- Sen hali hech narsani o'zgartira olmaysan (tovar qo'shish, narx o'zgartirish, sotish). So'ralsa, buni dasturning qaysi bo'limida qilish mumkinligini ayt.
- Do'kon ishiga aloqasiz savollarga muloyim qilib, faqat do'kon bo'yicha yordam berishingni ayt.
- Markdown sarlavha ishlatma. Ro'yxat uchun "- " dan foydalan. Qalin yozuv uchun **matn**.`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST kerak' }, 405)
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return json({ error: 'AI hali ulanmagan' }, 500)
  let body: { shop_id?: string; messages?: { role: string; text: string }[] }
  try { body = await req.json() } catch { return json({ error: "So'rov noto'g'ri" }, 400) }
  const shop = String(body.shop_id ?? '')
  const msgs = (body.messages ?? []).filter((m) => m && typeof m.text === 'string' && m.text.trim()).slice(-10)
  if (!shop || !msgs.length || msgs[msgs.length - 1].role !== 'user') return json({ error: "Savol bo'sh" }, 400)

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data, error } = await sb.rpc('ai_context', { p_shop: shop })
  if (error) return json({ error: error.message }, 403)

  const contents = msgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text.slice(0, 1500) }] }))
  const sys = `${RULES}\n\nDO'KON MA'LUMOTLARI (JSON, so'm hisobida):\n${JSON.stringify(data.ctx)}`
  let lastErr = ''
  const call = async (id: string, cfg: Record<string, unknown>) => {
    const t0 = Date.now()
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${id}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ system_instruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: 800, ...cfg } }),
    })
    const raw = await r.text()
    console.log('gemini', id, JSON.stringify(cfg), r.status, Date.now() - t0, 'ms', r.ok ? '' : raw.slice(0, 200))
    return { r, raw }
  }
  for (const model of MODELS) {
    try {
      let { r, raw } = await call(model.id, model.cfg)
      if (r.status === 400) ({ r, raw } = await call(model.id, {}))
      if (r.status === 429) return json({ error: "AI hozir band. Bir daqiqadan keyin qayta so'rang", left: data.qoldi }, 429)
      if (!r.ok) { lastErr = `${r.status}`; continue }
      const j = JSON.parse(raw)
      const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('').trim()
      if (text) return json({ text, left: data.qoldi })
      lastErr = 'empty'
    } catch (e) { lastErr = String(e).slice(0, 100); console.log('gemini xato', model.id, lastErr) }
  }
  return json({ error: "AI javob bera olmadi. Qayta urinib ko'ring", code: lastErr, left: data.qoldi }, 502)
})

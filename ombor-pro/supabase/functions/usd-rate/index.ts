// Dollar kursi: O'zbekiston Markaziy bankidan olib, fx_rates jadvaliga yozadi.
// Sayt bugungi kurs bo'lmasa chaqiradi; bugungisi bor bo'lsa, bankka murojaat qilinmaydi.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const day = (n: number) => new Date(Date.now() + 5 * 3600000 - n * 86400000).toISOString().slice(0, 10) // Toshkent kuni

async function rate(d: string): Promise<number | null> {
  const r = await fetch(`https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/${d}/`, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) return null
  const n = Number((await r.json())?.[0]?.Rate)
  return n > 1000 && n < 1000000 ? n : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST kerak' }, 405)
  // Oxirgi 7 kundan yo'qlari olinadi (grafik uchun ham)
  const want = Array.from({ length: 7 }, (_, i) => day(i))
  const { data } = await sb.from('fx_rates').select('day').gte('day', want[6])
  const have = new Set((data ?? []).map((x: { day: string }) => x.day))
  if (have.has(want[0])) return json({ ok: true })
  const got = await Promise.all(want.filter((d) => !have.has(d)).map((d) => rate(d).then((r) => ({ day: d, rate: r })).catch(() => ({ day: d, rate: null }))))
  const rows = got.filter((x) => x.rate)
  if (!rows.length) return json({ error: "Markaziy bank javob bermadi" }, 502)
  const { error } = await sb.from('fx_rates').upsert(rows, { onConflict: 'day' })
  return error ? json({ error: 'Kurs saqlanmadi' }, 500) : json({ ok: true })
})

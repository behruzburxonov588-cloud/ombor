// Ikki manzil, bitta dastur: sotuvchi paneli alohida, mijozlar do'koni alohida manzilda turadi.
// Bu kod faqat sahifaning o'ziga tegadi: do'kon havolasi "Ombor Pro" emas, do'konning o'z nomi bilan ko'rinadi.
const BOT = /bot|telegram|whatsapp|facebookexternalhit|viber|skype|preview|vkshare|slack|discord/i
const NOTE = "Tovarlarni ko'ring va onlayn buyurtma bering"

/** Telegram va WhatsApp havolani ko'rsatishidan oldin do'kon nomi, matni va belgisini so'raydi */
async function store(slug, env) {
  try {
    const r = await fetch(`${env.BAZA}/rest/v1/rpc/web_open?apikey=${env.KALIT}`, { method: 'POST', body: new URLSearchParams({ p_slug: slug }), signal: AbortSignal.timeout(4000) })
    return r.ok ? (await r.json()).store ?? null : null
  } catch { return null }
}

/** Mijoz hisobining zaxira kaliti. Brauzer xotirasi tozalansa ham cookie qoladi, chunki uni server qo'yadi (iPhone sayt o'zi yozganini bir haftada o'chiradi) */
const COOKIE = '__Host-hisob', KEY = /^[0-9a-f-]{36}\.Aa1-[0-9a-f]{32}$/
async function hisob(req) {
  const h = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' }, from = req.headers.get('sec-fetch-site')
  // Boshqa saytlar bu manzilni na o'qiy oladi, na kalitni almashtira oladi
  if (req.headers.get('x-ombor') !== '1' || (from && from !== 'same-origin')) return new Response('{}', { status: 403, headers: h })
  const save = (k) => ({ ...h, 'Set-Cookie': `${COOKIE}=${k}; Path=/; Max-Age=${k ? 34560000 : 0}; Secure; HttpOnly; SameSite=Strict` })
  if (req.method === 'POST') { const k = (await req.text()).slice(0, 100); return k && !KEY.test(k) ? new Response('{}', { status: 400, headers: h }) : new Response('{}', { headers: save(k) }) }
  const k = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get('cookie') ?? '')?.[1]
  return k && KEY.test(k) ? new Response(JSON.stringify({ k }), { headers: save(k) }) : new Response('{}', { headers: h })
}
/** Do'kon ilgari panel manzilida turgan. Bu sahifa o'sha yerda qolgan hisob va savatni faqat do'kon manziliga beradi, u olgach o'chiradi */
const kochir = (S) => new Response(`<!doctype html><meta name="robots" content="noindex"><script>(function(){var S=${JSON.stringify(S)},d={},k,i;if(parent===self)return;try{for(i=0;i<localStorage.length;i++){k=localStorage.key(i);if(/^ombor-(xaridor(-kalit)?$|savat-|sevimli-|korilgan-)/.test(k)&&localStorage.getItem(k)!=='-')d[k]=localStorage.getItem(k)}}catch(e){}addEventListener('message',function(e){if(e.origin!==S||e.source!==parent||e.data!=='oldim')return;for(k in d)localStorage.removeItem(k);parent.postMessage({ombor:'bitdi'},S)});parent.postMessage({ombor:'kochdi',d:d},S)})()</script>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': `frame-ancestors ${S}` } })

export default {
  async fetch(req, env) {
    const u = new URL(req.url)
    if (env.ROL === 'dokon' && u.pathname === '/_hisob') return hisob(req)
    if (env.ROL !== 'dokon' && u.pathname === '/shop/_kochir') return kochir(env.DOKON)
    const m = (env.ROL === 'dokon' ? /^\/(?:shop\/)?([a-z0-9-]+)/i : /^\/shop\/([a-z0-9-]+)/i).exec(u.pathname)
    const page = await env.ASSETS.fetch(new Request(u.origin + '/', { headers: req.headers }))
    if (env.ROL !== 'dokon' && !m) return page
    const s = m && BOT.test(req.headers.get('user-agent') ?? '') ? await store(m[1].toLowerCase(), env) : null
    const name = s?.name ?? "Onlayn do'kon", text = s?.about || s?.welcome || NOTE, set = (v) => ({ element(e) { e.setAttribute('content', v) } })
    const out = new HTMLRewriter()
      .on('title', { element(e) { e.setInnerContent(name) } })
      .on('meta[property="og:title"]', set(name)).on('meta[name="description"]', set(text)).on('meta[property="og:description"]', set(text))
      .on('head', { element(e) { if (/^https:/.test(s?.logo ?? '')) e.append(`<meta property="og:image" content="${s.logo.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}">`, { html: true }) } })
    return out.transform(page)
  },
}
